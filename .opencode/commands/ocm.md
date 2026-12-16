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

Simple questions should be answered directly without spawning agents.
