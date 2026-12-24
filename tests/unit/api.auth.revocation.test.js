import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { PENDING_LOGIN_MAX_AGE_MS, SECURITY_CODE_PURPOSES } from '#src/shared/const.js';
import { hashCode, sendResetPasswordEmail, sendSecurityCodeEmail } from '#src/shared/email.js';
import { setupVerifyCodeRoute } from '#src/api/auth/verifyCode.js';
import { setupResendCodeRoute } from '#src/api/auth/resendCode.js';
import { setupResetPasswordRoute } from '#src/api/auth/resetPassword.js';
import { setupChangePasswordRoute } from '#src/api/auth/changePassword.js';
import {
  callRoute,
  createCollection,
  createDb,
  createReq,
  createRouteApp,
} from '../fixtures/routeHarness.js';

const sessionDirState = vi.hoisted(() => ({ dir: null }));

vi.mock('#src/shared/const.js', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    get SESSION_DIR() {
      return sessionDirState.dir;
    },
  };
});

vi.mock('bcryptjs', () => ({ default: { hash: vi.fn(), compare: vi.fn() } }));

vi.mock('#src/shared/email.js', async (importOriginal) => ({
  ...(await importOriginal()),
  sendSecurityCodeEmail: vi.fn(),
  sendResetPasswordEmail: vi.fn(),
}));

const USER_ID = '65f1c2a4b3d4e5f6a7b8c9d0';
const OTHER_USER_ID = '65f1c2a4b3d4e5f6a7b8c9d1';
const EMAIL = 'user@example.com';
const VERIFY = 'POST /api/auth/verify-code';
const RESEND = 'POST /api/auth/resend-code';
const RESET = 'POST /api/auth/reset-password';
const CHANGE = 'POST /api/auth/change-password';

function buildUser(overrides = {}) {
  return {
    _id: USER_ID,
    email: EMAIL,
    password: 'hash',
    securityCode: hashCode('123456'),
    securityCodeExpires: new Date(Date.now() + 60 * 1000),
    securityCodePurpose: SECURITY_CODE_PURPOSES.LOGIN,
    resetCode: hashCode('123456'),
    resetCodeExpires: new Date(Date.now() + 60 * 1000),
    ...overrides,
  };
}

function mount(setup, user = buildUser()) {
  const users = createCollection({
    findOne: vi.fn().mockResolvedValue(user),
    updateOne: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
    findOneAndUpdate: vi.fn().mockResolvedValue(user),
  });
  const logs = createCollection({ insertOne: vi.fn().mockResolvedValue({}) });
  const { app, routes } = createRouteApp();
  setup(app, createDb({ users, logs, blockedIps: createCollection() }));
  return { routes, users };
}

function pendingSession(overrides = {}) {
  return {
    pendingLoginId: USER_ID,
    pendingLoginAt: Date.now(),
    regenerate: (cb) => cb(),
    save: (cb) => cb(),
    destroy: vi.fn((cb) => cb()),
    ...overrides,
  };
}

const expiredSession = () =>
  pendingSession({ pendingLoginAt: Date.now() - PENDING_LOGIN_MAX_AGE_MS - 1000 });

function resetReq(session) {
  return createReq({ body: { email: EMAIL, code: '123456', password: 'password1' }, session });
}

describe('api/auth pending sign-in revocation', () => {
  beforeEach(() => {
    sessionDirState.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'revocation-'));
    vi.mocked(bcrypt.hash).mockResolvedValue('new-hash');
  });

  afterEach(() => {
    fs.rmSync(sessionDirState.dir, { recursive: true, force: true });
  });

  it('deletes the pending sign-ins of the account once the password is reset', async () => {
    const write = (name, data) =>
      fs.writeFileSync(path.join(sessionDirState.dir, `${name}.json`), JSON.stringify(data));
    write('pending', { pendingLoginId: USER_ID, pendingLoginAt: Date.now() });
    write('other', { pendingLoginId: OTHER_USER_ID, pendingLoginAt: Date.now() });
    const { routes } = mount(setupResetPasswordRoute);

    await callRoute(routes, RESET, resetReq());

    expect(fs.readdirSync(sessionDirState.dir)).toEqual(['other.json']);
  });

  it('destroys the requesting session when it is tied to the account', async () => {
    const session = pendingSession();
    const { routes } = mount(setupResetPasswordRoute);

    await callRoute(routes, RESET, resetReq(session));

    expect(session.destroy).toHaveBeenCalled();
  });

  it('keeps a requesting session tied to another account', async () => {
    const session = pendingSession({ pendingLoginId: OTHER_USER_ID });
    const { routes } = mount(setupResetPasswordRoute);

    await callRoute(routes, RESET, resetReq(session));

    expect(session.destroy).not.toHaveBeenCalled();
  });
});

