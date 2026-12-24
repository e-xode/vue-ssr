import { describe, it, expect, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import { EMAIL_NOTICE_MAX_WAIT_MS } from '#src/shared/const.js';
import { hashCode, sendEmailChangeCodeEmail, sendEmailChangedNotice } from '#src/shared/email.js';
import { destroyUserSessions, startUserSession } from '#src/shared/security.js';
import { setupChangeEmailRoute } from '#src/api/auth/changeEmail.js';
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
  sendEmailChangeCodeEmail: vi.fn(),
  sendEmailChangedNotice: vi.fn(),
}));

vi.mock('#src/shared/security.js', async (importOriginal) => ({
  ...(await importOriginal()),
  destroyUserSessions: vi.fn(),
  startUserSession: vi.fn(),
}));

const USER_ID = '65f1c2a4b3d4e5f6a7b8c9d0';
const CHANGE = 'POST /api/auth/change-email';
const ROUTE = 'POST /api/auth/verify-email-change';

function buildPendingUser(overrides = {}) {
  return {
    _id: USER_ID,
    email: 'old@example.com',
    password: 'hash',
    pendingEmail: 'new@example.com',
    pendingEmailCode: hashCode('123456'),
    pendingEmailCodeExpires: new Date(Date.now() + 60 * 1000),
    ...overrides,
  };
}

function mount({ pending = buildPendingUser(), emailOwner = null, updateOne } = {}) {
  const findOne = vi.fn(async (filter) => (filter.email ? emailOwner : pending));
  const users = createCollection({
    findOne,
    updateOne: updateOne ?? vi.fn().mockResolvedValue({ modifiedCount: 1 }),
  });
  const logs = createCollection({ insertOne: vi.fn().mockResolvedValue({}) });
  const { app, routes } = createRouteApp();
  setupChangeEmailRoute(app, createDb({ users, logs }));
  return { routes, users };
}

function verifyReq(code) {
  return createReq({ body: { code }, userId: USER_ID, session: { createdAt: Date.now() } });
}

function changeReq(body = {}) {
  return createReq({
    body: { newEmail: 'new@example.com', currentPassword: 'password1', ...body },
    userId: USER_ID,
  });
}

describe('api/auth change-email', () => {
  it('stores a pending code and mails it to the new address', async () => {
    vi.mocked(bcrypt.compare).mockResolvedValue(true);
    vi.mocked(sendEmailChangeCodeEmail).mockResolvedValue({ success: true });
    const { routes, users } = mount();

    const res = await callRoute(routes, CHANGE, changeReq());

    expect(res.body).toEqual({ status: 'ok' });
    expect(bcrypt.compare).toHaveBeenCalledWith('password1', 'hash');
    expect(Object.keys(users.updateOne.mock.calls[0][1].$set)).toEqual([
      'pendingEmail',
      'pendingEmailCode',
      'pendingEmailCodeExpires',
      'pendingEmailCodeAttempts',
    ]);
    expect(sendEmailChangeCodeEmail).toHaveBeenCalledWith(
      'new@example.com',
      expect.any(String),
      'en'
    );
  });

  it.each([
    ['a missing password', { currentPassword: undefined }, 'hash', false, 'error.missingFields'],
    ['a wrong password', {}, 'hash', false, 'error.auth.wrongPassword'],
    ['an account without a password', {}, undefined, true, 'error.auth.wrongPassword'],
  ])('writes and sends nothing for %s', async (_label, body, password, matches, error) => {
    vi.mocked(bcrypt.compare).mockResolvedValue(matches);
    const emailOwner = { _id: 'other' };
    const { routes, users } = mount({ pending: buildPendingUser({ password }), emailOwner });

    const res = await callRoute(routes, CHANGE, changeReq(body));

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error });
    expect(users.updateOne).not.toHaveBeenCalled();
    expect(sendEmailChangeCodeEmail).not.toHaveBeenCalled();
  });
});

