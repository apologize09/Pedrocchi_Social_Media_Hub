import type { IntelPlatform } from '../../src/domain/creatorIntel/provider.ts'
import { FacebookProvider } from './facebookProvider.ts'
import { InstagramProvider } from './instagramProvider.ts'
import { TikTokProvider } from './tiktokProvider.ts'
import type { CreatorPlatformProvider } from './types.ts'
import { YouTubeProvider } from './youtubeProvider.ts'

const providers: Record<IntelPlatform, CreatorPlatformProvider> = {
  youtube: new YouTubeProvider(),
  instagram: new InstagramProvider(),
  facebook: new FacebookProvider(),
  tiktok: new TikTokProvider(),
}

export function getCreatorPlatformProvider(platform: IntelPlatform): CreatorPlatformProvider {
  return providers[platform]
}

export function listCreatorPlatformProviders(): CreatorPlatformProvider[] {
  return [providers.youtube, providers.instagram, providers.facebook, providers.tiktok]
}
