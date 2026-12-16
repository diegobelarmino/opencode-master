---
name: Coding Standards
description: Practical OCM quality standards for edits made by OCM agents, covering readability, immutability, error handling, input validation, file organization, testing, performance, and security hygiene.
---

# OCM Coding Standards

Use during implementation, refactoring, and code review. The project's own
conventions come first; these OCM rules fill the gaps and define the quality
bar every writing specialist is expected to meet.

## Core principles

1. **Readability first.** Optimize for the next reader: clear names, small
   focused functions, obvious control flow, and boring solutions.
2. **KISS / YAGNI.** Choose the simplest design that satisfies the requirement.
   Do not add abstractions, options, configuration, or dependencies
   speculatively.
3. **DRY without forcing it.** Extract duplication only when the shared
   behavior is stable and the abstraction has a clear name; avoid premature or
   vague helpers.
4. **Minimal diffs.** Change only what the task requires. Do not reformat
   unrelated code, rename public symbols, or mix refactoring into a fix.
5. **Immutable by default.** Prefer creating new objects/arrays over mutating
   shared state (spread, `map`, `filter`, `reduce`). Mutate only local,
   freshly-created data when it is clearly safer.
6. **Fail explicitly.** Make errors visible, contextual, and actionable. Never
   hide failures with empty catches or silent fallbacks.

## Structure and naming

- Functions do one thing and stay small (roughly <50 lines where practical).
- Files stay cohesive (roughly <800 lines; split by responsibility when a file
  mixes unrelated concerns).
- Nesting stays shallow (≤4 levels; use early returns and guard clauses).
- Names describe intent and domain meaning; avoid misleading abbreviations and
  generic names like `data`, `manager`, `utils` for specific logic.
- Group code by feature/responsibility, not by accident of file type, unless
  the project already has a clear layered convention.
- Public APIs have clear contracts: inputs, outputs, errors, and side effects.

## Types and contracts

- Use the language's type system to make invalid states hard to represent.
- Avoid `any`, unchecked casts, and non-null assertions unless justified and
  localized; validate unknown data at boundaries instead of trusting it.
- Keep interfaces small and explicit; prefer composition over inheritance.
- Keep external contracts (API responses, events, config) versioned and
  documented when they change.

## Error handling

- Fail with clear, contextual messages that include what failed and enough
  context to debug, without leaking secrets, stack traces, or internal paths to
  end users.
- Never swallow errors silently. If a failure is intentionally ignored, comment
  why and keep the handling narrow.
- Clean up resources (files, connections, listeners, timers) on error paths.
- Distinguish expected domain errors from unexpected failures; do not use
  exceptions for normal control flow.
- Prefer fail-closed behavior for security-relevant checks.

## Input validation

- Validate untrusted input at system boundaries (HTTP requests, CLI args, file
  contents, environment variables, third-party responses).
- Validate type, shape, length, format, range, and allowed values.
- Use the project's existing validation library or a small explicit check; do
  not trust client-side validation.
- Reject unexpected shapes/types instead of coercing silently.
- Canonicalize file paths and verify they stay inside an allowed base
  directory; never build shell strings from user input.

## Async and concurrency

- Prefer `async/await` with explicit error handling over floating promises.
- Do not leave fire-and-forget work without handling failures.
- Avoid shared mutable state across concurrent tasks; use local state, queues,
  or explicit synchronization.
- Set sensible timeouts/cancellation for network and external calls.
- Keep ordering/idempotency explicit for retries and background jobs.

## Security hygiene

- Secrets come from environment variables or a secret manager, never source.
- Use parameterized queries, safe shell APIs (`execFile` with argument arrays),
  and output escaping/sanitization for user content.
- Apply least privilege to new permissions, endpoints, tokens, and file access.
- Do not log sensitive data; redact tokens/PII in audit logs.
- Before adding or updating a dependency, verify its newest stable version,
  changelog/breaking changes, maintenance, license, provenance and vulnerability
  advisories (`ocm_security_deps`, `npm audit`, `osv-scanner`, `pip-audit`,
  `cargo audit`, `govulncheck`). Never use a package with a known vulnerability;
  prefer current patched versions, test after updating, and reject or replace
  unsafe/unmaintained packages.

## Testing expectations

- New behavior and bug fixes come with focused tests (happy path + edge cases
  + error paths).
- Tests assert observable behavior, not private implementation details.
- Mock external boundaries (HTTP, DB, clock, filesystem), not the unit under
  test.
- Tests are deterministic and independent; no ordering dependencies.

## Performance and operations

- Measure before optimizing; fix algorithmic/IO bottlenecks before micro-tuning.
- Avoid unbounded queries/loops, N+1 access patterns, and loading huge data
  sets into memory.
- Add observability (structured logs, metrics, tracing) where the project
  already uses it; do not invent new logging infrastructure without need.
- Keep configuration explicit and documented; no environment-specific values
  hardcoded in source.

## Comments and documentation

- Comment **why** (constraints, trade-offs, non-obvious invariants), not what
  the code already makes obvious.
- Public APIs need a short doc comment when their contract is not obvious.
- Update docs/examples when behavior, flags, config, or paths change.
- Keep comments accurate; delete stale or commented-out code.

## Pre-handoff checklist

- [ ] Functions are focused and small; files remain cohesive
- [ ] Nesting is shallow; names describe intent
- [ ] No debug prints, commented-out code, or unused imports
- [ ] No hardcoded secrets, tokens, or environment-specific values
- [ ] Errors are handled explicitly; no silent empty catches
- [ ] User and external input is validated at the boundary
- [ ] New behavior and edge cases have tests
- [ ] Diff is minimal and stays inside the brief
- [ ] Docs/examples updated if behavior changed

## OCM integration

- Writing agents (`implementer`, `tdd-guide`, `refactor-cleaner`,
  `build-error-resolver`, `doc-updater`) apply this skill while working.
- `code-reviewer` and `cross-reviewer` use the checklist as their quality
  baseline; `security-reviewer` adds the security-specific pass.
- Report which standards were applied or deliberately waived (with reason) in
  the final handoff.
