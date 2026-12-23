# Architecture — Pedrocchi Social Media Hub

## 1. Architecture goals

- Keep the product simple and deployable as a local workspace.
- Isolate persistence from React components.
- Serve the current repository ports from a local SQLite API, with IndexedDB fallback.
- Keep metric rules deterministic and testable.
- Avoid premature microservices and infrastructure.

## 2. Logical architecture

```text
React Pages / Components
        |
        v
Application Use Cases
        |
        v
Domain Rules + Types
        |
        v
Repository Ports <---- Import/Export/Insight Ports
        |
        +--> HTTP adapters --> Fastify --> Prisma --> SQLite
        |
        +--> Dexie adapters --> IndexedDB
```

Presentation code calls application services. Application services coordinate domain rules and repository interfaces. Infrastructure implements repository interfaces.

## 3. Layer responsibilities

### Presentation
- Pages, layouts, components, hooks, table and chart rendering.
- No direct Dexie or Prisma imports.
- No metric calculations embedded in JSX.
- Form validation messages and interaction feedback.

### Application
- Use cases: create/update/duplicate/delete posts, bulk update, import, query analytics, generate report.
- Coordinates repositories.
- Applies workflow-level validation.
- Maps domain results to view models.

### Domain
- Entities, enums, value objects, Zod schemas, metric formulas, status rules.
- Pure functions where possible.
- No React, Dexie, network, or browser UI dependencies.

### Infrastructure
- Dexie database and IndexedDB repository adapters.
- HTTP repository adapters for the local Fastify API.
- Prisma/SQLite repositories on the server.
- CSV/XLSX parser adapters.
- Export/PDF adapters.
- Local rule insight provider.
- Future platform API and AI model adapters.

## 4. Recommended frontend stack

React, TypeScript strict mode, Vite, Tailwind, shadcn/ui, TanStack Table, Recharts, Zustand, Dexie, Zod, React Hook Form, Papa Parse, SheetJS, date-fns, Vitest, React Testing Library, Playwright.

Keep dependencies limited to actual requirements. Verify package compatibility before adding.

## 5. Suggested directory structure

```text
src/
  app/
  components/
    ui/
    layout/
    data-table/
    charts/
    filters/
    feedback/
  features/
    overview/
    content-planner/
    analytics/
    creators/
    reports/
    settings/
  domain/
    entities/
    enums/
    schemas/
    metrics/
    rules/
  application/
    posts/
    metrics/
    analytics/
    import/
    export/
    insights/
  infrastructure/
    database/
    repositories/
    importers/
    exporters/
    insights/
  stores/
  hooks/
  lib/
  styles/
  test/
```

Feature folders own their page-level composition. Shared components should remain generic; domain-specific behavior belongs in feature/application/domain layers.

## 6. Repository ports

Example:

```ts
export interface PostRepository {
  list(query: PostListQuery): Promise<PaginatedResult<Post>>;
  getById(id: string): Promise<Post | null>;
  create(input: CreatePostInput): Promise<Post>;
  update(id: string, input: UpdatePostInput): Promise<Post>;
  softDelete(ids: string[]): Promise<void>;
  restore(ids: string[]): Promise<void>;
  duplicate(id: string): Promise<Post>;
  bulkUpdate(ids: string[], patch: UpdatePostInput): Promise<void>;
}
```

The Dexie adapter and the HTTP adapter both implement this contract. Do not leak Dexie collection types or Prisma models through the port.

## 7. State management

- Server-like persistent data is accessed through repositories and query hooks.
- Zustand is for transient cross-page UI state: active filters, selected view, table preferences, dialogs.
- Do not duplicate the full database in Zustand.
- Keep form state local to forms.
- Persist preferences separately from business data where practical.

## 8. Local database strategy

- Prefer SQLite through Prisma when the local API is healthy.
- Keep Dexie/IndexedDB for unit tests and API fallback.
- Include Prisma migrations for SQLite schema changes.
- Create a local workspace and Pedrocchi brand record on first launch.
- Use transactions for related writes, backup restore, and migration.
- Soft-delete posts.
- Keep JSON backup with schema version, checksum, and validation.
- Warn users to export backups. IndexedDB remains after SQLite migration.

See [`docs/architecture/DATABASE_ARCHITECTURE.md`](architecture/DATABASE_ARCHITECTURE.md) and [`docs/architecture/DATABASE_MIGRATION.md`](architecture/DATABASE_MIGRATION.md).

## 9. Future backend (V2)

The current local API is Fastify + Prisma + SQLite. The later multi-user backend remains:

Recommended modular monolith:
- Node.js + NestJS or Fastify
- PostgreSQL
- Prisma
- Object storage for assets
- Redis/BullMQ only when background jobs or queues are justified
- OpenAPI/Swagger
- Server-side authentication and authorization

Initial backend modules:
- Auth
- Workspaces
- Brands
- Memberships
- Posts
- Metrics
- Creators
- Campaigns
- Assets
- Imports
- Reports
- Insights
- Integrations

Do not split into microservices in the first backend release.

## 10. Migration from V1 to V2

1. Export local JSON backup.
2. Authenticate and create/select workspace and brand.
3. Upload backup to migration endpoint.
4. Validate schema and ownership.
5. Show preview counts and conflicts.
6. Confirm migration.
7. Import records preserving IDs where safe or maintain an ID mapping.
8. Verify record counts and metric totals.
9. Keep local copy until user confirms successful migration.

Do not silently delete local data after migration.

## 11. Future platform integrations

Integrate only through official, currently supported APIs and permissions. Verify per platform:
- account type requirements;
- OAuth scopes and app review;
- available metrics and historical windows;
- rate limits;
- publishing permissions;
- token expiry and revocation.

YouTube, Instagram, Facebook, and TikTok capabilities are not equivalent. Build provider-specific adapters and normalize only where semantics genuinely match. Store original platform metric keys and source metadata.

## 12. Architecture decision records

Record meaningful decisions in `docs/ADR/` using:
- Context
- Decision
- Alternatives
- Consequences
- Date/status

Do not silently change storage, metric semantics, or backend direction.
