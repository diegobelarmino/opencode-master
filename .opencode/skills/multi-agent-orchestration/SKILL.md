---
name: Multi-Agent Orchestration
description: How the OCM orchestrator delegates work across OpenCode subagents, including roles, task classification, brief contracts, parallel vs sequential execution, fan-out/fan-in, repair loops, escalation, and report synthesis.
---

# OCM Multi-Agent Orchestration

OCM maps the "orchestrator + specialists" model onto OpenCode 2 native
subagents. Subagents run in fresh child sessions in the background and report
back to the parent when they go idle. This skill is the operating manual for
the `orchestrator` and for anyone composing OCM workflows.

## Roles

- **Primary:** `orchestrator` — plans, delegates, verifies, reports. Direct
  edits are denied; it must delegate all code changes.
- **Read-only specialists:** `explorer`, `planner`, `architect`,
  `code-reviewer`, `security-reviewer`, `test-runner`, `cross-reviewer`,
  `pentester` (authorized security testing; shell commands ask for approval).
- **Writing specialists:** `implementer`, `tdd-guide`, `build-error-resolver`,
  `refactor-cleaner`, `doc-updater`, `image-designer` (asset generation and
  wiring).
- **Desktop operator:** `computer-use` (prefers `dsh-cua` MCP; falls back to
  `ocm_desktop_*` tools; safety rules forbid secrets typing, purchases, and
  unapproved external actions).
- **Ported ECC specialists:** language reviewers, build resolvers,
  `database-reviewer`, `e2e-runner`, `docs-lookup`, `performance-optimizer`,
  `a11y-architect`, `spec-miner`, `mle-reviewer`, and the full catalog — all
  delegable from the orchestrator when their domain matches the task.

## Task classification

| Request | Path |
| --- | --- |
| Question / explanation | Answer directly with read-only tools |
| Unfamiliar area before work | `explorer` → then decide |
| Feature or multi-file change | `planner` → (`architect` if boundaries change) → `tdd-guide` or `implementer` → `test-runner` → `code-reviewer` |
| Hard bug | `explorer` → `tdd-guide` (reproduce) → fix → `test-runner` → `code-reviewer` |
| Build/type failure | `build-error-resolver` → `test-runner` |
| Dead code cleanup | `refactor-cleaner` → `test-runner` → `code-reviewer` |
| Sensitive code | add `security-reviewer` alongside `code-reviewer` |
| High-risk / cross-provider check | add `cross-reviewer` after implementation |
| Authorized security assessment | `pentester` (local audit → allowlisted recon → findings → fix via `implementer` → retest) |
| Desktop / GUI task | `computer-use` (observe → act → verify; user-authorized apps only) |
| Visual asset / image task | `image-designer` (project analysis → spec → generate → vision QA → optimize → wire → verify) |
| Docs after behavior change | `doc-updater` |
| Domain-specific work | matching ported ECC specialist (e.g. `go-reviewer`, `fastapi-reviewer`, `database-reviewer`) |

## Brief contract

Every subagent brief must be self-contained:

```text
Goal: <one sentence outcome>
Context: <repo state, decisions, constraints>
Scope: <verified paths/directories/symbols>
Constraints: <what not to touch; patterns to follow; dependency policy; security rules>
Acceptance checks: <commands that must pass; expected behavior>
Report back: <files changed, checks with results, findings, open risks>
```

Rules:

- Name the specialist explicitly and state why it owns the step.
- Include the report template when the output must be structured.
- Never reference "the conversation above"; the child cannot see it.
- For review briefs, withhold the author's reasoning to keep the review
  independent.

## Concurrency rules

- **Parallelize** independent read-only agents (e.g. `explorer` on two areas,
  `code-reviewer` + `security-reviewer` after code changes, multiple language
  reviewers on disjoint packages).
- **Never parallelize writers** that can touch the same files. One owner per
  artifact/file set.
- Subagent permissions are independent of the parent's. Each OCM agent file
  declares its own restrictions; do not assume the parent's restrictions apply.
- A subagent cannot see this session's conversation; pass everything it needs.
- If two steps depend on each other, run them sequentially and pass the first
  result into the second brief.

## Fan-out / fan-in patterns

### Feature or refactor

```text
orchestrator
  ├─ explorer (area A)      ─┐
  ├─ explorer (area B)       ├─→ planner → writer
  └─ architect (boundaries) ─┘
                  │
                  ├─ test-runner
                  ├─ code-reviewer     → orchestrator synthesizes
                  └─ security-reviewer
```

### Bug triage

```text
explorer (trace) → tdd-guide (failing repro) → implementer/tdd-guide (fix)
→ test-runner → code-reviewer
```

### Security assessment

```text
pentester (scope → passive audit → allowlisted recon → validate)
→ implementer (fixes) → security-reviewer + test-runner → pentester (retest)
```

### Desktop and visual work

```text
computer-use (observe → act → verify → report)   [isolated, safety-gated]
image-designer (analyze → spec → generate → inspect → wire → verify) → test-runner
```

## Repair loop budget

1. Run checks and review.
2. Route one focused fix brief to the owning writer with the exact failing
   command, error summary, and acceptance criteria.
3. Re-run the failed check and relevant reviewer.
4. If the same failure repeats twice, stop and report the blocker with evidence
   and options. Do not loop indefinitely.

When escalating, include: what was attempted, exact evidence (commands/output
summary), what is blocked, and the options you recommend.

## Report synthesis

The orchestrator returns:

- **What changed** — files with one-line purpose.
- **Checks** — exact commands and results (passed/failed/not run).
- **Findings** — unresolved issues by severity with `path:line`.
- **Next step** — decision or action needed from the user.

Never paste raw subagent transcripts; summarize evidence. Never report a check
that was not actually run or was skipped as passed.

## Anti-patterns

- Delegating to a path or symbol that was not verified to exist.
- Asking a reviewer to fix code (reviewers are read-only by design).
- Multiple writers editing the same area simultaneously.
- Claiming checks passed without a report from `test-runner` or the writer.
- Re-exploring the same code in several subagents when one explorer brief would
  answer it.
- Giving a subagent the whole conversation instead of a scoped brief.
- Retrying the same failing action a third time without new information.
