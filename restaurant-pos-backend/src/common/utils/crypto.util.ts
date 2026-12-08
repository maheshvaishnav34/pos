import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';

const ARGON2_OPTIONS: argon2.HashOptions & { raw?: false } = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
  raw: false,
};

let cachedDummyHash: string | undefined;

export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, ARGON2_OPTIONS);
}

export async function verifyPassword(hash: string, plainPassword: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plainPassword);
  } catch {
    return false;
  }
}

export async function verifyPasswordTimingSafe(
  hash: string | null | undefined,
  plainPassword: string,
): Promise<boolean> {
  const dummyHash =
    cachedDummyHash ??
    (cachedDummyHash = await argon2.hash('dummy-timing-protection-secret-value', ARGON2_OPTIONS));

  const targetHash = hash ?? dummyHash;
  const matched = await verifyPassword(targetHash, plainPassword);
  return Boolean(hash && matched);
}

export function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function generateSecureToken(byteLength = 32): string {
  return randomBytes(byteLength).toString('hex');
}
