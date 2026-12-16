---
name: Multi-Agent Orchestration
description: How the OCM orchestrator delegates work across OpenCode subagents, including roles, task classification, brief contracts, parallel batching, queues, fan-out/fan-in, repair loops, escalation, and report synthesis.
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
  `code-explorer`, `security-planner` (deep audit goals/planning via
  `ocm_security_call`), `security-validator` (validation/retest),
  `security-judge` (final audit report), `pentester` (authorized security
  testing; shell commands ask for approval).
- **Writing specialists:** `implementer`, `tdd-guide`, `build-error-resolver`,
  `refactor-cleaner`, `doc-updater`, `frontend-designer` (UI design and
  implementation with platform skill, shadcn/Tailwind, Playwright visual QA,
  reference-image parity), `vps-engineer` (VPS production setup, hardening,
  deploy; authorized SSH only, read-only preflight, backup/anti-lockout,
  config validators; shell/SSH asks approval), `image-designer` (asset
  generation and wiring).
- **Security team (parallel audit workers):** `security-planner`,
  `security-recon-worker`, `security-code-worker`, `security-web-worker`,
  `security-validator`, `security-judge`. Workers claim intents from the
  MultiDive intent queue (`security.claimIntent`/`completeIntent`/`addIntent`
  via `ocm_security_call`, with `completeIntent` requiring `status:
  "done"|"failed"|"blocked"` and optional `summary`/singular `hint`) so
  parallel agents never duplicate work. Human-only operations
  (`security.createProject`, `security.createAudit`, `security.startAudit`,
  `security.resumeAudit`, `security.approveAction`, `security.updateConfig`)
  are run by a human through the interactive TTY CLI (`ocm security call ...`,
  type `APPROVE <operation>`) or MultiDive UI; agents work an existing running
  audit, never create/start/approve, and identity comes from the principal.
  The TTY/plugin gate is not an OS sandbox: same-OS-user shells can invoke Node
  directly; use a separate OS user/remote UI for stronger isolation.
- **Desktop operator:** `computer-use` (prefers `dsh-cua` MCP; falls back to
  `ocm_desktop_*` tools; safety rules forbid secrets typing, purchases, and
  unapproved external actions).
- **Ported OCM specialists:** language reviewers, build resolvers,
  `database-reviewer`, `e2e-runner`, `docs-lookup`, `performance-optimizer`,
  `a11y-architect`, `spec-miner`, `mle-reviewer`, and the full catalog — all
  delegable from the orchestrator when their domain matches the task.

## Task classification

| Request | Path |
| --- | --- |
| Greeting, thanks, yes/no, wording, trivial math | Reply immediately; no tools, no plan, no subagent |
| Question / explanation / quick lookup / simple summary | Answer directly with read-only tools; no subagent for a single targeted lookup |
| Trivial one-line edit / typo / docs or config tweak | Single flash writer (`implementer`) → narrowest check; no `explorer`/`planner`/parallel review |
| Unfamiliar area before work | `explorer` (parallel across areas) → then decide |
| Feature or multi-file change | `planner` → (`architect` if boundaries change) → `tdd-guide` or `implementer` → `test-runner` → `code-reviewer` |
| Hard bug | `explorer` → `tdd-guide` (reproduce) → fix → `test-runner` → `code-reviewer` |
| Build/type failure | `build-error-resolver` → `test-runner` |
| Dead code cleanup | `refactor-cleaner` → `test-runner` → `code-reviewer` |
| Sensitive code | add `security-reviewer` alongside `code-reviewer` |
| High-risk / cross-provider check | add `cross-reviewer` after implementation |
| Authorized security assessment | `pentester` (local audit → allowlisted recon → findings → fix via `implementer` → retest) |
| Authorized security audit / MultiDive audit | Human pre-creates and starts the audit via interactive TTY CLI/UI first; `/security-audit <auditId>` only works that existing audit. Then `security-planner` (goals/planning via `ocm_security_call`) → parallel workers `security-recon-worker` / `security-code-worker` / `security-web-worker` claiming intents → replan/goal proofs → `security-validator` validation/retest → `security-judge` finalize/report; all human-only ops never self-approved |
| Frontend/UI design & implementation | `frontend-designer` (platform skill web/responsive/iOS/Android/RN/Flutter, shadcn/Tailwind, Playwright visual QA, reference image parity via `ui-reference-replication`) → parallel visual/QA/a11y/motion review → fix |
| VPS production setup / hardening / deploy | `vps-engineer` (authorized SSH only; read-only preflight, backup/anti-lockout, config validators, approval for shell/SSH, Nginx/Traefik/TLS/Docker/PM2/systemd/backups) |
| Desktop / GUI task | `computer-use` (observe → act → verify; user-authorized apps only) |
| Visual asset / image task | `image-designer` (project analysis → spec → generate → vision QA → optimize → wire → verify) |
| Docs after behavior change | `doc-updater` |
| Domain-specific work | matching ported OCM specialist (e.g. `go-reviewer`, `fastapi-reviewer`, `database-reviewer`) |

