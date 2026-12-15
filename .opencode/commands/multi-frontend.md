---
description: "Run a native OCM frontend-focused workflow for components, layouts, animation, accessibility, and UI polish (research → plan → implement → test → review)."
agent: orchestrator
subagent: false
---

# Multi-Model Frontend Workflow (Native OCM)

Frontend task: $ARGUMENTS

Use native OCM subagents end to end — no `ccg-workflow`/Codex/Antigravity
runtime required.

## Phases

1. **Research:** `explorer` locates components, styles/design tokens, routing,
   state, existing UI patterns, and tests. Verify paths/symbols.
2. **Plan:** `planner` (and `architect` for component boundaries/state design)
   creates a phased plan with files, risks, and acceptance checks. For visual
   assets, include `image-designer` in the plan when needed.
3. **Implement:** `tdd-guide` (new behavior/bug fix) or `implementer` (bounded
   UI change) writes components, styles, and tests; `image-designer` handles
   project-aware image assets with `generate_image` if requested.
4. **Verify:** `test-runner` runs typecheck, lint, unit/integration tests, and
   build. If Playwright MCP is configured (`ocm mcp add playwright`), use
   `e2e-runner` for critical flows; otherwise report E2E as not configured.
5. **Review:** `code-reviewer` reviews the diff; `react-reviewer`/`vue-reviewer`/
   `frontend-a11y` skill or `a11y-architect` agent can be consulted for stack
   and accessibility checks when relevant.
6. **Cross-model second opinion:** `cross-reviewer` reviews the final diff
   against the requirements and design goals (configure another provider model
   for a true cross-provider view).
7. **Deliver:** report changed files, checks with results, screenshots/E2E
   status, review verdicts, remaining risks, and next steps.
