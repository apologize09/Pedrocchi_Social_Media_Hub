-- Phase 1A: composite unique indexes on existing tables. No business columns change.
CREATE UNIQUE INDEX "brands_workspaceId_id_key" ON "brands"("workspaceId", "id");
CREATE UNIQUE INDEX "creators_workspaceId_brandId_id_key" ON "creators"("workspaceId", "brandId", "id");

-- CreateTable
CREATE TABLE "platform_integrations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "clientId" TEXT,
    "enabled" BOOLEAN NOT NULL,
    "capabilityJson" JSONB NOT NULL,
    "quotaJson" JSONB,
    "rateLimitJson" JSONB,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "platform_integrations_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "platform_integrations_workspaceId_platform_key" ON "platform_integrations"("workspaceId", "platform");

-- CreateTable
CREATE TABLE "platform_connections" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "externalSubjectId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "scopesJson" JSONB,
    "accessTokenCipher" TEXT,
    "refreshTokenCipher" TEXT,
    "resourceCredentialsCipher" TEXT,
    "tokenKeyId" TEXT,
    "oauthStateHash" TEXT,
    "oauthStateExpiresAt" DATETIME,
    "pkceVerifierCipher" TEXT,
    "expiresAt" DATETIME,
    "lastRefreshedAt" DATETIME,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "revokedAt" DATETIME,
    CONSTRAINT "platform_connections_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "platform_connections_workspaceId_brandId_fkey" FOREIGN KEY ("workspaceId", "brandId") REFERENCES "brands" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "platform_connections_workspaceId_brandId_id_key" ON "platform_connections"("workspaceId", "brandId", "id");
CREATE UNIQUE INDEX "platform_connections_brandId_provider_externalSubjectId_key" ON "platform_connections"("brandId", "provider", "externalSubjectId");
CREATE INDEX "platform_connections_brandId_provider_status_idx" ON "platform_connections"("brandId", "provider", "status");

-- CreateTable
CREATE TABLE "creator_platform_accounts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "platformUserId" TEXT NOT NULL,
    "handle" TEXT,
    "displayName" TEXT,
    "profileUrl" TEXT,
    "avatarUrl" TEXT,
    "accountType" TEXT,
    "resourceType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "discoverySource" TEXT NOT NULL,
    "connectionId" TEXT,
    "parentPlatformUserId" TEXT,
    "syncCursor" TEXT,
    "lastContentPublishedAt" DATETIME,
    "lastSyncedAt" DATETIME,
    "lastSyncStatus" TEXT,
    "lastSyncJobId" TEXT,
    "rawProfileJson" JSONB,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "unlinkedAt" DATETIME,
    CONSTRAINT "creator_platform_accounts_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_platform_accounts_workspaceId_brandId_fkey" FOREIGN KEY ("workspaceId", "brandId") REFERENCES "brands" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_platform_accounts_workspaceId_brandId_creatorId_fkey" FOREIGN KEY ("workspaceId", "brandId", "creatorId") REFERENCES "creators" ("workspaceId", "brandId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "creator_platform_accounts_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "platform_connections" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "creator_platform_accounts_workspaceId_brandId_connectionId_fkey" FOREIGN KEY ("workspaceId", "brandId", "connectionId") REFERENCES "platform_connections" ("workspaceId", "brandId", "id") ON DELETE NO ACTION ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "creator_platform_accounts_workspaceId_brandId_id_key" ON "creator_platform_accounts"("workspaceId", "brandId", "id");
CREATE UNIQUE INDEX "creator_platform_accounts_workspaceId_brandId_platform_platformUserId_key" ON "creator_platform_accounts"("workspaceId", "brandId", "platform", "platformUserId");
CREATE INDEX "creator_platform_accounts_creatorId_platform_idx" ON "creator_platform_accounts"("creatorId", "platform");
CREATE INDEX "creator_platform_accounts_workspaceId_brandId_status_idx" ON "creator_platform_accounts"("workspaceId", "brandId", "status");
CREATE INDEX "creator_platform_accounts_connectionId_idx" ON "creator_platform_accounts"("connectionId");