describe('api/auth pending sign-in expiry', () => {
  it('refuses the code once the pending sign-in is too old, without writing', async () => {
    const { routes, users } = mount(setupVerifyCodeRoute);
    const body = { email: EMAIL, code: '123456' };

    const res = await callRoute(routes, VERIFY, createReq({ body, session: expiredSession() }));

    expect(res.statusCode).toBe(401);
    expect(users.updateOne).not.toHaveBeenCalled();
  });

  it('does not extend the pending sign-in on a resend', async () => {
    vi.mocked(sendSecurityCodeEmail).mockResolvedValue({ success: true });
    const user = buildUser({ securityCodeExpires: new Date(Date.now() - 60 * 1000) });
    const startedAt = Date.now() - 20 * 60 * 1000;
    const session = pendingSession({ pendingLoginAt: startedAt });
    const { routes } = mount(setupResendCodeRoute, user);
    const body = { email: EMAIL, purpose: 'login' };

    const res = await callRoute(routes, RESEND, createReq({ body, session }));

    expect(res.body.status).toBe('code_sent');
    expect(sendSecurityCodeEmail).toHaveBeenCalled();
    expect(session.pendingLoginAt).toBe(startedAt);
  });
});

describe('api/auth resend-code login purpose', () => {
  it.each([
    ['an unknown account', null, {}],
    ['an account with no pending sign-in', buildUser(), {}],
    ['a blocked account', buildUser({ isBlocked: true }), {}],
    ['an expired pending sign-in', buildUser(), expiredSession()],
  ])('asks to sign in again for %s', async (_label, user, session) => {
    const { routes, users } = mount(setupResendCodeRoute, user);
    const body = { email: EMAIL, purpose: 'login' };

    const res = await callRoute(routes, RESEND, createReq({ body, session }));

    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: 'error.auth.signInAgain' });
    expect(users.updateOne).not.toHaveBeenCalled();
    expect(sendSecurityCodeEmail).not.toHaveBeenCalled();
    expect(sendResetPasswordEmail).not.toHaveBeenCalled();
  });
});

describe('api/auth stale codes', () => {
  it('drops the reset code but not its failures once signed in', async () => {
    const { routes, users } = mount(setupVerifyCodeRoute);
    const body = { email: EMAIL, code: '123456' };

    await callRoute(routes, VERIFY, createReq({ body, session: pendingSession() }));

    const unset = Object.keys(users.findOneAndUpdate.mock.calls[0][1].$unset);
    expect(unset).toContain('resetCode');
    expect(unset).not.toContain('resetCodeFailures');
  });

  it('drops the login and reset codes on a password change', async () => {
    vi.mocked(bcrypt.compare).mockResolvedValue(true);
    vi.mocked(bcrypt.hash).mockResolvedValue('new-hash');
    sessionDirState.dir = path.join(os.tmpdir(), 'revocation-missing');
    const { routes, users } = mount(setupChangePasswordRoute);
    const req = createReq({
      body: { currentPassword: 'password1', newPassword: 'password2' },
      userId: USER_ID,
      session: pendingSession({ createdAt: Date.now() }),
    });

    await callRoute(routes, CHANGE, req);

    const unset = Object.keys(users.updateOne.mock.calls[0][1].$unset);
    expect(unset).toEqual(expect.arrayContaining(['securityCode', 'resetCode']));
  });
});
