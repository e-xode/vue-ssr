import bcrypt from 'bcryptjs';
import { requireAuth } from '../middleware.js';
import {
  EMAIL_NOTICE_MAX_WAIT_MS,
  EMAIL_REGEX,
  SECURITY_CODE_PURPOSES,
} from '#src/shared/const.js';
import { sendEmailChangeCodeEmail, sendEmailChangedNotice } from '#src/shared/email.js';
import {
  checkSubmittedCode,
  CODE_CHECK,
  createSecurityCode,
  destroyUserSessions,
  LOGIN_CODE_UNSET,
  remainingCodeAttempts,
  RESET_CODE_UNSET,
  startUserSession,
} from '#src/shared/security.js';
import { isDuplicateKeyError } from '#src/shared/dbHelpers.js';
import { logEvent } from '#src/shared/logger.js';
import { readEmail, readString, readTrimmed } from '#src/shared/utils.js';
import { deliverEmail } from '#src/api/emailDelivery.js';

const PENDING_EMAIL_UNSET = {
  pendingEmail: '',
  pendingEmailCode: '',
  pendingEmailCodeExpires: '',
  pendingEmailCodeAttempts: '',
};

const PENDING_EMAIL_PROJECTION = {
  email: 1,
  locale: 1,
  pendingEmail: 1,
  pendingEmailCode: 1,
  pendingEmailCodeExpires: 1,
  pendingEmailCodeAttempts: 1,
  pendingEmailCodeFailures: 1,
  pendingEmailCodeFailuresSince: 1,
};

const EMAIL_TAKEN = { status: 409, error: 'error.auth.emailAlreadyUsed' };

async function clearPendingEmail(db, userId) {
  await db.collection('users').updateOne({ _id: userId }, { $unset: PENDING_EMAIL_UNSET });
}

async function finalizeEmailChange(req, db, newEmail) {
  await db.collection('users').updateOne(
    { _id: req.userId },
    {
      $set: { email: newEmail },
      $unset: { ...PENDING_EMAIL_UNSET, ...LOGIN_CODE_UNSET, ...RESET_CODE_UNSET },
    }
  );

  await destroyUserSessions(req.userId, req.sessionID);
  await startUserSession(req, req.userId, { createdAt: req.session.createdAt });
}

function giveUpAfter(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms, { success: false, error: 'timeout' }).unref();
  });
}

async function notifyPreviousAddress(email, locale) {
  const sending = sendEmailChangedNotice(email, locale);
  const result = await Promise.race([sending, giveUpAfter(EMAIL_NOTICE_MAX_WAIT_MS)]);
  if (!result?.success) console.error('Email changed notice failed:', result?.error);
}

async function isCurrentPassword(password, hash) {
  return Boolean(hash) && bcrypt.compare(password, hash);
}

async function verifyEmailChangeCode(req, res, db, user, code) {
  if (new Date() > user.pendingEmailCodeExpires) {
    await clearPendingEmail(db, req.userId);
    res.status(400).json({ error: 'error.auth.codeExpired' });
    return false;
  }

  const purpose = SECURITY_CODE_PURPOSES.EMAIL_CHANGE;
  const outcome = await checkSubmittedCode(db, user, { code, purpose });

  if (outcome === CODE_CHECK.LOCKED || outcome === CODE_CHECK.EXHAUSTED) {
    if (outcome === CODE_CHECK.EXHAUSTED) await clearPendingEmail(db, req.userId);
    res.status(429).json({ error: 'error.auth.tooManyAttempts' });
    return false;
  }

  if (outcome === CODE_CHECK.INVALID) {
    res.status(401).json({
      error: 'error.auth.invalidCode',
      attempts: remainingCodeAttempts(user.pendingEmailCodeAttempts),
    });
    return false;
  }

  return true;
}

async function handleChangeEmail(req, res, db) {
  try {
    const normalizedEmail = readEmail(req.body.newEmail);
    const currentPassword = readString(req.body.currentPassword);
    const locale = readString(req.body.locale);

    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ error: 'error.invalidEmail' });
    }

    if (!currentPassword) {
      return res.status(400).json({ error: 'error.missingFields' });
    }

    const user = await db
      .collection('users')
      .findOne({ _id: req.userId }, { projection: { email: 1, password: 1 } });

    if (!(await isCurrentPassword(currentPassword, user.password))) {
      return res.status(400).json({ error: 'error.auth.wrongPassword' });
    }

    if (normalizedEmail === user.email) {
      return res.status(400).json({ error: 'error.auth.sameEmail' });
    }

    const existing = await db
      .collection('users')
      .findOne({ email: normalizedEmail }, { projection: { _id: 1 } });

    if (existing) {
      return res.status(EMAIL_TAKEN.status).json({ error: EMAIL_TAKEN.error });
    }

    const { code, fields } = createSecurityCode(SECURITY_CODE_PURPOSES.EMAIL_CHANGE);

    await db
      .collection('users')
      .updateOne({ _id: req.userId }, { $set: { pendingEmail: normalizedEmail, ...fields } });

    const sending = sendEmailChangeCodeEmail(normalizedEmail, code, locale || 'en');
    if (!(await deliverEmail(res, sending))) return;

    logEvent(db, {
      event: 'user-change-email-request',
      userId: req.userId,
      ip: req.ip,
      meta: { newEmail: normalizedEmail },
    });

    res.json({ status: 'ok' });
  } catch (err) {
    console.error('Change email error:', err);
    res.status(500).json({ error: 'error.server' });
  }
}

async function handleVerifyEmailChange(req, res, db) {
  try {
    const code = readTrimmed(req.body.code);
    const locale = readString(req.body.locale);

    if (!code) {
      return res.status(400).json({ error: 'error.missingFields' });
    }

    const user = await db
      .collection('users')
      .findOne({ _id: req.userId }, { projection: PENDING_EMAIL_PROJECTION });

    if (!user.pendingEmail || !user.pendingEmailCode) {
      return res.status(400).json({ error: 'error.auth.noPendingEmail' });
    }

    const codeValid = await verifyEmailChangeCode(req, res, db, user, code);
    if (!codeValid) return;

    const existing = await db
      .collection('users')
      .findOne({ email: user.pendingEmail }, { projection: { _id: 1 } });

    if (existing) {
      await clearPendingEmail(db, req.userId);
      return res.status(EMAIL_TAKEN.status).json({ error: EMAIL_TAKEN.error });
    }

    await finalizeEmailChange(req, db, user.pendingEmail);

    logEvent(db, {
      event: 'user-change-email-verified',
      userId: req.userId,
      ip: req.ip,
      meta: { newEmail: user.pendingEmail },
    });

    await notifyPreviousAddress(user.email, locale || user.locale || 'en');

    res.json({ status: 'ok', email: user.pendingEmail });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return res.status(EMAIL_TAKEN.status).json({ error: EMAIL_TAKEN.error });
    }
    console.error('Verify email change error:', err);
    res.status(500).json({ error: 'error.server' });
  }
}

export function setupChangeEmailRoute(app, db) {
  app.post('/api/auth/change-email', requireAuth, (req, res) => handleChangeEmail(req, res, db));

  app.post('/api/auth/verify-email-change', requireAuth, (req, res) =>
    handleVerifyEmailChange(req, res, db)
  );
}
