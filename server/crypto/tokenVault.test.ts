import { afterEach, describe, expect, it } from 'vitest'

import { cipherKeyId, decryptSecret, encryptSecret } from './tokenVault.ts'

const original = {
  key: process.env.TOKEN_ENCRYPTION_KEY,
  id: process.env.TOKEN_ENCRYPTION_KEY_ID,
  previous: process.env.TOKEN_ENCRYPTION_KEY_PREVIOUS,
  previousId: process.env.TOKEN_ENCRYPTION_KEY_PREVIOUS_ID,
}

afterEach(() => {
  restore('TOKEN_ENCRYPTION_KEY', original.key)
  restore('TOKEN_ENCRYPTION_KEY_ID', original.id)
  restore('TOKEN_ENCRYPTION_KEY_PREVIOUS', original.previous)
  restore('TOKEN_ENCRYPTION_KEY_PREVIOUS_ID', original.previousId)
})

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
}

describe('token vault', () => {
  it('encrypts with AES-GCM and decrypts with the current or previous key', () => {
    process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString('base64')
    process.env.TOKEN_ENCRYPTION_KEY_ID = 'k1'
    const first = encryptSecret('secret-token')
    expect(first.cipher.startsWith('v1.k1.')).toBe(true)
    expect(first.cipher).not.toContain('secret-token')
    expect(decryptSecret(first.cipher)).toBe('secret-token')

    process.env.TOKEN_ENCRYPTION_KEY_PREVIOUS = process.env.TOKEN_ENCRYPTION_KEY
    process.env.TOKEN_ENCRYPTION_KEY_PREVIOUS_ID = 'k1'
    process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 2).toString('base64')
    process.env.TOKEN_ENCRYPTION_KEY_ID = 'k2'
    expect(decryptSecret(first.cipher)).toBe('secret-token')
    const rotated = encryptSecret('secret-token')
    expect(cipherKeyId(rotated.cipher)).toBe('k2')
  })
})
