import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

// OWASP-listed scrypt setting that fits Node's default 32 MB scrypt memory limit.
const SCRYPT = { N: 2 ** 14, r: 8, p: 5 };
const KEY_LENGTH = 64;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEY_LENGTH, SCRYPT);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = await scryptAsync(password, Buffer.from(salt, 'hex'), KEY_LENGTH, SCRYPT);
  // Constant-time, so the comparison time does not leak how many bytes matched.
  return timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
}
