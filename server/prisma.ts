import { PrismaClient } from '@prisma/client'

let prismaSingleton: PrismaClient | null = null

export function getPrisma(): PrismaClient {
  if (!prismaSingleton) {
    prismaSingleton = new PrismaClient({
      log: process.env.PRISMA_LOG === '1' ? ['error', 'warn'] : ['error'],
    })
  }
  return prismaSingleton
}

export async function disconnectPrisma(): Promise<void> {
  if (!prismaSingleton) return
  await prismaSingleton.$disconnect()
  prismaSingleton = null
}

export async function enableSqliteForeignKeys(prisma = getPrisma()): Promise<void> {
  await prisma.$executeRawUnsafe('PRAGMA foreign_keys = ON;')
}
