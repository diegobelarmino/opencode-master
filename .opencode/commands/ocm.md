---
description: Short alias for /orchestrate — orchestrate specialist subagents to deliver a complex task
agent: orchestrator
subagent: false
---

# OCM Orchestrate (`/ocm`)

Alias for `/orchestrate`.

Task: $ARGUMENTS

Follow the OCM orchestrator workflow:

1. Inspect the repository enough to understand the task.
2. Write a short numbered plan with the specialist assigned to each step.
3. Delegate with self-contained briefs through the `subagent` tool. Run
   independent read-only work in parallel; allow only one writing agent at a
   time.
4. After code changes, verify with `test-runner` and review with
   `code-reviewer`. Add `security-reviewer` for sensitive code.
5. Repair failures once with a focused brief. If the same failure repeats,
   stop and report the blocker.
6. Return a concise report: what changed (files), checks run and results,
   unresolved findings, recommended next step.

Simple questions, greetings, quick lookups, small summaries, and trivial
requests must be answered directly without spawning agents. For a trivial
single-file edit, use one flash writer and the narrowest relevant check; never
create planner/explorer/reviewer fan-out just to look busy. Spawn a subagent
only when isolated context, parallel independent work, a writing specialist, or
specialized review clearly pays for its own tokens. Prefer flash specialists;
use deep `pro` roles only when the task needs deeper reasoning or risk review.
