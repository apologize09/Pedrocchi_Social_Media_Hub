import {
  declarePlatformCapabilities,
  unavailableResult,
} from '../../src/domain/creatorIntel/capabilities.ts'
import type {
  CreatorPlatformProvider,
  DiscoveredAccount,
  IntelPlatform,
  PageResult,
  ProviderCapabilities,
  ProviderResult,
} from '../../src/domain/creatorIntel/provider.ts'
import { serverEnv } from '../env.ts'

export abstract class BaseCreatorPlatformProvider implements CreatorPlatformProvider {
  abstract readonly platform: IntelPlatform

  capabilities(): ProviderCapabilities {
    return declarePlatformCapabilities(this.platform, {
      youtubeApiKeyConfigured: Boolean(serverEnv.youtubeApiKey),
    })
  }

  parseUrl(): ProviderResult<{ kind: 'account' | 'content'; idOrHandle: string }> {
    return unavailableResult('URL parsing lands in a later Phase 1 step.')
  }

  async discoverAccounts(): Promise<ProviderResult<PageResult<DiscoveredAccount>>> {
    const capabilities = this.capabilities()
    if (!capabilities.publicAccountDiscovery) {
      return unavailableResult(
        this.platform === 'youtube'
          ? 'YouTube public discovery requires YOUTUBE_API_KEY.'
          : `${this.platform} has no general public account search.`,
      )
    }
    return unavailableResult('Public discovery requests are not enabled in this phase.')
  }

  async importFromUrl(): Promise<ProviderResult<DiscoveredAccount>> {
    return unavailableResult('URL import lands in a later Phase 1 step.')
  }

  async fetchAccountProfile(): Promise<ProviderResult<unknown>> {
    return unavailableResult('Account profile fetch requires authorization.')
  }

  async fetchContentList(): Promise<ProviderResult<PageResult<unknown>>> {
    return unavailableResult('Content list fetch requires authorization.')
  }

  async fetchContentMetrics(): Promise<ProviderResult<Array<Record<string, number | null>>>> {
    return unavailableResult('Content metrics fetch requires authorization.')
  }

  async fetchAccountMetrics(): Promise<ProviderResult<Record<string, number | null>>> {
    return unavailableResult('Account metrics fetch requires authorization.')
  }
}
