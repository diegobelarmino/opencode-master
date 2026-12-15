---
name: Verification Loop
description: OCM systematic post-change verification across typecheck, lint, tests, coverage, build, and secret scan, with evidence reporting, failure routing, and explicit rules for unavailable checks.
---

# OCM Verification Loop

Run this before declaring any code change done. OCM's `test-runner` agent
executes this loop and reports an evidence table; the orchestrator must never
claim a check passed without it. The loop is read-only with respect to source
code.

## Step 1 — Discover real project commands

Inspect `package.json` scripts, `Makefile`, `pyproject.toml`, `go.mod`,
`Cargo.toml`, `pom.xml`/`build.gradle*`, CI workflow files, and README. Prefer
project scripts over ad-hoc commands and record the exact commands. Never
invent scripts. If a check is not configured, report `NOT CONFIGURED` — never
`PASS`.

## Step 2 — Run checks in order

| Phase | What to verify | Typical command | Failure owner |
| --- | --- | --- | --- |
| 1. Typecheck / compile | Compiler or type checker | `npx tsc --noEmit`, `mypy .`, `go build ./...` | `build-error-resolver` |
| 2. Lint | Project linter (check-only) | `npm run lint`, `ruff check .`, `golangci-lint run` | writer |
| 3. Tests | Unit + integration | `npm test`, `pytest`, `go test ./...` | writer / `tdd-guide` |
| 4. Coverage | Coverage report | `npm run test:coverage`, `pytest --cov` | writer / `tdd-guide` |
| 5. Build | Production build when defined | `npm run build`, `cargo build` | `build-error-resolver` |
| 6. Secret check | Scan changed files for hardcoded secrets | see below | writer / security |

Rules for running:

- Run fast deterministic checks first.
- Stop early only when a failure makes later checks meaningless; explicitly
  list which checks were skipped and why.
- Do not run destructive or state-changing commands: deploys, publishes,
  migrations against shared databases, dependency upgrades/installs that
  rewrite lockfiles, `git push/reset/clean`, mass formatting.
- If a hook/guardrail blocks a command, record it as `BLOCKED` and do not try
  to bypass it.
- If a check times out, report the timeout and the last output observed.

## Step 3 — Capture evidence

For every check record:

- exact command,
- exit code / pass-fail status,
- short failure summary with `file:line` when available,
- coverage percentage when reported,
- whether the check was skipped, unavailable, blocked, or timed out.

Summarize large outputs to failing lines/counts; never upgrade a skipped or
unavailable check to PASS.

## Step 4 — Secret scan

Search changed files for suspicious patterns without printing values:

```bash
git diff --name-only HEAD | xargs git grep -n -I -E \
  "(api[_-]?key|secret|token|password).{0,20}[:=].{0,5}['\"][A-Za-z0-9_\-]{16,}" -- 2>/dev/null \
  | cut -d: -f1,2
```

Report only `file:line` and the kind of secret. Never echo the matched value.
Use the project's scanner (`gitleaks`, `ocm_security_secrets`, etc.) when
available. Outside a git work tree, say the scan does not apply instead of
reporting zero findings.

## Step 5 — Verdict and handoff

Verdict options:

- `PASS` — every configured check passed and no secrets were found.
- `FAIL` — at least one configured check failed or a secret was found.
- `PARTIAL` — some checks were unavailable/blocked/skipped; name them.

Map each failure to the likely owner agent so the orchestrator can route a
single focused fix brief. Do not fix failures inside `test-runner`; it reports
and routes.

## Report format

```markdown
## Verification

| Check | Command | Result | Notes |
| --- | --- | --- | --- |
| Typecheck | `...` | PASS / FAIL / NOT CONFIGURED / BLOCKED | ... |
| Lint | `...` | ... | ... |
| Tests | `...` | ... | ... |
| Coverage | `...` | ... | ...% |
| Build | `...` | ... | ... |
| Secrets | ... | ... | ... |

### Failures
- `path:line` — error summary; likely owner: `<agent>`

### Skipped / unavailable
- `check` — reason

### Verdict
PASS | FAIL | PARTIAL — one-sentence justification
```

## Pre-handoff checklist

- [ ] Commands came from the project, not invented
- [ ] Exact commands and results recorded
- [ ] No destructive/state-changing command ran
- [ ] Skipped/unavailable checks are explicit
- [ ] Secrets reported by location/kind only
- [ ] Failures mapped to owner agents
- [ ] Verdict matches the table

## OCM integration

- `test-runner` executes this loop after writer/desktop/image changes.
- `orchestrator` requires the evidence table before finalizing.
- `code-reviewer` / `security-reviewer` run after verification passes; a
  failing verdict sends the work back to the owning writer.
