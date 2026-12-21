# ADR 0003: Modular monolith for the first backend release

- Status: Proposed
- Date: 2026-11-11

## Context
The future product may need login, multiple brands, shared data, integrations, and background jobs. Those needs do not initially require independent microservices.

## Decision
When V2 backend work begins, use a modular NestJS application with PostgreSQL and Prisma. Add Redis/queues only when concrete asynchronous workloads justify them.

## Consequences
- Simpler deployment and debugging than microservices.
- Modules can be separated later if independent scaling or ownership becomes necessary.
- Domain boundaries must remain explicit.
