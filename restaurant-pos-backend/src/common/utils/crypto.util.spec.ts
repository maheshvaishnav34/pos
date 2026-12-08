import {
  generateSecureToken,
  hashPassword,
  hashToken,
  verifyPassword,
  verifyPasswordTimingSafe,
} from './crypto.util.js';

describe('crypto.util', () => {
  it('hashes and verifies passwords using Argon2id', async () => {
    const plain = 'SecurePos@2026';
    const hash = await hashPassword(plain);

    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(hash).not.toContain(plain);
    await expect(verifyPassword(hash, plain)).resolves.toBe(true);
    await expect(verifyPassword(hash, 'WrongPassword@2026')).resolves.toBe(false);
  });

  it('performs timing-safe verification when user hash is absent', async () => {
    await expect(verifyPasswordTimingSafe(null, 'AnyPassword123')).resolves.toBe(false);
    await expect(verifyPasswordTimingSafe(undefined, 'AnyPassword123')).resolves.toBe(false);

    const validHash = await hashPassword('CorrectPass@1');
    await expect(verifyPasswordTimingSafe(validHash, 'CorrectPass@1')).resolves.toBe(true);
    await expect(verifyPasswordTimingSafe(validHash, 'WrongPass@1')).resolves.toBe(false);
  });

  it('produces deterministic SHA-256 digests and CSPRNG tokens', () => {
    const raw = generateSecureToken(32);
    expect(raw).toHaveLength(64);
    expect(hashToken(raw)).toHaveLength(64);
    expect(hashToken(raw)).toBe(hashToken(raw));
    expect(hashToken(raw)).not.toBe(raw);
  });
});