-- CreateTable
CREATE TABLE "creator_discovery_candidates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "platformUserId" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "handle" TEXT,
    "displayName" TEXT,
    "profileUrl" TEXT,
    "source" TEXT NOT NULL,
    "query" TEXT,
    "status" TEXT NOT NULL,
    "matchedCreatorId" TEXT,
    "rawCandidateJson" JSONB,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "decidedAt" DATETIME,
    CONSTRAINT "creator_discovery_candidates_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_discovery_candidates_workspaceId_brandId_fkey" FOREIGN KEY ("workspaceId", "brandId") REFERENCES "brands" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_discovery_candidates_matchedCreatorId_fkey" FOREIGN KEY ("matchedCreatorId") REFERENCES "creators" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "creator_discovery_candidates_workspaceId_brandId_matchedCreatorId_fkey" FOREIGN KEY ("workspaceId", "brandId", "matchedCreatorId") REFERENCES "creators" ("workspaceId", "brandId", "id") ON DELETE NO ACTION ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "creator_discovery_candidates_workspaceId_brandId_platform_dedupeKey_key" ON "creator_discovery_candidates"("workspaceId", "brandId", "platform", "dedupeKey");
CREATE UNIQUE INDEX "creator_discovery_candidates_workspace_brand_platform_uid_key"
ON "creator_discovery_candidates"("workspaceId", "brandId", "platform", "platformUserId")
WHERE "platformUserId" IS NOT NULL;
CREATE INDEX "creator_discovery_candidates_brandId_platform_status_idx" ON "creator_discovery_candidates"("brandId", "platform", "status");

