# ADR-0009: Tests against a real (in-memory) MongoDB, e2e against a production build

**Date**: 2026-12-04 (recorded retroactively; the decision is already in the code)
**Status**: accepted
**Deciders**: Radharani Basak

## Context
The important behaviour (conditional writes, unique indexes, atomic counters) lives in MongoDB, so mocks would not prove it. The project rule allows dev tools but no new runtime dependencies.

## Decision
Service and route tests use Node's built-in `node:test` (run with tsx) against `mongodb-memory-server`. Playwright e2e (`e2e/`) builds the app and runs `next start` against its own in-memory MongoDB (`e2e/server.mjs`), never the database in `.env.local`.

## Alternatives Considered
### Jest/Vitest with mocked Mongoose
- **Why not**: can't prove race and index behaviour.
### e2e against `next dev`
- **Why not**: on-demand compilation made tests time out; the production build is faster and closer to what ships.

## Consequences
### Positive
- Concurrency claims are tested for real; e2e is repeatable (24/24 over three runs).
### Negative
- First run downloads a MongoDB binary and Chromium; e2e takes about 1.5 minutes because of the build.
