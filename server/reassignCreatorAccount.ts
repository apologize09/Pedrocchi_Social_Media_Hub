import type { PrismaClient } from '@prisma/client'

import { ApiError } from './http.ts'

export async function isActiveCreator(
  prisma: PrismaClient,
  creatorId: string,
  brandId: string,
): Promise<boolean> {
  const creator = await prisma.creator.findUnique({ where: { id: creatorId } })
  return Boolean(creator && creator.brandId === brandId && !creator.deletedAt)
}

export async function reassignPlatformAccount(
  prisma: PrismaClient,
  input: { accountId: string; brandId: string; creatorId: string },
) {
  const target = await prisma.creator.findUnique({ where: { id: input.creatorId } })
  if (!target || target.brandId !== input.brandId || target.deletedAt) {
    throw new ApiError(404, 'NOT_FOUND', 'Creator not found')
  }

  const account = await prisma.creatorPlatformAccount.findUnique({
    where: { id: input.accountId },
  })
  if (!account || account.brandId !== input.brandId) {
    throw new ApiError(404, 'NOT_FOUND', 'Platform account not found')
  }
  if (account.creatorId === target.id) return account

  if (await isActiveCreator(prisma, account.creatorId, input.brandId)) {
    throw new ApiError(409, 'CONFLICT', 'Platform account is already bound to another creator')
  }

  const previousCreatorId = account.creatorId
  const now = new Date()
  await prisma.$transaction([
    prisma.creatorPlatformAccount.update({
      where: { id: account.id },
      data: { creatorId: target.id, updatedAt: now },
    }),
    prisma.creatorContent.updateMany({
      where: { platformAccountId: account.id, brandId: input.brandId },
      data: { creatorId: target.id, updatedAt: now },
    }),
    prisma.creatorDiscoveryCandidate.updateMany({
      where: {
        brandId: input.brandId,
        matchedCreatorId: previousCreatorId,
        platform: account.platform,
        platformUserId: account.platformUserId,
      },
      data: { matchedCreatorId: target.id, updatedAt: now },
    }),
    prisma.creatorSyncJob.updateMany({
      where: { platformAccountId: account.id, brandId: input.brandId },
      data: { creatorId: target.id, updatedAt: now },
    }),
  ])

  return prisma.creatorPlatformAccount.findUniqueOrThrow({ where: { id: account.id } })
}
