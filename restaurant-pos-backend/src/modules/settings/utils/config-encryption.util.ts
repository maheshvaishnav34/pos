import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { isRecord } from '../../../common/utils/env.util.js';

export interface EncryptedConfigEnvelope {
  v: 1;
  alg: 'aes-256-gcm';
  iv: string;
  tag: string;
  ciphertext: string;
}

function resolveAesKey(secretOverride?: string): Buffer {
  const rawSecret =
    secretOverride ??
    process.env.CONFIG_ENCRYPTION_KEY ??
    process.env.JWT_SECRET ??
    'restaurant-pos-settings-fallback-key';
  return createHash('sha256').update(rawSecret).digest();
}

export function encryptConnectorConfig(
  config: Record<string, unknown>,
  secretOverride?: string,
): EncryptedConfigEnvelope {
  const key = resolveAesKey(secretOverride);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(config), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    ciphertext: encrypted.toString('hex'),
  };
}

export function isEncryptedConfigEnvelope(value: unknown): value is EncryptedConfigEnvelope {
  return (
    isRecord(value) &&
    value.v === 1 &&
    value.alg === 'aes-256-gcm' &&
    typeof value.iv === 'string' &&
    typeof value.tag === 'string' &&
    typeof value.ciphertext === 'string'
  );
}

export function decryptConnectorConfig(
  stored: unknown,
  secretOverride?: string,
): Record<string, unknown> {
  if (!isEncryptedConfigEnvelope(stored)) {
    return isRecord(stored) ? stored : {};
  }

  const key = resolveAesKey(secretOverride);
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(stored.iv, 'hex'));
  decipher.setAuthTag(Buffer.from(stored.tag, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(stored.ciphertext, 'hex')),
    decipher.final(),
  ]);
  const parsed: unknown = JSON.parse(decrypted.toString('utf8'));
  return isRecord(parsed) ? parsed : {};
}

function maskLeafValue(val: unknown): unknown {
  if (typeof val === 'string') {
    if (val.length <= 4) {
      return '****';
    }
    return `****${val.slice(-4)}`;
  }
  if (Array.isArray(val)) {
    return val.map((item) => maskLeafValue(item));
  }
  if (isRecord(val)) {
    return maskConnectorConfig(val);
  }
  return '****';
}

export function maskConnectorConfig(config: Record<string, unknown>): Record<string, unknown> {
  const masked: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(config)) {
    masked[key] = maskLeafValue(val);
  }
  return masked;
}
