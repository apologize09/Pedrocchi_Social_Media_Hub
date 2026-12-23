import type {
  DiscoveredAccount,
  PageRequest,
  PageResult,
  ProviderContext,
  ProviderResult,
} from '../../src/domain/creatorIntel/provider.ts'
import { unavailableResult } from '../../src/domain/creatorIntel/capabilities.ts'
import { serverEnv } from '../env.ts'
import { BaseCreatorPlatformProvider } from './baseProvider.ts'
import { searchYoutubeChannels } from './youtubeSearch.ts'

export class YouTubeProvider extends BaseCreatorPlatformProvider {
  readonly platform = 'youtube' as const

  override async discoverAccounts(
    query: string,
    page: PageRequest,
    ctx: ProviderContext,
  ): Promise<ProviderResult<PageResult<DiscoveredAccount>>> {
    void ctx
    const apiKey = serverEnv.youtubeApiKey
    if (!apiKey) {
      return unavailableResult('YouTube public discovery requires YOUTUBE_API_KEY.')
    }
    return searchYoutubeChannels(query, page, apiKey)
  }
}
