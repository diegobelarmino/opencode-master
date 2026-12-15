---
description: Run typecheck, lint, tests, coverage, and build verification
agent: test-runner
subagent: true
---

Run the project's verification checks for: $ARGUMENTS

1. Discover the real scripts from package.json, Makefile, pyproject.toml,
   go.mod, Cargo.toml, or CI config. Never invent commands.
2. Run typecheck/compile, lint, tests, coverage (if configured), and build.
3. Report a table with exact command, result (PASS / FAIL / NOT CONFIGURED),
   and short notes. Include failures with `file:line`.
4. Do not edit source files or run state-changing commands. End with a verdict.
