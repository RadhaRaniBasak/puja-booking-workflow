# ADR-0006: One error JSON shape and a fixed status-code table

**Date**: 2026-12-04 (recorded retroactively; the decision is already in the code)
**Status**: accepted
**Deciders**: Radharani Basak

## Context
Routes returned ad-hoc `{ error: string }` bodies with extra fields beside them, and GET routes silently ignored invalid filters.

## Decision
Every error is `{ error: { code, message, currentStatus? } }`, built only by `lib/api.ts`. Status codes: 400 malformed body, 404 unknown or malformed id, 409 conflict, 422 invalid values, 500 unexpected (cause logged server-side, never returned). Every route validates its body and query parameters.

## Alternatives Considered
### Keep plain string errors
- **Why not**: clients can't branch on a stable `code`, and the 409 payload sat outside the error.
### Add Zod for validation
- **Why not**: the project rule is no new runtime dependencies; the rules are few and are covered by route tests.

## Consequences
### Positive
- `lib/api.test.ts` asserts the shape and status on every route.
### Negative
- Changing the shape is a breaking change for any external client.
