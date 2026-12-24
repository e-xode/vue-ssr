import { sendResetPasswordEmail, sendSecurityCodeEmail } from '#src/shared/email.js';
import { SECURITY_CODE_PURPOSES } from '#src/shared/const.js';
import {
  assertNotBanned,
  createSecurityCode,
  getClientIp,
  hasPendingCode,
  isPendingLogin,
  resendWaitSeconds,
} from '#src/shared/security.js';
import { logEvent } from '#src/shared/logger.js';
import { readEmail, readString } from '#src/shared/utils.js';
import { deliverEmail } from '#src/api/emailDelivery.js';

const SENDERS = {
  [SECURITY_CODE_PURPOSES.LOGIN]: sendSecurityCodeEmail,
  [SECURITY_CODE_PURPOSES.RESET_PASSWORD]: sendResetPasswordEmail,
};

function answerCooldown(res, { purpose, email, waitSeconds }) {
  if (purpose === SECURITY_CODE_PURPOSES.RESET_PASSWORD) {
    return res.json({ status: 'code_sent', email });
  }
  return res.status(429).json({ error: 'error.auth.waitBeforeResend', waitSeconds });
}

export function setupResendCodeRoute(app, db) {
  app.post('/api/auth/resend-code', async (req, res) => {
    const email = readEmail(req.body.email);
    const locale = readString(req.body.locale);
    const requestedPurpose = readString(req.body.purpose);

    if (!email) {
      return res.status(400).json({ error: 'error.auth.emailRequired' });
    }

    try {
      const ip = getClientIp(req);
      if (!(await assertNotBanned(db, res, { ip }))) return;

      const user = await db.collection('users').findOne({ email });
      const purpose = isPendingLogin(req, user)
        ? SECURITY_CODE_PURPOSES.LOGIN
        : SECURITY_CODE_PURPOSES.RESET_PASSWORD;
      if (requestedPurpose === SECURITY_CODE_PURPOSES.LOGIN && purpose !== requestedPurpose) {
        return res.status(401).json({ error: 'error.auth.signInAgain' });
      }
      if (!hasPendingCode(user, purpose)) {
        return res.json({ status: 'code_sent', email });
      }

      if (!(await assertNotBanned(db, res, { user }))) return;

      const waitSeconds = resendWaitSeconds(user, purpose);
      if (waitSeconds > 0) return answerCooldown(res, { purpose, email, waitSeconds });

      const { code, fields } = createSecurityCode(purpose);
      await db.collection('users').updateOne({ _id: user._id }, { $set: fields });

      const sending = SENDERS[purpose](email, code, locale || 'en');
      if (!(await deliverEmail(res, sending))) return;

      logEvent(db, { event: 'auth-resend-code', userId: user._id, ip, meta: { email, purpose } });

      res.json({ status: 'code_sent', email });
    } catch (err) {
      console.error('Resend code error:', err);
      res.status(500).json({ error: 'error.server' });
    }
  });
}