## Right-size delegation (token discipline)

- **Cheapest path first:** answer greetings, simple questions, quick lookups,
  small summaries, and single-fact checks directly with read-only tools. A
  subagent is not a shortcut for one or two targeted `read`/`grep`/`glob` calls.
- **Delegate when it pays off:** isolated exploration across an unfamiliar area,
  parallel independent work, a writing specialist (the orchestrator cannot edit
  files), or specialized domain review/tools.
- **One flash specialist by default:** use one `implementer` for a trivial
  single-file edit and run the narrowest relevant check; skip `planner`,
  `architect`, and review fan-out unless risk or scope requires them.
- **Deep `pro` roles only when needed:** `planner`, `architect`, `pentester`,
  `frontend-designer`, `vps-engineer`, security planners/validators/judges, and
  `cross-reviewer` are for genuinely deep reasoning or risk review.
- **Review proportional to risk:** one `code-reviewer` for an ordinary change;
  add `security-reviewer`, `cross-reviewer`, language reviewers, or extra test
  runs only for sensitive surfaces, broad blast radius, or an explicit request.
- **Measure:** use `ocm sessions stats` to inspect token/cache usage and trim
  workflows that spawn more agents than the task needs.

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
- Keep each brief atomic so it can run in parallel with sibling briefs without
  reading another subagent's output mid-flight.

## Concurrency rules (per-file-set ownership)

- **Parallelize independent agents broadly:** read-only discovery, independent
  review/verification, parallel security workers, and frontend checks.
- **Writers run in parallel only on disjoint file sets.** Each file set has one
  owner at a time. Never let two writers edit the same file concurrently
  (last-writer conflicts). If two writers may touch overlapping files or
  shared generated artifacts, either serialize them or isolate them in
  separate git worktrees (`ocm worktree` / native worktrees), then merge,
  resolve conflicts, and re-verify.
- Subagent permissions are independent of the parent's. Each OCM agent file
  declares its own restrictions; do not assume the parent's restrictions apply.
- A subagent cannot see this session's conversation; pass everything it needs.
- If two steps depend on each other, put them in different batches, wait for the
  fan-in barrier, and pass the first result into the second brief.

## Parallel batching, queues and fan-out/fan-in

OCM runs several agents per stage in parallel instead of a strict serial chain.
The orchestrator models work as batches/queues with explicit barriers.

### Same-turn batch dispatch and background semantics

- Emit **all independent `subagent` calls in the SAME assistant turn**. They
  start in the background immediately and run concurrently.
- Do **not poll or sleep** waiting for background agents. Continue with
  non-overlapping work (inspection, planning, another independent batch) and
  collect each report as it arrives.
- State the batch plan explicitly: `Batch N` → parallel tasks + owners + inputs
  + file sets → fan-in barrier → dependent `Batch N+1`.
- Keep briefs atomic and self-contained; siblings must not depend on each
  other's in-flight output.

### Queue types

| Queue | Mechanism | Use |
| --- | --- | --- |
| Subagent batch queue | Multiple `subagent` calls in one turn; collect as they report | Independent parallel tasks in a stage |
| OpenCode command queue | `ocm_command` with `{ command, arguments }` for registered `/` slash commands (it queues internally; no `delivery` field) | Stage slash-command flows without waiting for the user |
| MultiDive security intent queue | `ocm_security_call`: `security.addIntent` / `security.claimIntent` / `security.completeIntent` | Parallel security workers pull work without duplicate claims |
| Worktree orchestration | `ocm worktree` / native git worktrees | Conflicting parallel writers isolated, then merged and verified |
| Task dependencies / barriers | Explicit batch numbering + fan-in before dependent batch | Enforce ordering between stages while parallelizing within a stage |

The orchestrator plans queue stages, seeds work (e.g. `security-planner`
defines goals, intents are queued), dispatches as many independent subagents as
safe, and dispatches the next batch only after its barrier completes.

### Concurrency matrix

| Work type | Concurrency | Notes |
| --- | --- | --- |
| Read-only discovery / analysis | Parallel, effectively unbounded within reason | `explorer`, `planner`, `architect`, `code-explorer`, `security-reviewer` |
| Reviews / verification | Parallel | `test-runner` + `code-reviewer` + `security-reviewer` + language reviewers + `cross-reviewer` + `e2e-runner` |
| Writers on disjoint file sets | Parallel | Separate directories/modules/worktrees; no shared files |
| Writers on same file set | Serialized (or worktrees + merge) | One owner per file set at a time |
| Security workers | Parallel | Recon/code/web claim intents via MultiDive queue so no duplicate claims; validator/retest runs after workers and goal proofs, then judge |
| Desktop / SSH / shell-mutating actions | Isolated / gated | `computer-use`, `vps-engineer`, `pentester` follow approval rules |