describe('api/auth verify-email-change', () => {
  it('confirms the new email with a code pasted with spaces', async () => {
    const { routes, users } = mount();

    const res = await callRoute(routes, ROUTE, verifyReq(' 123456 '));

    expect(res.body).toEqual({ status: 'ok', email: 'new@example.com' });
    const [, update] = users.updateOne.mock.calls.at(-1);
    expect(update.$set).toEqual({ email: 'new@example.com' });
    expect(Object.keys(update.$unset)).toContain('pendingEmailCode');
    expect(destroyUserSessions).toHaveBeenCalled();
    expect(startUserSession).toHaveBeenCalled();
  });

  it('clears the login and reset codes but keeps the email-change failures', async () => {
    const { routes, users } = mount();

    await callRoute(routes, ROUTE, verifyReq('123456'));

    const unset = Object.keys(users.updateOne.mock.calls.at(-1)[1].$unset);
    expect(unset).toEqual(expect.arrayContaining(['securityCode', 'resetCode']));
    expect(unset).not.toContain('pendingEmailCodeFailures');
    expect(unset).not.toContain('pendingEmailCodeFailuresSince');
  });

  it('notifies the previous address in the account locale', async () => {
    vi.mocked(sendEmailChangedNotice).mockResolvedValue({ success: true });
    const { routes } = mount({ pending: buildPendingUser({ locale: 'fr' }) });

    await callRoute(routes, ROUTE, verifyReq('123456'));

    expect(sendEmailChangedNotice).toHaveBeenCalledWith('old@example.com', 'fr');
  });

  it('still succeeds and logs when the notice cannot be sent', async () => {
    vi.mocked(sendEmailChangedNotice).mockResolvedValue({ success: false, error: 'smtp down' });
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { routes } = mount();

    const res = await callRoute(routes, ROUTE, verifyReq('123456'));

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ status: 'ok', email: 'new@example.com' });
    expect(logged).toHaveBeenCalledWith('Email changed notice failed:', 'smtp down');
  });

  it('does not wait for a hanging notice beyond the cap', async () => {
    vi.useFakeTimers();
    vi.mocked(sendEmailChangedNotice).mockReturnValue(new Promise(() => {}));
    const { routes } = mount();

    const responding = callRoute(routes, ROUTE, verifyReq('123456'));
    await vi.advanceTimersByTimeAsync(EMAIL_NOTICE_MAX_WAIT_MS);
    const res = await responding;
    vi.useRealTimers();

    expect(res.body).toEqual({ status: 'ok', email: 'new@example.com' });
  });

  it('counts a wrong code on its own attempt and failure counters', async () => {
    const { routes, users } = mount({ pending: buildPendingUser({ pendingEmailCodeAttempts: 2 }) });

    const res = await callRoute(routes, ROUTE, verifyReq('000000'));

    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: 'error.auth.invalidCode', attempts: 0 });
    expect(users.updateOne.mock.calls[0][1]).toEqual({ $inc: { pendingEmailCodeAttempts: 1 } });
    const [stage] = users.updateOne.mock.calls[1][1];
    expect(Object.keys(stage.$set)).toEqual([
      'pendingEmailCodeFailures',
      'pendingEmailCodeFailuresSince',
    ]);
  });

  it('refuses the right code once the attempt limit is reached', async () => {
    const updateOne = vi.fn().mockResolvedValue({ modifiedCount: 0 });
    const { routes } = mount({ updateOne });

    const res = await callRoute(routes, ROUTE, verifyReq('123456'));

    expect(res.statusCode).toBe(429);
    expect(startUserSession).not.toHaveBeenCalled();
  });

  it('answers 409 when the email was taken between the check and the update', async () => {
    const duplicate = Object.assign(new Error('E11000'), { code: 11000 });
    const updateOne = vi.fn(async (filter, update) => {
      if (update.$set?.email) throw duplicate;
      return { modifiedCount: 1 };
    });
    const { routes } = mount({ updateOne });

    const res = await callRoute(routes, ROUTE, verifyReq('123456'));

    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({ error: 'error.auth.emailAlreadyUsed' });
    expect(startUserSession).not.toHaveBeenCalled();
    expect(sendEmailChangedNotice).not.toHaveBeenCalled();
  });
});
