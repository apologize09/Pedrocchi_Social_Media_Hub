import { BaseCreatorPlatformProvider } from './baseProvider.ts'

export class YouTubeProvider extends BaseCreatorPlatformProvider {
  readonly platform = 'youtube' as const
}