Bounded concurrency: default to roughly **4–8 concurrent specialized agents**;
exceed that only for genuinely independent read-only work. Avoid spawning
duplicate explorers for the same question; fan out over distinct scopes.

### Pipeline examples

**Security audit (MultiDive):**

```text
Batch 0 (human, not an agent): interactive TTY CLI/UI runs createProject,
         createAudit, startAudit (typing APPROVE <operation>); orchestrator
         only runs on the existing started audit.
Batch 1: security-planner (goals + plan via ocm_security_call; adds intents)
         → barrier
Batch 2: parallel security-recon-worker + security-code-worker +
         security-web-worker claim intents from the queue and complete them
         → barrier
Batch 3: security-planner replan + proveGoal (role/evidence enforced; does
         not auto-complete) → barrier
Batch 4: security-validator (validate findings / retest; after workers and
         proofs) → barrier
Batch 5: security-judge finalizeAudit (judge/human only, finalized immutable)
         → getReport
Human-only approvals: human runs `ocm security call security.approveAction`
in an interactive TTY (type APPROVE security.approveAction) or MultiDive UI
(never self-approved). Create/start/resume/approve/updateConfig are refused to
agents and non-TTY callers.
```

**Frontend:**

```text
Batch 1: reference analysis / project design-system inspection (read-only)
Batch 2: frontend-designer implements (single writer or disjoint file sets)
         → barrier
Batch 3: parallel visual QA (Playwright), a11y review, motion review, code
         review → barrier
Batch 4: serialized fix brief to frontend-designer → re-run affected checks
```

**VPS:**

```text
Batch 1: parallel read-only preflight (vps-engineer probes via authorized SSH;
         approval prompt for SSH/shell; backup + anti-lockout plan)
         → barrier
Batch 2: serialized changes with config validators between steps
         → barrier
Batch 3: parallel verification checks (services, TLS, firewall, reverse proxy)
```

**Feature or refactor with disjoint file sets:**

```text
Batch 1 (read-only): explorer (area A) ─┐
                     explorer (area B) ─┼→ planner → barrier
                     architect         ─┘
Batch 2 (writers):   implementer A (files set A) ─┐  disjoint file sets
                     implementer B (files set B) ─┘  (worktrees if overlap risk)
                     → merge → barrier
Batch 3 (verify):    test-runner + code-reviewer + language reviewers +
                     security-reviewer (parallel)
Batch 4:             serialized fix to owning writer for blocking findings,
                     then re-run affected checks
```

**Bug triage (serial by dependency):**

```text
explorer (trace) → tdd-guide (failing repro) → implementer/tdd-guide (fix)
→ test-runner → code-reviewer
```

**Desktop and visual work:**

```text
computer-use (observe → act → verify → report)   [isolated, safety-gated]
image-designer (analyze → spec → generate → inspect → wire → verify) → test-runner
```

### Failure, merge and verification handling

- **Fan-in verification is mandatory.** Never skip checks to save time. After a
  parallel batch returns (or worktrees merge), run the verification batch and
  inspect conflicts, duplicate work, and cross-brief inconsistencies.
- **Merge conflicts / overlapping edits:** serialize the fix through the owning
  writer, re-run the affected checks and reviewers, and report both results.
- **Partial failures:** keep successful task results; send a focused repair
  brief for the failed task; if the same failure repeats twice, stop and report
  the blocker with evidence.
- **Blocked workers:** narrow the brief, switch specialist, or report/ask the
  user. For security approvals, request the human-only approval; never bypass
  scope guards or self-approve.

### Report synthesis after fan-in

Collect each background report, map results back to the batch plan, and never
report a check that was not actually run or was skipped as passed. Surface
conflicts, failed tasks, and unresolved findings explicitly.

## Repair loop budget

1. Run checks and review.
2. Route one focused fix brief to the owning writer with the exact failing
   command, error summary, and acceptance criteria; serialize fixes to
   overlapping files.
3. Re-run the failed check and relevant reviewer (parallel with other
   independent checks).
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
- Multiple writers editing the same file set simultaneously without isolation.
- Polling or sleeping on background subagents instead of continuing useful work.
- Batching independent tasks serially when they could share one turn.
- Claiming checks passed without a report from `test-runner` or the writer.
- Re-exploring the same code in several subagents when one explorer brief would
  answer it.
- Giving a subagent the whole conversation instead of a scoped brief.
- Retrying the same failing action a third time without new information.
- Self-approving security actions or bypassing scope guards/approval gates.
