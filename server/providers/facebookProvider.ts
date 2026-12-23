import { BaseCreatorPlatformProvider } from './baseProvider.ts'

export class FacebookProvider extends BaseCreatorPlatformProvider {
  readonly platform = 'facebook' as const
}
