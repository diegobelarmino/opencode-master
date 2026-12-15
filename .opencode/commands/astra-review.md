---
description: "Cross-provider independent code review using the native cross-reviewer subagent (replaces the Codex/GPT-Astra CLI dependency), followed by fixes and re-review. Arguments: [--base <branch> | --commit <sha> | --files <paths> | --files-from-commit <sha>] [extra instructions]"
agent: orchestrator
subagent: false
---

# Astra Review (Native Cross-Provider)

Run an independent second-opinion review of written code and fix what it finds.
This version uses OCM's native `cross-reviewer` subagent instead of the external
Codex CLI / GPT-Astra runtime.

## Model / provider setup

`cross-reviewer` is defined in `.opencode/agents/cross-reviewer.md`. Its
`model:` is configurable: set it to another connected provider/model (for
example a Gemini, Claude or OpenAI model available in OpenCode) to get a true
cross-provider review. The command still works with the default model as a
fresh-context second review. The diff is only sent to that configured provider;
mention this to the user if the reviewer uses an external API.

## Workflow

### 1. Resolve scope

Parse `$ARGUMENTS`:

- `--base <branch>` — review everything on the current branch vs `<branch>`
  (e.g. `git diff <branch>...HEAD` plus `git status --short`).
- `--commit <sha>` — review one commit (`git show --stat` and `git show <sha>`).
- `--files <paths>` — review the given files (diff + current content).
- `--files-from-commit <sha>` — repair round: re-review the files changed by the
  previous commit or working tree.
- No flags — review uncommitted changes (`git status --short`, `git diff`,
  `git diff --staged`).
- Remaining free text becomes extra reviewer instructions.

Verify the diff is non-empty and summarize the scope before continuing. Redact
secrets from anything that will be sent to a reviewer.

### 2. Independent review

Delegate to `cross-reviewer` with a self-contained brief containing: the
requirements/goal, the scope/diff (or exact paths plus instructions to inspect
them), and the extra reviewer instructions. Ask for the structured verdict
`PASS | FAIL` with severity-tagged findings and evidence for HIGH/CRITICAL.

### 3. Verify findings

For each finding, inspect the code yourself and confirm it is real (read the
surrounding code, callers, tests). Drop false positives and explain why.

### 4. Fix and re-review (bounded loop)

- If verdict is `PASS` with no HIGH/CRITICAL findings, go to step 5.
- Otherwise route concrete fixes to one writer (`implementer`, `tdd-guide`, or
  `build-error-resolver`) with a focused brief, then run `test-runner` and
  `code-reviewer` from fresh context.
- Re-run `cross-reviewer` on the updated diff. Limit to **3 rounds**; if it still
  fails, stop and report the unresolved findings and options.

### 5. Report

Return: scope reviewed, reviewer model/provider used, findings table
(severity/location/issue/status fixed|open), checks run with results, final
verdict, and any remaining risks. Do not commit or push unless the user asks.
