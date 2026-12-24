import { describe, it, expect, vi } from 'vitest';
import { createCors } from '#src/api/http/hardening.js';

const SITE_URL = 'https://app.example.com';
const LOCAL_URL = 'http://localhost:3002';

function runCors(isProduction, origin) {
  const headers = {};
  const res = {
    getHeader: (name) => headers[name],
    setHeader: (name, value) => {
      headers[name] = value;
    },
  };
  const next = vi.fn();
  const req = { method: 'POST', headers: origin ? { origin } : {} };

  createCors({ siteUrl: SITE_URL, port: 3002, isProduction })(req, res, next);

  return { next, headers };
}

describe('api/http/hardening.js createCors', () => {
  it('refuses the localhost origin in production', () => {
    const { next, headers } = runCors(true, LOCAL_URL);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(headers['Access-Control-Allow-Origin']).toBeUndefined();
  });

  it('allows the localhost origin outside production', () => {
    const { next, headers } = runCors(false, LOCAL_URL);

    expect(next).toHaveBeenCalledWith();
    expect(headers['Access-Control-Allow-Origin']).toBe(LOCAL_URL);
  });

  it.each([true, false])('allows the site URL (production: %s)', (isProduction) => {
    const { next, headers } = runCors(isProduction, SITE_URL);

    expect(next).toHaveBeenCalledWith();
    expect(headers['Access-Control-Allow-Origin']).toBe(SITE_URL);
  });

  it.each([true, false])('allows a request without an origin (production: %s)', (isProduction) => {
    const { next } = runCors(isProduction);

    expect(next).toHaveBeenCalledWith();
  });

  it('refuses an unknown origin', () => {
    const { next } = runCors(false, 'https://evil.example.org');

    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });
});
