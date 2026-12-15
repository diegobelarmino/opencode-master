---
description: Show learned OCM instincts (project + global) with confidence, trigger, action, and domain.
---

# Instinct Status

Show learned instincts: $ARGUMENTS

Run the OCM CLI (`ocm instincts list` or `ocm instincts status`; if `ocm` is not
on PATH use `npx opencode-master instincts list` or
`node <opencode-master>/bin/ocm.mjs instincts list`). Add `--json` for structured
output.

Summarize for the user, grouped by domain and sorted by confidence: ID, scope
(project/global), confidence, trigger, action, uses count. Suggest which
high-confidence instincts could be reinforced (`ocm instincts reinforce <id>`) or
promoted (`ocm instincts promote <id>`). Do not invent instincts that are not in
the output.
