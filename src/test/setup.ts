import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'

import { resetLocalRepositories } from '@/app/services'
import { resetDatabaseForTests } from '@/infrastructure/database/db'

beforeEach(async () => {
  resetLocalRepositories()
  await resetDatabaseForTests()
})
