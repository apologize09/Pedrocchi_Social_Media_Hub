# Database ERD

SQLite schema for the first local API cut. Users, memberships, social accounts, and persisted reports are out of scope.

```text
workspaces
  id PK
  name, timezone, weekStartDay
  createdAt, updatedAt
      |
      | 1
      +----- N brands
      |         id PK
      |         workspaceId FK
      |         name
      |
      +----- N content_groups
      |         id PK
      |         workspaceId FK, brandId FK
      |
      +----- N posts                 << one row per platform
      |         id PK
      |         workspaceId FK, brandId FK
      |         contentGroupId FK NULL
      |         campaignId FK NULL, creatorId FK NULL
      |         platform, contentType, status
      |         scheduledAt, publishedAt, deletedAt
      |         hashtags/assetIds/assetLinks/targetMetrics JSON
      |
      +----- N metric_snapshots      << append-only
      |         id PK
      |         workspaceId FK, brandId FK, postId FK
      |         platform, metricKey, metricValue
      |         capturedAt, periodStart, periodEnd
      |
      +----- N creators
      |         id PK
      |         workspaceId FK, brandId FK
      |         deletedAt
      |
      +----- N campaigns
      |         id PK
      |         workspaceId FK, brandId FK
      |
      +----- N assets
      |         id PK
      |         workspaceId FK, brandId FK
      |
      +----- N tags
      |         id PK
      |         workspaceId FK, brandId FK
      |         UNIQUE (brandId, name)
      |
      +----- N migration_runs
                id PK
                sourceChecksum UNIQUE
                status, countsJson, errorMessage
```

## Relationships

- A workspace has many brands. The current product uses one local workspace and one Pedrocchi brand.
- A brand has many posts, creators, campaigns, assets, and tags.
- A content group has many posts that represent the same planning item on different platforms.
- A post has many metric snapshots. Snapshot `platform` must match the post platform.
- A post may reference one campaign and one creator.
- A migration run may reference the imported workspace. The checksum is unique so the same backup is not imported twice.

## Indexes

- `posts (workspaceId, brandId, deletedAt)`
- `posts (brandId, platform, status)`
- `posts (contentGroupId)`, `(scheduledAt)`, `(publishedAt)`, `(creatorId)`, `(campaignId)`, `(updatedAt)`
- `metric_snapshots (postId, metricKey, capturedAt)`, `(brandId, capturedAt)`, `(platform, metricKey)`
- `creators (brandId, deletedAt)`
- `campaigns (brandId, status)`
- `tags UNIQUE (brandId, name)`
- `migration_runs (status, startedAt)`

See `prisma/schema.prisma` and `prisma/migrations/` for the executable schema.
