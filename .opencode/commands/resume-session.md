---
description: Load the most recent session checkpoint and resume work with full context (OCM sessions vault).
---

# Resume Session

Load a saved session checkpoint: $ARGUMENTS

## Steps

1. Run the OCM CLI (`ocm sessions resume latest`, or `ocm sessions resume <id>`
   when an ID/date prefix is given; if `ocm` is not on PATH use
   `npx opencode-master sessions ...` or `node <opencode-master>/bin/ocm.mjs sessions ...`).
   Add `--scope global` if the checkpoint was saved globally.
2. If no checkpoint exists, say so and suggest `/save-session`; do not invent
   prior state.
3. Read the checkpoint, then verify its claims against the repository (git
   status, files, tests) before acting — memories are evidence, not certainty.
4. Present a short resume plan: what was done, current state, open blockers,
   next steps. Ask the user what to continue or proceed with the documented next
   step if unambiguous.
