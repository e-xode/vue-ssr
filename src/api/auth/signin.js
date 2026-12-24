import bcrypt from 'bcryptjs';
import { sendSecurityCodeEmail } from '#src/shared/email.js';
import { EMAIL_REGEX, SECURITY_CODE_PURPOSES } from '#src/shared/const.js';
import {
  createSecurityCode,
  getClientIp,
  isIpBlocked,
  setPendingLogin,
} from '#src/shared/security.js';
import { logEvent } from '#src/shared/logger.js';
import { readEmail, readString } from '#src/shared/utils.js';
import { deliverEmail } from '#src/api/emailDelivery.js';

export function setupSigninRoute(app, db) {
  app.post('/api/auth/signin', async (req, res) => {
    const email = readEmail(req.body.email);
    const password = readString(req.body.password);
    const locale = readString(req.body.locale);

    if (!email || !password) {
      return res.status(400).json({ error: 'error.auth.emailAndPasswordRequired' });
    }

    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'error.auth.invalidCredentials' });
    }

    try {
      const ip = getClientIp(req);

      if (await isIpBlocked(db, ip)) {
        logEvent(db, { event: 'auth-failed', ip, meta: { email, reason: 'ip-blocked' } });
        return res.status(403).json({ error: 'error.auth.blocked' });
      }

      const user = await db.collection('users').findOne({ email });
      if (!user) {
        logEvent(db, { event: 'auth-failed', ip, meta: { email, reason: 'user-not-found' } });
        return res.status(401).json({ error: 'error.auth.invalidCredentials' });
      }

      if (user.isBlocked) {
        logEvent(db, {
          event: 'auth-failed',
          userId: user._id,
          ip,
          meta: { email, reason: 'user-blocked' },
        });
        return res.status(403).json({ error: 'error.auth.blocked' });
      }

      const isValid = await bcrypt.compare(password, user.password);
      if (!isValid) {
        logEvent(db, {
          event: 'auth-failed',
          userId: user._id,
          ip,
          meta: { email, reason: 'invalid-password' },
        });
        return res.status(401).json({ error: 'error.auth.invalidCredentials' });
      }

      const { code, fields } = createSecurityCode(SECURITY_CODE_PURPOSES.LOGIN);
      await db.collection('users').updateOne({ _id: user._id }, { $set: fields });
      setPendingLogin(req, user._id);

      const sending = sendSecurityCodeEmail(email, code, locale || user.locale || 'en');
      if (!(await deliverEmail(res, sending))) return;

      logEvent(db, { event: 'user-signin', userId: user._id, ip, meta: { email } });

      res.json({ status: 'verification_pending', email });
    } catch (err) {
      console.error('Signin error:', err);
      res.status(500).json({ error: 'error.auth.signinFailed' });
    }
  });
}
