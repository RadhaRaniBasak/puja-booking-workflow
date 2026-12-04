# Architecture Decision Records

Lightweight Nygard-style ADRs. Each one is short: context, decision, alternatives, consequences.

| ADR | Title | Status | Date |
|-----|-------|--------|------|
| [0001](0001-advance-not-set-status.md) | "Advance" endpoint instead of "set status" | accepted | 2026-12-04 |
| [0002](0002-optimistic-concurrency-and-unique-index.md) | Optimistic concurrency, a unique message index and an atomic counter | accepted | 2026-12-04 |
| [0003](0003-render-before-write.md) | Render the message before moving the stage | accepted | 2026-12-04 |
| [0004](0004-store-rendered-message.md) | Store the rendered message text, not just a template ID | accepted | 2026-12-04 |
| [0005](0005-failed-sends-keep-the-stage.md) | A failed WhatsApp send does not roll back the stage | accepted | 2026-12-04 |
| [0006](0006-single-api-error-shape.md) | One error JSON shape and a fixed status-code table | accepted | 2026-12-04 |
| [0007](0007-no-false-failure-after-stage-move.md) | Report success when the stage moved but the message record failed | accepted | 2026-12-04 |
| [0008](0008-claim-before-retry.md) | Claim a retry before sending it | accepted | 2026-12-04 |
| [0009](0009-test-strategy.md) | Tests against a real (in-memory) MongoDB, e2e against a production build | accepted | 2026-12-04 |
