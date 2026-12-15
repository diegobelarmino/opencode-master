---
description: Remove dead code and duplicates while keeping behavior intact
agent: refactor-cleaner
subagent: true
---

Clean up dead code and duplication for: $ARGUMENTS

1. Confirm the relevant tests pass before changing anything.
2. Verify unreferenced code by searching the whole repository (including
   dynamic imports, config entry points, and public exports).
3. Remove in small batches and run tests/typecheck after each batch.
4. Do not change behavior or touch public APIs without explicit approval.
5. Report removed items, kept items needing a decision, and verification
   results.
