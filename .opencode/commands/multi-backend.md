---
description: "Run a native OCM backend-focused workflow for APIs, algorithms, data, and business logic (research → plan → implement → test → review → cross-review)."
agent: orchestrator
subagent: false
---

# Multi-Model Backend Workflow (Native OCM)

Backend task: $ARGUMENTS

Use native OCM subagents end to end — no `ccg-workflow`/Codex/Antigravity
runtime required.

## Phases

1. **Research:** `explorer` maps entry points, data flow, schemas, existing
   patterns, and constraints for the backend area. Verify every path/symbol.
2. **Plan:** `planner` produces a phased plan (files, dependencies, risks,
   acceptance checks). For schema/API/boundary decisions, ask `architect` for
   trade-offs and contracts; for persistence work, consult
   `database-reviewer` where relevant.
3. **Implement:** `tdd-guide` (new behavior/bug fix) or `implementer`
   (bounded change) writes code and tests. One writer at a time.
4. **Verify:** `test-runner` runs typecheck, lint, tests, coverage when
   configured, and build. Route failures to `build-error-resolver` or the
   owning writer.
5. **Review:** `code-reviewer` reviews the diff in fresh context;
   `security-reviewer` covers auth, validation, injection, secrets, and API
   boundaries. `database-reviewer` reviews queries/indexes/migrations when SQL
   or schema changed.
6. **Cross-model second opinion:** `cross-reviewer` reviews the final diff
   against the requirements (point its model at another provider if desired).
7. **Deliver:** report changed files, checks with results, review verdicts,
   remaining risks, and recommended next steps.
