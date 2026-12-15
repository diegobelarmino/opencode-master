---
description: Summarize OCM memory, session checkpoints, rules packs and instincts across current project and global scope.
---

# Projects & Vault Overview

Summarize saved knowledge and configuration: $ARGUMENTS

Run the OCM CLI (use `ocm ...`, or `npx opencode-master ...` /
`node <opencode-master>/bin/ocm.mjs ...` if `ocm` is not on PATH):

```bash
ocm memory list --json
ocm memory list --scope global --json
ocm sessions list --json
ocm sessions list --scope global --json
ocm instincts list --json
ocm rules list --json
```

Present a compact overview: project memory count, global memory count, latest
session checkpoint ID/title, project/global instinct counts, installed rules
packs. Include global directory paths from `ocm doctor` if helpful. Do not
invent entries.
