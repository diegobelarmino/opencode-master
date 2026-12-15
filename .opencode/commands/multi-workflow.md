---
description: "Run a full native OCM multi-model development workflow: research, plan, implement, test, review, cross-review, report — no external runtime."
agent: orchestrator
subagent: false
---

# Multi-Model Workflow (Native OCM)

Task: $ARGUMENTS

Run a complete multi-specialist workflow with native OpenCode subagents. No
`ccg-workflow`, Codex CLI, or Antigravity runtime is required.

## Phases and quality gates

1. **Research** — `explorer` maps the relevant code, conventions, dependencies,
   and constraints. Verify paths/symbols; ask clarifying questions only when a
   decision is genuinely blocking.
2. **Plan** — `planner` writes a phased, file-level plan with acceptance checks;
   `architect` adds design trade-offs when boundaries/contracts change. For
   visual assets plan `image-designer`; for security-sensitive scope plan
   `security-reviewer`.
3. **Gate 1: plan approval** — present the plan and wait for the user's
   confirmation before implementation.
4. **Implement** — one writing specialist at a time: `tdd-guide`,
   `implementer`, `build-error-resolver`, `refactor-cleaner`, `doc-updater`, or
   `image-designer` for image assets. Each brief is self-contained with verified
   files, constraints, acceptance checks, and report format.
5. **Verify** — `test-runner` runs the project's real checks (typecheck, lint,
   tests, coverage when configured, build) and reports PASS/FAIL/NOT CONFIGURED.
   Use `e2e-runner` for critical flows when Playwright MCP is available
   (`ocm mcp add playwright`).
6. **Review** — `code-reviewer` reviews the diff; `security-reviewer` covers
   sensitive code; `cross-reviewer` gives an independent cross-model verdict
   (point its model at another connected provider for true cross-provider
   review). Route FAIL/HIGH findings to a single writer and re-verify; stop after
   two identical failures and report the blocker.
7. **Report** — deliver: what changed (files), exact commands run and results,
   review/security/cross-review verdicts, unresolved issues, and next steps.
   Do not commit or push unless the user explicitly asks.
