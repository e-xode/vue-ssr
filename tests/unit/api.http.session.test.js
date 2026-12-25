import express from 'express';
import { describe, it, expect } from 'vitest';
import {
  assertProductionSecret,
  createSessionMiddleware,
  isStrongSessionSecret,
} from '#src/api/http/session.js';
import { SESSION_FALLBACK_SECRET } from '#src/api/http/constants.js';

const STRONG_SECRET = 'a'.repeat(16) + 'b'.repeat(16);

describe('api/http/session.js', () => {
  describe('isStrongSessionSecret', () => {
    it('accepts a value of at least 32 characters', () => {
      expect(isStrongSessionSecret(STRONG_SECRET)).toBe(true);
    });

    it('rejects short values, placeholders and non-strings', () => {
      expect(isStrongSessionSecret('short-secret')).toBe(false);
      expect(isStrongSessionSecret(SESSION_FALLBACK_SECRET)).toBe(false);
      expect(isStrongSessionSecret('your-secret-key-change-in-production')).toBe(false);
      expect(isStrongSessionSecret(undefined)).toBe(false);
    });
  });

  describe('assertProductionSecret', () => {
    it('does not check the secret outside production', () => {
      expect(() => assertProductionSecret({ NODE_ENV: 'development' })).not.toThrow();
      expect(() =>
        assertProductionSecret({ NODE_ENV: 'development', COOKIE_SECRET: 'short' })
      ).not.toThrow();
    });

    it('throws in production when the secret is missing', () => {
      expect(() => assertProductionSecret({ NODE_ENV: 'production' })).toThrow(/required/);
    });

    it('throws in production for a short secret or the documented placeholder', () => {
      expect(() =>
        assertProductionSecret({ NODE_ENV: 'production', COOKIE_SECRET: 'short-secret' })
      ).toThrow(/too weak/);
      expect(() =>
        assertProductionSecret({
          NODE_ENV: 'production',
          COOKIE_SECRET: 'your-secret-key-change-in-production',
        })
      ).toThrow(/too weak/);
    });

    it('accepts a strong secret in production', () => {
      expect(() =>
        assertProductionSecret({ NODE_ENV: 'production', COOKIE_SECRET: STRONG_SECRET })
      ).not.toThrow();
    });
  });

  describe('createSessionMiddleware', () => {
    it('renews the cookie on each request of a signed-in session and sets none otherwise', async () => {
      const app = express();
      app.use(createSessionMiddleware({ isProduction: false, secret: STRONG_SECRET }));
      app.get('/sign-in', (req, res) => {
        req.session.userId = 'user-id';
        res.end();
      });
      app.get('/read', (req, res) => res.end());
      app.get('/sign-out', (req, res) => req.session.destroy(() => res.end()));
      const server = app.listen(0);
      const base = `http://127.0.0.1:${server.address().port}`;

      try {
        const anonymous = await fetch(`${base}/read`);
        expect(anonymous.headers.get('set-cookie')).toBeNull();

        const signedIn = await fetch(`${base}/sign-in`);
        const cookie = signedIn.headers.get('set-cookie').split(';')[0];
        const next = await fetch(`${base}/read`, { headers: { cookie } });
        expect(next.headers.get('set-cookie')).toContain(cookie);
        expect(next.headers.get('set-cookie')).toContain('Expires=');

        await fetch(`${base}/sign-out`, { headers: { cookie } });
      } finally {
        server.close();
      }
    });
  });
});
