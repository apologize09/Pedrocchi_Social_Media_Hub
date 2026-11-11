# ADR 0001: Local-first V1

- Status: Accepted
- Date: 2026-11-11

## Context
The first release must be usable without login and should minimize infrastructure and delivery time. However, the product must remain extensible to team and multi-brand operation.

## Decision
Use Dexie/IndexedDB for V1 persistence. Access it only through repository adapters. Include workspace and brand identifiers in business entities. Provide JSON backup/restore.

## Alternatives
- localStorage: too limited for structured and growing datasets.
- Backend-first: adds authentication, hosting, and operational dependencies before validating workflows.
- Direct Dexie usage in components: fast initially but tightly couples UI to storage.

## Consequences
- V1 data is browser/device-local and requires backup guidance.
- Multi-device sync is not available in V1.
- V2 can introduce HTTP repository adapters and a migration flow.
