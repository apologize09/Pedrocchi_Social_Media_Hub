# SQLite Deployment

This cut is a local single-machine deployment: Vite frontend plus Fastify API plus one SQLite file.

## Requirements

- Node.js 22+
- npm
- No separate database server

## First run

```bash
cp .env.example .env
npm install
npx prisma generate
npm run db:migrate
npm run dev
```

`npm run dev` starts the API on `127.0.0.1:8787` and Vite on `5173`. Open `http://127.0.0.1:5173/`.

The API creates `data/` and `backups/` if needed, applies Prisma migrations, and stores records in `data/pedrocchi.db`.

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `file:../data/pedrocchi.db` | SQLite path relative to `prisma/` |
| `API_HOST` | `127.0.0.1` | Bind address |
| `API_PORT` | `8787` | API port |
| `VITE_DATA_BACKEND` | unset | Set `dexie` to force IndexedDB in the browser |

Do not commit `.env`, `data/*.db`, or `backups/`.

## Production-style local preview

```bash
npm run db:migrate
npm run build
tsx server/index.ts
npm run preview
```

Preview proxies `/api` to the API. Keep the API process running while the preview is open.

## Backup

1. Use Settings → Export JSON backup for a portable copy.
2. Copy `data/pedrocchi.db` only while the API is stopped, or after a SQLite backup command.
3. Migration already copies the SQLite file into `backups/` before import.

Restore JSON from Settings. Restoring replaces the current SQLite workspace after confirmation and downloads a pre-restore JSON file first.

## Fallback

If the API is down, the browser uses Dexie/IndexedDB. After the API returns, reload the app. If IndexedDB still holds the original workspace and SQLite has not completed migration, the client retries the import.

## What not to do

- Do not delete IndexedDB as part of migration.
- Do not point `DATABASE_URL` at a committed file.
- Do not expose this unauthenticated API on a public network. It is a local single-workspace service.
