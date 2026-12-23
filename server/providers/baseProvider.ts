import {
  declarePlatformCapabilities,
  unavailableResult,
} from '../../src/domain/creatorIntel/capabilities.ts'
import type {
  CreatorPlatformProvider,
  DiscoveredAccount,
  IntelPlatform,
  PageRequest,
  PageResult,
  ProviderCapabilities,
  ProviderContext,
  ProviderResult,
} from '../../src/domain/creatorIntel/provider.ts'
import { parseCreatorIntelUrl } from '../../src/domain/creatorIntel/urlSafety.ts'
import { serverEnv } from '../env.ts'

export abstract class BaseCreatorPlatformProvider implements CreatorPlatformProvider {
  abstract readonly platform: IntelPlatform

  capabilities(): ProviderCapabilities {
    return declarePlatformCapabilities(this.platform, {
      youtubeApiKeyConfigured: Boolean(serverEnv.youtubeApiKey),
      googleOauthConfigured: serverEnv.googleOauthConfigured,
      metaOauthConfigured: serverEnv.metaOauthConfigured,
      tiktokOauthConfigured: serverEnv.tiktokOauthConfigured,
    })
  }

  parseUrl(url: string): ProviderResult<{ kind: 'account' | 'content'; idOrHandle: string }> {
    try {
      const parsed = parseCreatorIntelUrl(url, this.platform)
      return { ok: true, data: { kind: parsed.kind, idOrHandle: parsed.idOrHandle } }
    } catch (error) {
      return {
        ok: false,
        errorCode: 'INVALID_URL',
        unavailableReason: error instanceof Error ? error.message : 'URL is invalid',
      }
    }
  }

  async discoverAccounts(
    query: string,
    page: PageRequest,
    ctx: ProviderContext,
  ): Promise<ProviderResult<PageResult<DiscoveredAccount>>> {
    void query
    void page
    void ctx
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

  async importFromUrl(url: string): Promise<ProviderResult<DiscoveredAccount>> {
    try {
      const parsed = parseCreatorIntelUrl(url, this.platform)
      return {
        ok: true,
        data: {
          platform: parsed.platform,
          platformUserId: parsed.platformUserId,
          handle: parsed.handle,
          profileUrl: parsed.profileUrl,
          raw: parsed,
        },
      }
    } catch (error) {
      return {
        ok: false,
        errorCode: 'INVALID_URL',
        unavailableReason: error instanceof Error ? error.message : 'URL is invalid',
      }
    }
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
