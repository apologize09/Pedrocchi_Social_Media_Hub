import { createGoogleAuthAdapter } from './googleAuth.ts'
import { createMetaAuthAdapter } from './metaAuth.ts'
import { createTiktokAuthAdapter } from './tiktokAuth.ts'
import type { AuthProviderId, PlatformAuthAdapter } from './types.ts'

const adapters: Record<AuthProviderId, PlatformAuthAdapter> = {
  google: createGoogleAuthAdapter(),
  meta: createMetaAuthAdapter(),
  tiktok: createTiktokAuthAdapter(),
}

export function getAuthAdapter(provider: string): PlatformAuthAdapter {
  if (provider === 'google' || provider === 'meta' || provider === 'tiktok') {
    return adapters[provider]
  }
  throw new Error('Unknown authorization provider')
}

export function listAuthAdapters(): PlatformAuthAdapter[] {
  return Object.values(adapters)
}

export type { AuthProviderId, AuthorizedResource, PlatformAuthAdapter } from './types.ts'
