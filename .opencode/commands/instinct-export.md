---
description: Export OCM instincts to a portable JSON file for sharing or backup.
---

# Instinct Export

Export instincts: $ARGUMENTS

Run the OCM CLI:

```bash
ocm instincts export --file <path-or-json-file>
# default scope is project; use --scope global to export global instincts
```

If `ocm` is not on PATH use `npx opencode-master instincts export ...` or
`node <opencode-master>/bin/ocm.mjs instincts export ...`.

Report the destination path and number of instincts exported. Do not include
secrets or private data — review the exported entries if the user asks to share
them.
