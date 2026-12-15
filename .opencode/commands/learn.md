---
description: Extract reusable patterns/lessons from the current session and save them to the OCM memory vault and instinct store.
---

# Learn

Review this session and persist reusable knowledge: $ARGUMENTS

## What to extract

- Error resolution patterns (symptom → root cause → fix).
- Non-obvious debugging techniques and tool sequences that worked.
- Project decisions/preferences the user confirmed.
- Recurring pitfalls to avoid next time.

Only save validated, concrete lessons. Never store secrets, tokens, customer
data, or unverified guesses. Keep each entry atomic and concise.

## Persist

Use the OCM CLI (`ocm ...`; if not on PATH use `npx opencode-master ...` or
`node <opencode-master>/bin/ocm.mjs ...`):

```bash
# durable context/lesson
ocm memory save --title "<short title>" --kind lesson \
  --tags "<tag1,tag2>" --content "<what happened, root cause, reusable rule>"

# candidate reusable behavior (instinct)
ocm instincts add "<short title>" \
  --trigger "when <situation>" --action "<what to do>" \
  --domain "<code-style|testing|security|debugging|workflow|...>" \
  --confidence 0.5 --evidence "<why you believe this>"
```

Default scope is the current project (`.ocm/`); use `--scope global` for
cross-project lessons. The `ocm-hooks` plugin also records compact, secret-redacted
tool observations in `.ocm/observations.jsonl`; review them with
`ocm instincts suggest [--apply]` and use those candidates to avoid duplicating
manual instincts.

If the session has nothing reusable, say so instead of manufacturing entries.
Show the user the IDs/titles saved and how to promote an instinct later
(`ocm instincts promote <id>`).
