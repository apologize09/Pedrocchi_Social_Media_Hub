import { PLATFORMS } from '@/domain/enums'

import type { IntelPlatform, ProviderCapabilities } from './types'

export interface CapabilityRuntime {
  youtubeApiKeyConfigured: boolean
}

const PHASE1_NOTES: Record<IntelPlatform, string[]> = {
  youtube: [
    'Public account discovery uses the YouTube Data API and requires a server API key.',
    'URL import parses channel and video URLs without fetching pages.',
    'Authorized Analytics and owned-channel sync wait for OAuth in a later phase.',
  ],
  instagram: [
    'There is no general public account search.',
    'URL import parses profile, reel, and post URLs without fetching pages.',
    'Profile, media, and insights require a professional account and Meta authorization.',
  ],
  facebook: [
    'There is no general public account search.',
    'URL import parses Page and post URLs without fetching pages.',
    'Page content and insights require Page management authorization.',
  ],
  tiktok: [
    'There is no general public account search.',
    'URL import parses profile and video URLs without fetching pages.',
    'Display metrics require authorization of the creator account.',
  ],
}

export function declarePlatformCapabilities(
  platform: IntelPlatform,
  runtime: CapabilityRuntime,
): ProviderCapabilities {
  const publicAccountDiscovery = platform === 'youtube' && runtime.youtubeApiKeyConfigured
  return {
    platform,
    publicAccountDiscovery,
    urlImport: true,
    fetchAccountProfile: false,
    fetchContentList: false,
    fetchContentMetrics: false,
    fetchAccountMetrics: false,
    supportsIncrementalSync: false,
    supportsBatchMetrics: false,
    requiresOauth: true,
    requiresPlatformReview: true,
    notes: PHASE1_NOTES[platform],
  }
}

export function declareAllPlatformCapabilities(runtime: CapabilityRuntime): ProviderCapabilities[] {
  return PLATFORMS.map((platform) => declarePlatformCapabilities(platform, runtime))
}

export function unavailableResult(reason: string): {
  ok: false
  errorCode: 'UNAVAILABLE'
  unavailableReason: string
} {
  return {
    ok: false,
    errorCode: 'UNAVAILABLE',
    unavailableReason: reason,
  }
}
