---
description: Import OCM instincts from a JSON file into the current project (or global) instinct store.
---

# Instinct Import

Import instincts from: $ARGUMENTS

Run the OCM CLI (`ocm instincts import <file>`; if `ocm` is not on PATH use
`npx opencode-master instincts import <file>` or
`node <opencode-master>/bin/ocm.mjs instincts import <file>`). Add
`--scope global` to import into the global store; default is project scope
(`.ocm/instincts.json`).

The file must be a JSON array or `{ "instincts": [...] }` with entries containing
`title`, `trigger`, `action` (optional `confidence`, `domain`, `evidence`).
Entries with matching IDs are updated; others are added. Report counts and any
entries skipped as invalid. Do not fabricate import results.
