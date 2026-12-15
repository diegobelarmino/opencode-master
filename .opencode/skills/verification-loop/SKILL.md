---
name: Verification Loop
description: Systematic post-change verification across typecheck, lint, tests, coverage, build, and secret scan, with evidence reporting and rules for unavailable checks.
---

# Verification Loop

Run this before declaring any code change done. Adapted from ECC's
`verification-loop` concept for OpenCode 2 and DeepSeek models.

## How to run it

Discover real project commands from `package.json`, `Makefile`,
`pyproject.toml`, `go.mod`, `Cargo.toml`, or CI config. Never invent scripts.
If a check is not configured, report `NOT CONFIGURED` — never `PASS`.

| Phase | What to run | Typical command |
| --- | --- | --- |
| 1. Typecheck / compile | Compiler or type checker | `npx tsc --noEmit`, `mypy .`, `go build ./...` |
| 2. Lint | Project linter | `npm run lint`, `ruff check .`, `golangci-lint run` |
| 3. Tests | Unit + integration | `npm test`, `pytest`, `go test ./...` |
| 4. Coverage | Coverage report | `npm run test:coverage`, `pytest --cov` |
| 5. Build | Production build when defined | `npm run build`, `cargo build` |
| 6. Secret check | Scan changed files for hardcoded secrets | see below |

## Secret scan

Search changed files for suspicious patterns without printing values:

```bash
git diff --name-only HEAD | xargs git grep -n -I -E \
  "(api[_-]?key|secret|token|password).{0,20}[:=].{0,5}['\"][A-Za-z0-9_\-]{16,}" -- 2>/dev/null \
  | cut -d: -f1,2
```

Report only `file:line` and the kind of secret. Never echo the matched value.
Outside a git work tree this scan does not apply; say so instead of reporting
zero findings.

## Rules

- Run fast deterministic checks first; stop early only if a failure makes later
  checks meaningless (say which were skipped).
- Capture exact commands, exit codes, and short failure summaries with
  `file:line` when available.
- Do not run destructive or state-changing commands (deploys, migrations on
  shared databases, dependency upgrades, git push/reset/clean).
- Report a verdict: `PASS`, `FAIL`, or `PARTIAL — checks unavailable: ...`.

## Report format

```markdown
| Check | Command | Result | Notes |
| --- | --- | --- | --- |
| Typecheck | `...` | PASS / FAIL / NOT CONFIGURED | ... |
| Lint | `...` | ... | ... |
| Tests | `...` | ... | ... |
| Coverage | `...` | ... | ...% |
| Build | `...` | ... | ... |
| Secrets | ... | ... | ... |

Verdict: PASS | FAIL | PARTIAL — reason
```
