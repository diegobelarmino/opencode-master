---
description: Update README, docs, examples, and changelog to match the code
agent: doc-updater
subagent: true
---

Update the documentation for: $ARGUMENTS

1. Inspect the code changes and identify public behavior, commands, flags,
   configuration keys, and paths that affect docs.
2. Update the smallest set of docs (README, docs/, examples, AGENTS.md,
   CHANGELOG) so examples actually work and names match the code.
3. Verify commands and paths shown in examples where feasible.
4. Do not change application logic or document features that do not exist.
5. Report what changed and anything still outdated.
