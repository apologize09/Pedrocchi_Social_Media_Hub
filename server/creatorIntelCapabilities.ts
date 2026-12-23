import type { PrismaClient } from '@prisma/client'

import type { CreatorIntelCapabilitiesPort } from '../src/application/ports.ts'
import type { CreatorIntelCapabilitiesResponse } from '../src/domain/creatorIntel/types.ts'
import { serverEnv } from './env.ts'
import { ApiError } from './http.ts'
import { listCreatorPlatformProviders } from './providers/index.ts'

export function createCreatorIntelCapabilitiesPort(
  prisma: PrismaClient,
): CreatorIntelCapabilitiesPort {
  return {
    async getCapabilities(brandId) {
      const brand = await prisma.brand.findUnique({ where: { id: brandId } })
      if (!brand) {
        throw new ApiError(404, 'NOT_FOUND', 'Brand not found')
      }

      const response: CreatorIntelCapabilitiesResponse = {
        backend: 'sqlite',
        brandId: brand.id,
        workspaceId: brand.workspaceId,
        youtubeApiKeyConfigured: Boolean(serverEnv.youtubeApiKey),
        oauthConfigured: {
          google: serverEnv.googleOauthConfigured,
          meta: serverEnv.metaOauthConfigured,
          tiktok: serverEnv.tiktokOauthConfigured,
        },
        platforms: listCreatorPlatformProviders().map((provider) => provider.capabilities()),
      }
      return response
    },
  }
}
