import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AVATAR_MAX_BYTES, AVATAR_MIME_EXTENSIONS } from '#src/shared/const.js';
import {
  createCollection,
  createDb,
  createReq,
  createRes,
  createRouteApp,
} from '../fixtures/routeHarness.js';

const multerState = vi.hoisted(() => ({ options: null, nextError: null }));

vi.mock('multer', () => {
  const multer = (options) => {
    multerState.options = options;
    return { single: () => (req, res, cb) => cb(multerState.nextError) };
  };
  multer.diskStorage = (config) => config;
  return { default: multer };
});

vi.mock('node:fs', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, default: { ...original.default, mkdirSync: () => undefined } };
});

const { resolveAvatarPath, setupAvatarRoute, uploadAvatar } =
  await import('#src/api/auth/avatar.js');

function runUpload(error) {
  multerState.nextError = error;
  const res = createRes();
  const next = vi.fn();
  uploadAvatar({}, res, next);
  return { res, next };
}

describe('api/auth/avatar.js resolveAvatarPath', () => {
  it('resolves a stored avatar URL inside the avatars directory', () => {
    const resolved = resolveAvatarPath('/uploads/avatars/a.png');

    expect(resolved).toBe(path.resolve('public/uploads/avatars/a.png'));
  });

  it.each([
    '/uploads/avatars/../../../.env',
    '/../server.js',
    '/uploads/other/a.png',
    '/uploads/avatars',
    '',
    null,
    { $ne: null },
  ])('refuses %j', (avatarUrl) => {
    expect(resolveAvatarPath(avatarUrl)).toBeNull();
  });
});

describe('api/auth/avatar.js', () => {
  it('limits the upload to one file of the configured size', () => {
    expect(multerState.options.limits).toEqual({ fileSize: AVATAR_MAX_BYTES, files: 1 });
  });

  it('derives the stored extension from the MIME type, not the original name', () => {
    const { storage } = multerState.options;
    const cb = vi.fn();

    storage.filename({}, { mimetype: 'image/png', originalname: 'evil.html' }, cb);

    expect(cb.mock.calls[0][1]).toMatch(/^[0-9a-f-]{36}\.png$/);
    expect(Object.keys(AVATAR_MIME_EXTENSIONS)).toContain('image/png');
  });

  it('rejects MIME types that are not in the map, including prototype keys', () => {
    const { fileFilter } = multerState.options;
    const cb = vi.fn();

    fileFilter({}, { mimetype: 'constructor' }, cb);

    expect(cb.mock.calls[0][0].code).toBe('LIMIT_UNEXPECTED_TYPE');
  });

  it('accepts an allowed MIME type', () => {
    const { fileFilter } = multerState.options;
    const cb = vi.fn();

    fileFilter({}, { mimetype: 'image/webp' }, cb);

    expect(cb).toHaveBeenCalledWith(null, true);
  });

  it('continues to the handler when multer reports no error', () => {
    const { next } = runUpload(null);

    expect(next).toHaveBeenCalled();
  });

  it('answers 413 for an oversize file', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const { res, next } = runUpload({ code: 'LIMIT_FILE_SIZE' });

    expect(res.statusCode).toBe(413);
    expect(res.body).toEqual({ error: 'error.avatar.tooLarge' });
    expect(next).not.toHaveBeenCalled();
  });

  it('answers 415 for a wrong file type', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const { res } = runUpload({ code: 'LIMIT_UNEXPECTED_TYPE' });

    expect(res.statusCode).toBe(415);
    expect(res.body).toEqual({ error: 'error.avatar.invalidType' });
  });

  it('answers 500 with the generic key for any other upload error', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const { res } = runUpload(new Error('disk full'));

    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: 'error.server' });
  });
});

const HEADERS = {
  'image/jpeg': Buffer.from('ffd8ffe000104a464946', 'hex'),
  'image/png': Buffer.from('89504e470d0a1a0a0000000d', 'hex'),
  'image/webp': Buffer.from('524946461a00000057454250', 'hex'),
};

async function postAvatar({ mimetype, content, missing = false }) {
  multerState.nextError = null;
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'avatar-'));
  const filePath = path.join(dir, 'upload');
  if (!missing) await fs.writeFile(filePath, content);
  const users = createCollection({ findOne: vi.fn().mockResolvedValue({}), updateOne: vi.fn() });
  const { app, routes } = createRouteApp();
  setupAvatarRoute(app, createDb({ users, logs: createCollection() }));
  const req = createReq({ file: { path: filePath, filename: 'upload', mimetype } });
  const res = createRes();
  for (const handler of routes['POST /api/auth/avatar'].slice(1)) {
    let advanced = false;
    await handler(req, res, () => {
      advanced = true;
    });
    if (!advanced) break;
  }
  const stored = await fs.readdir(dir);
  await fs.rm(dir, { recursive: true });
  return { res, users, stored };
}

describe('api/auth/avatar.js content check', () => {
  it.each(Object.entries(HEADERS))(
    'keeps a %s file whose content matches',
    async (mimetype, content) => {
      const { res, users, stored } = await postAvatar({ mimetype, content });

      expect(res.statusCode).toBe(200);
      expect(users.updateOne).toHaveBeenCalled();
      expect(stored).toEqual(['upload']);
    }
  );

  it.each([
    ['text declared as PNG', 'image/png', Buffer.from('plain text, not an image')],
    ['JPEG declared as PNG', 'image/png', HEADERS['image/jpeg']],
    ['a RIFF file that is not WebP', 'image/webp', Buffer.from('524946461a00000057415645', 'hex')],
    ['an empty file', 'image/jpeg', Buffer.alloc(0)],
  ])('refuses and removes %s', async (_, mimetype, content) => {
    const { res, users, stored } = await postAvatar({ mimetype, content });

    expect(res.statusCode).toBe(415);
    expect(res.body).toEqual({ error: 'error.avatar.invalidType' });
    expect(users.findOne).not.toHaveBeenCalled();
    expect(users.updateOne).not.toHaveBeenCalled();
    expect(stored).toEqual([]);
  });

  it('answers a server error when the stored file cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const { res, users } = await postAvatar({ mimetype: 'image/png', missing: true });

    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: 'error.server' });
    expect(users.updateOne).not.toHaveBeenCalled();
  });
});
