import type { Prisma, PrismaClient } from '@prisma/client'

type DbClient = PrismaClient | Prisma.TransactionClient

/** Delete Creator Intelligence rows before creators/brands so RESTRICT FKs do not block restore. */
export async function deleteCreatorIntelRecords(db: DbClient): Promise<void> {
  await db.creatorSyncLog.deleteMany()
  await db.creatorSyncJob.deleteMany()
  await db.creatorContentMetricSnapshot.deleteMany()
  await db.creatorAccountMetricSnapshot.deleteMany()
  await db.creatorContent.deleteMany()
  await db.creatorDiscoveryCandidate.deleteMany()
  await db.creatorPlatformAccount.deleteMany()
  await db.platformConnection.deleteMany()
  await db.platformIntegration.deleteMany()
}
