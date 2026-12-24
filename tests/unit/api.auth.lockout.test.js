import { describe, it, expect, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import {
  CODE_LOCKOUT_MAX_FAILURES,
  SECURITY_CODE_EXPIRY_MS,
  SECURITY_CODE_PURPOSES,
} from '#src/shared/const.js';
import { hashCode, sendResetPasswordEmail, sendSecurityCodeEmail } from '#src/shared/email.js';
import { destroyUserSessions } from '#src/shared/security.js';
import { setupVerifyCodeRoute } from '#src/api/auth/verifyCode.js';
import { setupResendCodeRoute } from '#src/api/auth/resendCode.js';
import { setupResetPasswordRoute } from '#src/api/auth/resetPassword.js';
import { setupForgotPasswordRoute } from '#src/api/auth/forgotPassword.js';
import {
  callRoute,
  createCollection,
  createDb,
  createReq,
  createRouteApp,
} from '../fixtures/routeHarness.js';

vi.mock('bcryptjs', () => ({ default: { hash: vi.fn(), compare: vi.fn() } }));

vi.mock('#src/shared/email.js', async (importOriginal) => ({
  ...(await importOriginal()),
  sendSecurityCodeEmail: vi.fn(),
  sendResetPasswordEmail: vi.fn(),
}));

vi.mock('#src/shared/security.js', async (importOriginal) => ({
  ...(await importOriginal()),
  destroyUserSessions: vi.fn(),
}));

const USER_ID = '65f1c2a4b3d4e5f6a7b8c9d0';
const EMAIL = 'user@example.com';
const VERIFY = 'POST /api/auth/verify-code';
const RESEND = 'POST /api/auth/resend-code';
const RESET = 'POST /api/auth/reset-password';
const FORGOT = 'POST /api/auth/forgot-password';

const soon = () => new Date(Date.now() + 60 * 1000);
const past = () => new Date(Date.now() - 60 * 1000);
const justIssued = () => new Date(Date.now() + SECURITY_CODE_EXPIRY_MS);

function loginSlot(overrides = {}) {
  return {
    _id: USER_ID,
    email: EMAIL,
    securityCode: hashCode('123456'),
    securityCodeExpires: soon(),
    securityCodePurpose: SECURITY_CODE_PURPOSES.LOGIN,
    ...overrides,
  };
}

function resetSlot(overrides = {}) {
  return {
    _id: USER_ID,
    email: EMAIL,
    resetCode: hashCode('123456'),
    resetCodeExpires: soon(),
    ...overrides,
  };
}

const resetLock = () => ({
  resetCodeFailures: CODE_LOCKOUT_MAX_FAILURES,
  resetCodeFailuresSince: past(),
});

function mount(setup, user, { modifiedCount = 1 } = {}) {
  const users = createCollection({
    findOne: vi.fn().mockResolvedValue(user),
    updateOne: vi.fn().mockResolvedValue({ modifiedCount }),
    findOneAndUpdate: vi.fn().mockResolvedValue(user),
  });
  const logs = createCollection({ insertOne: vi.fn().mockResolvedValue({}) });
  const { app, routes } = createRouteApp();
  setup(app, createDb({ users, logs, blockedIps: createCollection() }));
  return { routes, users, logs };
}

function pendingSession(pendingLoginId = USER_ID) {
  const pendingLoginAt = Date.now();
  return { pendingLoginId, pendingLoginAt, regenerate: (cb) => cb(), save: (cb) => cb() };
}

function resetReq(code = '123456') {
  return createReq({ body: { email: EMAIL, code, password: 'password1' } });
}

describe('api/auth separate code slots', () => {
  it('keeps sign-in open while the reset flow is locked', async () => {
    const { routes } = mount(setupVerifyCodeRoute, loginSlot(resetLock()));
    const req = createReq({ body: { email: EMAIL, code: '123456' }, session: pendingSession() });

    const res = await callRoute(routes, VERIFY, req);

    expect(res.body.status).toBe('verified');
  });

  it('records a wrong reset code on the reset counters only', async () => {
    const { routes, users } = mount(setupResetPasswordRoute, resetSlot());

    await callRoute(routes, RESET, resetReq('000000'));

    expect(users.updateOne.mock.calls[0][1]).toEqual({ $inc: { resetCodeAttempts: 1 } });
    const [stage] = users.updateOne.mock.calls[1][1];
    expect(Object.keys(stage.$set)).toEqual(['resetCodeFailures', 'resetCodeFailuresSince']);
  });

  it('leaves a pending login code intact when a reset is requested', async () => {
    vi.mocked(sendResetPasswordEmail).mockResolvedValue({ success: true });
    const { routes, users } = mount(setupForgotPasswordRoute, loginSlot());

    await callRoute(routes, FORGOT, createReq({ body: { email: EMAIL } }));

    expect(Object.keys(users.updateOne.mock.calls[0][1].$set)).toEqual([
      'resetCode',
      'resetCodeExpires',
      'resetCodeAttempts',
    ]);
  });

  it('clears both slots and both counters once the password is reset', async () => {
    vi.mocked(bcrypt.hash).mockResolvedValue('new-hash');
    const { routes, users } = mount(setupResetPasswordRoute, resetSlot());

    const res = await callRoute(routes, RESET, resetReq());

    expect(res.body).toEqual({ status: 'ok' });
    const [, update] = users.updateOne.mock.calls.at(-1);
    expect(Object.keys(update.$unset)).toEqual(
      expect.arrayContaining([
        'securityCode',
        'codeFailures',
        'codeFailuresSince',
        'resetCode',
        'resetCodeFailures',
        'resetCodeFailuresSince',
      ])
    );
  });
});

describe('api/auth login code bound to the browser', () => {
  it.each([
    ['no pending sign-in', {}],
    ['the pending sign-in of another account', pendingSession('65f1c2a4b3d4e5f6a7b8c9d1')],
  ])('answers 401 without writing for a session with %s', async (_label, session) => {
    const { routes, users } = mount(setupVerifyCodeRoute, loginSlot());
    const req = createReq({ body: { email: EMAIL, code: '123456' }, session });

    const res = await callRoute(routes, VERIFY, req);

    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: 'error.auth.invalidCode' });
    expect(users.updateOne).not.toHaveBeenCalled();
    expect(users.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('does not resend a login code to a browser that never gave the password', async () => {
    const user = loginSlot({ securityCodeExpires: past() });
    const { routes, users } = mount(setupResendCodeRoute, user);

    const res = await callRoute(routes, RESEND, createReq({ body: { email: EMAIL } }));

    expect(res.body).toEqual({ status: 'code_sent', email: EMAIL });
    expect(users.updateOne).not.toHaveBeenCalled();
    expect(sendSecurityCodeEmail).not.toHaveBeenCalled();
  });
});

describe('api/auth resend cooldown', () => {
  it('answers code_sent without sending during a reset cooldown', async () => {
    const user = resetSlot({ resetCodeExpires: justIssued() });
    const { routes, users } = mount(setupResendCodeRoute, user);

    const res = await callRoute(routes, RESEND, createReq({ body: { email: EMAIL } }));

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ status: 'code_sent', email: EMAIL });
    expect(users.updateOne).not.toHaveBeenCalled();
    expect(sendResetPasswordEmail).not.toHaveBeenCalled();
  });

  it('keeps reporting the wait to the browser that is signing in', async () => {
    const user = loginSlot({ securityCodeExpires: justIssued() });
    const { routes } = mount(setupResendCodeRoute, user);
    const req = createReq({ body: { email: EMAIL }, session: pendingSession() });

    const res = await callRoute(routes, RESEND, req);

    expect(res.statusCode).toBe(429);
    expect(res.body.waitSeconds).toBeGreaterThan(0);
  });
});

describe('api/auth reset-password uniform refusal', () => {
  it.each([
    ['unknown-account', null, '123456', 1],
    ['no-pending-code', loginSlot(), '123456', 1],
    ['invalid', resetSlot(), '000000', 1],
    ['expired', resetSlot({ resetCodeExpires: past() }), '123456', 1],
    ['exhausted', resetSlot(), '123456', 0],
    ['locked', resetSlot(resetLock()), '123456', 1],
  ])('answers the same error and logs %s', async (failure, user, code, modifiedCount) => {
    const { routes, logs } = mount(setupResetPasswordRoute, user, { modifiedCount });

    const res = await callRoute(routes, RESET, resetReq(code));

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: 'error.auth.invalidResetRequest' });
    expect(logs.insertOne.mock.calls[0][0].meta.failure).toBe(failure);
    expect(destroyUserSessions).not.toHaveBeenCalled();
  });
});
