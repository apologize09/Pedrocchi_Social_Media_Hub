import { mkdir } from 'node:fs/promises'

import { buildServer } from './app.ts'
import { serverEnv } from './env.ts'
import { disconnectPrisma, getPrisma } from './prisma.ts'
import { createSyncJobRunner } from './sync/jobRunner.ts'

await mkdir(serverEnv.dataDir, { recursive: true })
await mkdir(serverEnv.backupDir, { recursive: true })

const app = await buildServer()
const stopWorker = process.env.VITEST ? () => undefined : createSyncJobRunner(getPrisma()).start()

const shutdown = async () => {
  stopWorker()
  await app.close()
  await disconnectPrisma()
}

process.on('SIGINT', () => {
  void shutdown().then(() => process.exit(0))
})
process.on('SIGTERM', () => {
  void shutdown().then(() => process.exit(0))
})

await app.listen({ host: serverEnv.host, port: serverEnv.port })
