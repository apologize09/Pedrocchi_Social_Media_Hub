# Architecture Evolution

## V1.0/V1.5 local-first
React UI -> application services/use cases -> Repository interfaces -> Dexie adapters -> IndexedDB.
Feature components must not import Dexie or access browser storage directly.

## Local SQLite cut
React UI -> repository interfaces -> HTTP adapters -> Fastify -> Prisma -> SQLite.
Dexie remains available for tests and API fallback. Migration copies JSON backup data into SQLite and does not delete IndexedDB. Login and multi-tenant tables stay deferred.

## V2.0 SaaS
Browser -> API client -> backend modular monolith -> auth/authorization -> application services -> PostgreSQL, object storage, queue/worker and audit log.
Suggested stack: Node.js + TypeScript (NestJS or Fastify), PostgreSQL, Prisma or Drizzle, OpenAPI, Redis/BullMQ or managed queue, S3-compatible storage. Select hosting/auth vendor after security and deployment review. Avoid microservices until measured need.

## V3.0 provider integration
Scheduler/queue -> Integration Orchestrator -> provider adapter (YouTube/Meta/TikTok) -> official API -> normalizer -> MetricSnapshot/PostPlatformState; SyncJob/SyncRun tracks execution and reconciliation.

## Key patterns
Repository abstraction; provider adapter; anti-corruption layer; capability registry; idempotent upserts; background jobs/outbox; provenance and provider-specific raw status.

## Migration
V1.5 JSON export -> V2 validation and preview -> map local workspace to server workspace -> resolve brand conflicts -> batch import -> verify counts/checksum -> mark complete. Keep original local data and backup. Do not delete local data automatically.

## V2 migration rule
Swap infrastructure adapters, not feature pages. Maintain API contract tests so local and remote implementations share behavior.