-- CreateTable
CREATE TABLE "creator_contents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "platformAccountId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "platformContentId" TEXT NOT NULL,
    "contentType" TEXT,
    "title" TEXT,
    "caption" TEXT,
    "permalink" TEXT,
    "thumbnailUrl" TEXT,
    "publishedAt" DATETIME,
    "durationSeconds" INTEGER,
    "rawContentJson" JSONB,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "creator_contents_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_contents_workspaceId_brandId_fkey" FOREIGN KEY ("workspaceId", "brandId") REFERENCES "brands" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_contents_workspaceId_brandId_creatorId_fkey" FOREIGN KEY ("workspaceId", "brandId", "creatorId") REFERENCES "creators" ("workspaceId", "brandId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "creator_contents_workspaceId_brandId_platformAccountId_fkey" FOREIGN KEY ("workspaceId", "brandId", "platformAccountId") REFERENCES "creator_platform_accounts" ("workspaceId", "brandId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "creator_contents_workspaceId_brandId_id_key" ON "creator_contents"("workspaceId", "brandId", "id");
CREATE UNIQUE INDEX "creator_contents_platformAccountId_platformContentId_key" ON "creator_contents"("platformAccountId", "platformContentId");
CREATE INDEX "creator_contents_brandId_platform_publishedAt_idx" ON "creator_contents"("brandId", "platform", "publishedAt");
CREATE INDEX "creator_contents_creatorId_publishedAt_idx" ON "creator_contents"("creatorId", "publishedAt");

-- CreateTable
CREATE TABLE "creator_content_metric_snapshots" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "capturedAt" DATETIME NOT NULL,
    "captureBucket" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "views" BIGINT,
    "reach" BIGINT,
    "impressions" BIGINT,
    "likes" BIGINT,
    "comments" BIGINT,
    "shares" BIGINT,
    "saves" BIGINT,
    "watchTimeSeconds" REAL,
    "rawMetricsJson" JSONB,
    "createdAt" DATETIME NOT NULL,
    CONSTRAINT "creator_content_metric_snapshots_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_content_metric_snapshots_workspaceId_brandId_fkey" FOREIGN KEY ("workspaceId", "brandId") REFERENCES "brands" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_content_metric_snapshots_workspaceId_brandId_contentId_fkey" FOREIGN KEY ("workspaceId", "brandId", "contentId") REFERENCES "creator_contents" ("workspaceId", "brandId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "creator_content_metric_snapshots_contentId_source_captureBucket_key" ON "creator_content_metric_snapshots"("contentId", "source", "captureBucket");
CREATE INDEX "creator_content_metric_snapshots_contentId_capturedAt_idx" ON "creator_content_metric_snapshots"("contentId", "capturedAt");
CREATE INDEX "creator_content_metric_snapshots_brandId_capturedAt_idx" ON "creator_content_metric_snapshots"("brandId", "capturedAt");

-- CreateTable
CREATE TABLE "creator_account_metric_snapshots" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "platformAccountId" TEXT NOT NULL,
    "capturedAt" DATETIME NOT NULL,
    "captureBucket" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "followerCount" BIGINT,
    "followingCount" BIGINT,
    "contentCount" BIGINT,
    "views" BIGINT,
    "likes" BIGINT,
    "rawMetricsJson" JSONB,
    "createdAt" DATETIME NOT NULL,
    CONSTRAINT "creator_account_metric_snapshots_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_account_metric_snapshots_workspaceId_brandId_fkey" FOREIGN KEY ("workspaceId", "brandId") REFERENCES "brands" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_account_metric_snapshots_workspaceId_brandId_platformAccountId_fkey" FOREIGN KEY ("workspaceId", "brandId", "platformAccountId") REFERENCES "creator_platform_accounts" ("workspaceId", "brandId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "creator_account_metric_snapshots_platformAccountId_source_captureBucket_key" ON "creator_account_metric_snapshots"("platformAccountId", "source", "captureBucket");
CREATE INDEX "creator_account_metric_snapshots_platformAccountId_capturedAt_idx" ON "creator_account_metric_snapshots"("platformAccountId", "capturedAt");

-- CreateTable
CREATE TABLE "creator_sync_jobs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "creatorId" TEXT,
    "platformAccountId" TEXT,
    "platform" TEXT,
    "targetKey" TEXT NOT NULL,
    "jobType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "requestedBy" TEXT,
    "attempt" INTEGER NOT NULL,
    "maxAttempts" INTEGER NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "pageCursor" TEXT,
    "nextRunAt" DATETIME,
    "lockedBy" TEXT,
    "leaseUntil" DATETIME,
    "heartbeatAt" DATETIME,
    "lastAttemptAt" DATETIME,
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "creator_sync_jobs_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_sync_jobs_workspaceId_brandId_fkey" FOREIGN KEY ("workspaceId", "brandId") REFERENCES "brands" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_sync_jobs_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "creators" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "creator_sync_jobs_workspaceId_brandId_creatorId_fkey" FOREIGN KEY ("workspaceId", "brandId", "creatorId") REFERENCES "creators" ("workspaceId", "brandId", "id") ON DELETE NO ACTION ON UPDATE CASCADE,
    CONSTRAINT "creator_sync_jobs_platformAccountId_fkey" FOREIGN KEY ("platformAccountId") REFERENCES "creator_platform_accounts" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "creator_sync_jobs_workspaceId_brandId_platformAccountId_fkey" FOREIGN KEY ("workspaceId", "brandId", "platformAccountId") REFERENCES "creator_platform_accounts" ("workspaceId", "brandId", "id") ON DELETE NO ACTION ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "creator_sync_jobs_workspaceId_brandId_id_key" ON "creator_sync_jobs"("workspaceId", "brandId", "id");
CREATE UNIQUE INDEX "creator_sync_jobs_workspaceId_brandId_idempotencyKey_key" ON "creator_sync_jobs"("workspaceId", "brandId", "idempotencyKey");
CREATE UNIQUE INDEX "creator_sync_jobs_active_account_type_key"
ON "creator_sync_jobs"("platformAccountId", "jobType")
WHERE "platformAccountId" IS NOT NULL
  AND "status" IN ('queued', 'running', 'retry_wait');
CREATE INDEX "creator_sync_jobs_brandId_status_createdAt_idx" ON "creator_sync_jobs"("brandId", "status", "createdAt");
CREATE INDEX "creator_sync_jobs_nextRunAt_status_idx" ON "creator_sync_jobs"("nextRunAt", "status");

-- CreateTable
CREATE TABLE "creator_sync_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "detailsJson" JSONB,
    "createdAt" DATETIME NOT NULL,
    CONSTRAINT "creator_sync_logs_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "creator_sync_jobs" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_sync_logs_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_sync_logs_workspaceId_brandId_fkey" FOREIGN KEY ("workspaceId", "brandId") REFERENCES "brands" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creator_sync_logs_workspaceId_brandId_jobId_fkey" FOREIGN KEY ("workspaceId", "brandId", "jobId") REFERENCES "creator_sync_jobs" ("workspaceId", "brandId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "creator_sync_logs_jobId_createdAt_idx" ON "creator_sync_logs"("jobId", "createdAt");
