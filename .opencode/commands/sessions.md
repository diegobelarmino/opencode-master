---
description: Manage local OCM session checkpoints: list, show, resume or remove saved session files.
---

# Sessions

Manage saved session checkpoints: $ARGUMENTS

Run the OCM CLI (`ocm sessions ...`; if `ocm` is not on PATH use
`npx opencode-master sessions ...` or `node <opencode-master>/bin/ocm.mjs sessions ...`).
Use `--scope global` for global checkpoints; default is the current project
(`.ocm/sessions/`).

Supported actions:

```bash
ocm sessions list                 # list checkpoints (newest first)
ocm sessions show <id|latest>     # print a checkpoint
ocm sessions resume [id|latest]   # print with resume header
ocm sessions remove <id>          # remove a checkpoint
ocm sessions save --title "<t>" --content "<summary>"   # save current session
ocm sessions inspect [--db <path>] [--limit 10] [--query <text>] [--json]  # inspect the real OpenCode sessions DB
```

`session:session-end-checkpoint` also writes automatic tool-activity checkpoints
(`auto-*.md`) on session idle/pre-compaction; `ocm sessions inspect` reads the
OpenCode SQLite database read-only (sessions, agents/models, cost/tokens,
message counts).

Summarize the result for the user. Do not invent session IDs or contents.
