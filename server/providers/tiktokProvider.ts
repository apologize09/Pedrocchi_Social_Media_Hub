import { BaseCreatorPlatformProvider } from './baseProvider.ts'

export class TikTokProvider extends BaseCreatorPlatformProvider {
  readonly platform = 'tiktok' as const
}
