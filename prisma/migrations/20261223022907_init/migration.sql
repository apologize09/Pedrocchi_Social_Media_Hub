-- CreateTable
CREATE TABLE "workspaces" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "weekStartDay" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "brands" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "brands_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "content_groups" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "content_groups_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "content_groups_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "posts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "contentGroupId" TEXT,
    "title" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "campaignId" TEXT,
    "creatorId" TEXT,
    "status" TEXT NOT NULL,
    "scheduledAt" DATETIME,
    "publishedAt" DATETIME,
    "caption" TEXT,
    "hashtags" JSONB NOT NULL,
    "assetIds" JSONB NOT NULL,
    "assetLinks" JSONB NOT NULL,
    "postUrl" TEXT,
    "targetMetricKey" TEXT,
    "targetMetricValue" REAL,
    "targetMetrics" JSONB,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "posts_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "posts_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "posts_contentGroupId_fkey" FOREIGN KEY ("contentGroupId") REFERENCES "content_groups" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "posts_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaigns" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "posts_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "creators" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "metric_snapshots" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "metricKey" TEXT NOT NULL,
    "metricValue" REAL NOT NULL,
    "capturedAt" DATETIME NOT NULL,
    "periodStart" DATETIME,
    "periodEnd" DATETIME,
    "source" TEXT NOT NULL,
    "sourceLabel" TEXT,
    "createdAt" DATETIME NOT NULL,
    CONSTRAINT "metric_snapshots_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "metric_snapshots_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "metric_snapshots_postId_fkey" FOREIGN KEY ("postId") REFERENCES "posts" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "creators" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "avatarUrl" TEXT,
    "roleLabel" TEXT,
    "platformHandles" JSONB,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "creators_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creators_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "campaigns" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "objective" TEXT,
    "startDate" DATETIME,
    "endDate" DATETIME,
    "status" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "campaigns_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "campaigns_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "assets" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "mimeType" TEXT,
    "sizeBytes" REAL,
    "url" TEXT,
    "storageKey" TEXT,
    "source" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL,
    CONSTRAINT "assets_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "assets_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tags" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT,
    CONSTRAINT "tags_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "tags_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "migration_runs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT,
    "sourceChecksum" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "countsJson" JSONB,
    "errorMessage" TEXT,
    "startedAt" DATETIME NOT NULL,
    "finishedAt" DATETIME,
    CONSTRAINT "migration_runs_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "workspaces_updatedAt_idx" ON "workspaces"("updatedAt");

-- CreateIndex
CREATE INDEX "brands_workspaceId_idx" ON "brands"("workspaceId");

-- CreateIndex
CREATE INDEX "brands_updatedAt_idx" ON "brands"("updatedAt");

-- CreateIndex
CREATE INDEX "content_groups_workspaceId_brandId_idx" ON "content_groups"("workspaceId", "brandId");

-- CreateIndex
CREATE INDEX "posts_workspaceId_brandId_deletedAt_idx" ON "posts"("workspaceId", "brandId", "deletedAt");

-- CreateIndex
CREATE INDEX "posts_brandId_platform_status_idx" ON "posts"("brandId", "platform", "status");

-- CreateIndex
CREATE INDEX "posts_contentGroupId_idx" ON "posts"("contentGroupId");

-- CreateIndex
CREATE INDEX "posts_scheduledAt_idx" ON "posts"("scheduledAt");

-- CreateIndex
CREATE INDEX "posts_publishedAt_idx" ON "posts"("publishedAt");

-- CreateIndex
CREATE INDEX "posts_creatorId_idx" ON "posts"("creatorId");

-- CreateIndex
CREATE INDEX "posts_campaignId_idx" ON "posts"("campaignId");

-- CreateIndex
CREATE INDEX "posts_updatedAt_idx" ON "posts"("updatedAt");

-- CreateIndex
CREATE INDEX "metric_snapshots_postId_metricKey_capturedAt_idx" ON "metric_snapshots"("postId", "metricKey", "capturedAt");

-- CreateIndex
CREATE INDEX "metric_snapshots_brandId_capturedAt_idx" ON "metric_snapshots"("brandId", "capturedAt");

-- CreateIndex
CREATE INDEX "metric_snapshots_platform_metricKey_idx" ON "metric_snapshots"("platform", "metricKey");

-- CreateIndex
CREATE INDEX "creators_brandId_deletedAt_idx" ON "creators"("brandId", "deletedAt");

-- CreateIndex
CREATE INDEX "creators_updatedAt_idx" ON "creators"("updatedAt");

-- CreateIndex
CREATE INDEX "campaigns_brandId_status_idx" ON "campaigns"("brandId", "status");

-- CreateIndex
CREATE INDEX "campaigns_updatedAt_idx" ON "campaigns"("updatedAt");

-- CreateIndex
CREATE INDEX "assets_brandId_type_idx" ON "assets"("brandId", "type");

-- CreateIndex
CREATE INDEX "tags_brandId_idx" ON "tags"("brandId");

-- CreateIndex
CREATE UNIQUE INDEX "tags_brandId_name_key" ON "tags"("brandId", "name");

-- CreateIndex
CREATE INDEX "migration_runs_status_startedAt_idx" ON "migration_runs"("status", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "migration_runs_sourceChecksum_key" ON "migration_runs"("sourceChecksum");
