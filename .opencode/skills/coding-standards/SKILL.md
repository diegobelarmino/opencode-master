---
name: Coding Standards
description: Practical quality standards for edits made by OCM agents, covering readability, immutability, error handling, input validation, file organization, and security hygiene.
---

# Coding Standards

Use during implementation, refactoring, and code review. Follow the project's
own conventions first; these rules fill the gaps.

## Core principles

1. **Readability first.** Optimize for the next reader: clear names, small
   focused functions, obvious control flow.
2. **KISS / YAGNI.** Choose the simplest design that satisfies the requirement.
   Do not add abstractions, options, or dependencies speculatively.
3. **DRY without forcing it.** Extract duplication when the shared behavior is
   stable and clear; avoid premature abstraction.
4. **Minimal diffs.** Change only what the task requires. Do not reformat
   unrelated code.
5. **Immutable by default.** Prefer creating new objects/arrays over mutating
   shared state (spread, `map`, `filter`).

## Code quality checklist

- [ ] Functions are focused and small (roughly <50 lines where practical)
- [ ] Files stay cohesive (roughly <800 lines; split by responsibility)
- [ ] Nesting is shallow (≤4 levels; use early returns)
- [ ] Names describe intent; no misleading abbreviations
- [ ] No debug prints, commented-out code, or unused imports
- [ ] No hardcoded secrets, tokens, or environment-specific values
- [ ] Errors are handled explicitly; no silent empty catches
- [ ] User and external input is validated at the boundary
- [ ] New behavior and edge cases have tests

## Error handling

- Fail with clear, contextual messages; do not leak secrets, stack traces, or
  internal paths to end users.
- Never swallow errors silently. If a failure is intentionally ignored, comment
  why.
- Clean up resources (files, connections, listeners) on error paths.

## Input validation

- Validate untrusted input at system boundaries (HTTP requests, CLI args,
  file contents, environment variables).
- Use the project's existing validation library or a small explicit check; do
  not trust client-side validation.
- Reject unexpected shapes/types instead of coercing silently.

## Async and concurrency

- Prefer `async/await` with explicit error handling over floating promises.
- Do not block the main flow on fire-and-forget work without handling failures.
- Avoid shared mutable state across concurrent tasks.

## Security hygiene

- Secrets come from environment variables or a secret manager, never source.
- Use parameterized queries, safe shell APIs (`execFile` with argument arrays),
  and output escaping for user content.
- Apply least privilege to new permissions, endpoints, and tokens.

## Comments and docs

- Comment *why* (constraints, trade-offs, non-obvious invariants), not *what*
  the code does when the code is already clear.
- Public APIs need a short doc comment when their contract is not obvious.
- Update docs/examples when behavior or flags change.
