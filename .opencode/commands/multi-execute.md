---
description: "Execute a multi-model implementation plan with native OCM subagents: one writer, independent test/review/cross-review, no external runtime."
agent: orchestrator
subagent: false
---

# Multi-Model Execute (Native OCM)

Task / plan: $ARGUMENTS

Execute an approved plan using OCM's native subagents. Only OCM writing
specialists modify files; reviewers stay read-only. No `ccg-workflow`, Codex
CLI, or Antigravity runtime is required.

## Workflow

1. **Confirm plan:** if no approved plan exists in the conversation, first
   produce one with the `/multi-plan` workflow and wait for the user's
   confirmation. Never start implementation without confirmation.
2. **One writer:** assign implementation to a single writing specialist —
   `tdd-guide` for new behavior/bug fixes, `implementer` for bounded changes,
   `build-error-resolver` for failing builds, `refactor-cleaner` for
   behavior-preserving cleanup. Give a self-contained brief with verified
   files, constraints, acceptance checks, and report format.
3. **Prototype discipline:** if another specialist proposes a sketch/patch,
   treat it as a draft — the implementing specialist adapts it to production
   quality using the project's patterns and tests.
4. **Verify:** delegate to `test-runner` for typecheck/lint/tests/build and to
   `code-reviewer` for a fresh-context review. Add `security-reviewer` for
   security-sensitive changes.
5. **Cross-model audit:** send the final diff and requirements to
   `cross-reviewer` (configure its model to another provider for an independent
   perspective). Ask for a PASS/FAIL verdict with severity-tagged findings.
6. **Repair loop:** route concrete FAIL/HIGH findings to one writer, re-run
   checks/review/cross-review. After two identical failures, stop and report the
   blocker and options instead of looping.
7. **Report:** summarize changed files, exact checks run and results, review
   verdicts, unresolved issues, and next steps.
