import { BaseCreatorPlatformProvider } from './baseProvider.ts'

export class InstagramProvider extends BaseCreatorPlatformProvider {
  readonly platform = 'instagram' as const
}
