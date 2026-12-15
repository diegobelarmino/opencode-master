---
description: Analyze saved OCM instincts and suggest clusters to evolve into reusable skills, commands, or rules.
---

# Evolve Instincts

Analyze instincts and suggest evolved structures: $ARGUMENTS

## Steps

1. Run `ocm instincts evolve --json` (and
   `ocm instincts list --json` for details). If `ocm` is not on PATH use
   `npx opencode-master instincts ...` or
   `node <opencode-master>/bin/ocm.mjs instincts ...`.
2. Group related instincts by domain. For each high-confidence cluster propose
   either a project skill/command, a new entry in `AGENTS.md`, or a memory doc;
   explain the evidence (instinct IDs and confidence).
3. If the user confirms, write the proposed artifact (skill file under
   `.opencode/skills/<id>/SKILL.md` or docs) using the implementer/orchestrator
   rules — do not modify production code without confirmation.
4. Do not claim to have generated files unless they were actually written.
