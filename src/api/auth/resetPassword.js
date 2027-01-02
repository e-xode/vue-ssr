import bcrypt from 'bcryptjs';
import { BCRYPT_ROUNDS, SECURITY_CODE_PURPOSES } from '#src/shared/const.js';
import {
  assertNotBanned,
  checkSubmittedCode,
  CODE_CHECK,
  destroySession,
  destroyUserSessions,
  getClientIp,
  hasPendingCode,
  isSessionOfUser,
  LOGIN_CODE_UNSET,
  LOGIN_FAILURES_UNSET,
  RESET_CODE_UNSET,
  RESET_FAILURES_UNSET,
} from '#src/shared/security.js';
import { logEvent } from '#src/shared/logger.js';
import { loggableEmail, readEmail, readString, readTrimmed } from '#src/shared/utils.js';

const INVALID_RESET_ERROR = 'error.auth.invalidResetRequest';

async function findResetFailure(db, user, code) {
  const purpose = SECURITY_CODE_PURPOSES.RESET_PASSWORD;
  if (!user) return 'unknown-account';
  if (!hasPendingCode(user, purpose)) return 'no-pending-code';
  if (new Date() > new Date(user.resetCodeExpires)) return 'expired';
  const outcome = await checkSubmittedCode(db, user, { code, purpose });
  return outcome === CODE_CHECK.OK ? null : outcome;
}

async function applyNewPassword(db, userId, password) {
  const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);

  await db.collection('users').updateOne(
    { _id: userId },
    {
      $set: { password: hashedPassword, updatedAt: new Date() },
      $unset: {
        ...LOGIN_CODE_UNSET,
        ...LOGIN_FAILURES_UNSET,
        ...RESET_CODE_UNSET,
        ...RESET_FAILURES_UNSET,
      },
    }
  );

  await destroyUserSessions(userId);
}

export function setupResetPasswordRoute(app, db) {
  app.post('/api/auth/reset-password', async (req, res) => {
    const email = readEmail(req.body.email);
    const code = readTrimmed(req.body.code);
    const password = readString(req.body.password);

    if (!email || !code || !password) {
      return res.status(400).json({ error: 'error.auth.allFieldsRequired' });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: 'error.auth.passwordTooShort' });
    }

    try {
      const ip = getClientIp(req);
      if (!(await assertNotBanned(db, res, { ip }))) return;

      const user = await db.collection('users').findOne({ email });
      const pending = hasPendingCode(user, SECURITY_CODE_PURPOSES.RESET_PASSWORD);
      if (pending && !(await assertNotBanned(db, res, { user }))) return;

      const failure = await findResetFailure(db, user, code);
      if (failure) {
        logEvent(db, {
          event: 'auth-code-failed',
          userId: user?._id,
          ip,
          meta: { email: loggableEmail(email), reason: 'reset-password', failure },
        });
        return res.status(400).json({ error: INVALID_RESET_ERROR });
      }

      await applyNewPassword(db, user._id, password);
      if (isSessionOfUser(req.session, user._id)) await destroySession(req);

      logEvent(db, { event: 'user-reset-password', userId: user._id, ip });

      res.json({ status: 'ok' });
    } catch (err) {
      console.error('Reset password error:', err);
      res.status(500).json({ error: 'error.server' });
    }
  });
}
