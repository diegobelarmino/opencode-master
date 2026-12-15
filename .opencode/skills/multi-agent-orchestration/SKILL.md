---
name: Multi-Agent Orchestration
description: How the OCM orchestrator delegates work across OpenCode subagents, including task classification, brief contracts, parallel vs sequential execution, and repair loops.
---

# Multi-Agent Orchestration

OCM maps the ECC "orchestrator + specialists" model onto OpenCode 2 native
subagents. Subagents run in fresh child sessions in the background and report
back to the parent when they go idle.

## Roles

- **Primary:** `orchestrator` — plans, delegates, verifies, reports. Direct
  edits are denied; it must delegate all code changes.
- **Read-only specialists:** `explorer`, `planner`, `architect`,
  `code-reviewer`, `security-reviewer`, `test-runner`, `pentester` (authorized
  security testing; shell commands ask for approval).
- **Writing specialists:** `implementer`, `tdd-guide`, `build-error-resolver`,
  `refactor-cleaner`, `doc-updater`.
- **Desktop operator:** `computer-use` (prefers `dsh-cua` MCP; falls back to
  `ocm_desktop_*` tools; safety rules forbid secrets typing, purchases and
  unapproved external actions).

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
| Authorized security assessment | `pentester` (local audit → allowlisted recon → findings → fix via `implementer` → retest) |
| Desktop / GUI task | `computer-use` (observe → act → verify; user-authorized apps only) |
| Docs after behavior change | `doc-updater` |

## Brief contract

Every subagent brief must be self-contained:

```text
Goal: <one sentence>
Context: <repo state, decisions, constraints>
Scope: <verified paths/directories/symbols>
Constraints: <what not to touch; patterns to follow; dependency policy>
Acceptance checks: <commands that must pass; expected behavior>
Report back: <files changed, checks with results, findings, open risks>
```

## Concurrency rules

- **Parallelize** independent read-only agents (e.g. `explorer` on two areas,
  `code-reviewer` + `security-reviewer` after code changes).
- **Never parallelize writers** that can touch the same files. One owner per
  artifact.
- Subagent permissions are independent of the parent's. Each OCM agent file
  declares its own restrictions; do not assume the parent's restrictions apply.
- A subagent cannot see this session's conversation; pass everything it needs.

## Fan-out / fan-in

```text
orchestrator
  ├─ explorer (area A)      ─┐
  ├─ explorer (area B)       ├─→ plan/decide → implementer
  └─ planner                 ─┘
                  │
                  ├─ test-runner
                  ├─ code-reviewer     → orchestrator synthesizes
                  └─ security-reviewer
```

## Repair loop budget

1. Run checks and review.
2. Route one focused fix brief to the owning writer.
3. Re-run the failed check.
4. If the same failure repeats twice, stop and report the blocker with evidence
   and options. Do not loop indefinitely.

## Anti-patterns

- Delegating to a path or symbol that was not verified to exist.
- Asking a reviewer to fix code (reviewers are read-only by design).
- Multiple writers editing the same area simultaneously.
- Claiming checks passed without a report from `test-runner` or the writer.
- Re-exploring the same code in several subagents when one explorer brief would
  answer it.
