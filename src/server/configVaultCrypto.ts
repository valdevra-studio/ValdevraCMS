/**
 * Server-side authenticated encryption vault helper (AES-256-GCM) with HKDF
 * key separation derived strictly from an external master key environment variable
 * (`VALDEVRA_CONFIG_MASTER_KEY`).
 *
 * Security invariants:
 * - Never generates or persists a master key alongside encrypted ciphertext.
 * - Never logs or echoes plaintext values.
 * - Uses fresh random 96-bit nonces for every encryption operation.
 * - Binds scope + key metadata as Additional Authenticated Data (AAD) so
 *   ciphertexts cannot be transplanted between Studio, Projects, or profiles.
 */
import crypto from 'node:crypto';

export interface EncryptedVaultEnvelope {
  alg: 'aes-256-gcm';
  keyVersion: number;
  ivB64: string;
  tagB64: string;
  ciphertextB64: string;
  aadContext: string;
  encryptedAt: string;
}

const MIN_MASTER_KEY_BYTES = 16;

function resolveMasterKey(override?: string): Buffer | null {
  const raw = (override ?? process.env.VALDEVRA_CONFIG_MASTER_KEY ?? '').trim();
  if (!raw) return null;
  if (raw.length < MIN_MASTER_KEY_BYTES) return null;
  if (/^[a-fA-F0-9]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

function deriveScopedKey(masterKey: Buffer, aadContext: string): Buffer {
  const derived = crypto.hkdfSync(
    'sha256',
    masterKey,
    Buffer.from('valdevra-config-vault-v1', 'utf8'),
    Buffer.from(aadContext, 'utf8'),
    32
  );
  return Buffer.from(derived);
}

export function isConfigVaultMasterKeyConfigured(override?: string): boolean {
  return resolveMasterKey(override) !== null;
}

export function encryptVaultSecret(
  plaintext: string,
  aadContext: string,
  options?: { masterKey?: string; keyVersion?: number }
): EncryptedVaultEnvelope {
  const masterKey = resolveMasterKey(options?.masterKey);
  if (!masterKey) {
    throw new Error(
      'VALDEVRA_CONFIG_MASTER_KEY is not configured (minimum 16 characters or 64-char hex key required).'
    );
  }
  if (!plaintext) {
    throw new Error('Cannot encrypt an empty secret value.');
  }
  const key = deriveScopedKey(masterKey, aadContext);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(aadContext, 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    alg: 'aes-256-gcm',
    keyVersion: options?.keyVersion ?? 1,
    ivB64: iv.toString('base64'),
    tagB64: tag.toString('base64'),
    ciphertextB64: ciphertext.toString('base64'),
    aadContext,
    encryptedAt: new Date().toISOString(),
  };
}

export function decryptVaultSecret(
  envelope: EncryptedVaultEnvelope,
  expectedAadContext: string,
  options?: { masterKey?: string }
): string {
  const masterKey = resolveMasterKey(options?.masterKey);
  if (!masterKey) {
    throw new Error('VALDEVRA_CONFIG_MASTER_KEY is not configured.');
  }
  if (envelope.alg !== 'aes-256-gcm') {
    throw new Error(`Unsupported vault encryption algorithm "${envelope.alg}".`);
  }
  if (envelope.aadContext !== expectedAadContext) {
    throw new Error('Secret scope context mismatch — decryption aborted.');
  }
  const key = deriveScopedKey(masterKey, expectedAadContext);
  const iv = Buffer.from(envelope.ivB64, 'base64');
  const tag = Buffer.from(envelope.tagB64, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertextB64, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(expectedAadContext, 'utf8'));
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}
