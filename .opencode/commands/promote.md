---
description: Promote a project-scoped OCM instinct to global scope so it applies across projects.
---

# Promote Instinct

Promote a project instinct to global scope: $ARGUMENTS

1. If no instinct ID is provided, list project instincts with
   `ocm instincts list --json` (or the repo CLI equivalent) and suggest
   high-confidence project ones to promote.
2. Run `ocm instincts promote <id>`. If `ocm` is not on PATH use
   `npx opencode-master instincts promote <id>` or
   `node <opencode-master>/bin/ocm.mjs instincts promote <id>`.
3. Report the promoted ID and global store path. Do not promote secrets or
   project-specific private details.
