import crypto from 'node:crypto';
import fs from 'node:fs';
import { config } from '../config';

function loadKey(): Buffer {
  if (process.env.FPE_SECRET?.trim()) {
    return crypto.createHash('sha256').update(process.env.FPE_SECRET).digest();
  }
  if (fs.existsSync(config.secretPath)) {
    const raw = fs.readFileSync(config.secretPath, 'utf8').trim();
    const decoded = Buffer.from(raw, 'base64');
    if (decoded.length === 32) return decoded;
  }
  const key = crypto.randomBytes(32);
  fs.writeFileSync(config.secretPath, key.toString('base64'), { encoding: 'utf8', mode: 0o600 });
  return key;
}

let cachedKey: Buffer | null = null;

function key(): Buffer {
  cachedKey ??= loadKey();
  return cachedKey;
}

export function encryptSecret(plain: string): string {
  if (!plain) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), encrypted.toString('base64url')].join('.');
}

export function decryptSecret(payload: string): string {
  if (!payload) return '';
  const [version, ivRaw, tagRaw, dataRaw] = payload.split('.');
  if (version !== 'v1' || !ivRaw || !tagRaw || !dataRaw) return '';
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(ivRaw, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagRaw, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(dataRaw, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}
