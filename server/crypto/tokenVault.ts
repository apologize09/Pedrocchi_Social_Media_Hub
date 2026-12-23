import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

import { serverEnv } from '../env.ts'

const FORMAT_VERSION = 'v1'
const IV_BYTES = 12
const KEY_BYTES = 32

export interface TokenVaultKey {
  id: string
  key: Buffer
}

function decodeKeyMaterial(raw: string): Buffer {
  const trimmed = raw.trim()
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex')
  }
  try {
    const fromBase64 = Buffer.from(trimmed, 'base64')
    if (fromBase64.length === KEY_BYTES) return fromBase64
  } catch {
    // Fall through to utf8 length check.
  }
  const fromUtf8 = Buffer.from(trimmed, 'utf8')
  if (fromUtf8.length === KEY_BYTES) return fromUtf8
  throw new Error('TOKEN_ENCRYPTION_KEY must be 32 bytes')
}

function currentKey(): TokenVaultKey | null {
  const raw = serverEnv.tokenEncryptionKey
  const id = serverEnv.tokenEncryptionKeyId
  if (!raw || !id) return null
  return { id, key: decodeKeyMaterial(raw) }
}

function previousKey(): TokenVaultKey | null {
  const raw = serverEnv.tokenEncryptionKeyPrevious
  const id = serverEnv.tokenEncryptionKeyPreviousId
  if (!raw || !id) return null
  return { id, key: decodeKeyMaterial(raw) }
}

export function isTokenVaultConfigured(): boolean {
  try {
    return currentKey() !== null
  } catch {
    return false
  }
}

export function currentTokenKeyId(): string | null {
  return currentKey()?.id ?? null
}

function keyForId(keyId: string): Buffer {
  const current = currentKey()
  if (current?.id === keyId) return current.key
  const previous = previousKey()
  if (previous?.id === keyId) return previous.key
  throw new Error('Unknown token encryption key id')
}

function toBase64Url(value: Buffer): string {
  return value.toString('base64url')
}

function fromBase64Url(value: string): Buffer {
  return Buffer.from(value, 'base64url')
}

export function encryptSecret(plaintext: string): { cipher: string; keyId: string } {
  const current = currentKey()
  if (!current) {
    throw new Error('Token vault is not configured')
  }
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', current.key, iv)
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    keyId: current.id,
    cipher: [FORMAT_VERSION, current.id, toBase64Url(iv), toBase64Url(tag), toBase64Url(ciphertext)].join(
      '.',
    ),
  }
}

export function decryptSecret(cipherText: string): string {
  const parts = cipherText.split('.')
  if (parts.length !== 5 || parts[0] !== FORMAT_VERSION) {
    throw new Error('Token cipher format is invalid')
  }
  const [, keyId, ivPart, tagPart, dataPart] = parts
  const decipher = createDecipheriv('aes-256-gcm', keyForId(keyId), fromBase64Url(ivPart))
  decipher.setAuthTag(fromBase64Url(tagPart))
  return Buffer.concat([decipher.update(fromBase64Url(dataPart)), decipher.final()]).toString('utf8')
}

export function cipherKeyId(cipherText: string): string | null {
  const parts = cipherText.split('.')
  return parts.length === 5 && parts[0] === FORMAT_VERSION ? parts[1] : null
}
