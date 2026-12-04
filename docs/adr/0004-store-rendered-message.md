# ADR-0004: Store the rendered message text, not just a template ID

**Date**: 2026-12-04 (recorded retroactively; the decision is already in the code)
**Status**: accepted
**Deciders**: Radharani Basak

## Context
Templates will change over time. Support staff must be able to see exactly what a devotee was sent.

## Decision
Each notification stores the final rendered `body` alongside `stage`, `to`, `status`, `attempts` and the provider message ID. Retries resend that stored body.

## Alternatives Considered
### Store template ID + variables, re-render on read
- **Pros**: smaller documents.
- **Why not**: after a template edit the audit trail would show text the devotee never received.

## Consequences
### Positive
- The chat timeline and the notifications log are a faithful audit trail.
### Negative
- Bodies are duplicated per message (small; bounded by the text length limits).
