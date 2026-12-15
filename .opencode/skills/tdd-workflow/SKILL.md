---
name: TDD Workflow
description: OCM test-first development workflow (red, green, refactor) with test-runner detection, behavior definition, edge-case checklist, test-double guidance, coverage targets, and an evidence report.
---

# OCM TDD Workflow

Use when adding behavior, fixing a bug, or refactoring code that has (or should
have) automated tests. OCM runs TDD through the `tdd-guide` agent and this
skill; every cycle leaves an evidence trail so the orchestrator can verify what
actually happened.

## Step 0 — Detect the test runner

Read the project configuration first — never invent commands:

| Stack | Where to look | Typical focused command | Coverage |
| --- | --- | --- | --- |
| Node/TS | `package.json` scripts, `vitest.config.*`, `jest.config.*` | `npm test -- <path>` | `npm run test:coverage` |
| Python | `pyproject.toml`, `pytest.ini`, `tox.ini` | `pytest path::test` | `pytest --cov` |
| Go | `go.mod`, `Makefile` | `go test ./pkg -run TestName` | `go test ./... -cover` |
| Rust | `Cargo.toml` | `cargo test name` | `cargo llvm-cov` |
| Java/Kotlin | `pom.xml`, `build.gradle*` | `mvn -Dtest=...` / `gradle test --tests ...` | JaCoCo |
| Other | test folders, CI config | project's own command | project's own report |

If the repository has no tests yet, choose the runner that matches the stack,
keep the first test minimal, add the minimal config needed, and state the
choice in the report. Do not add a heavy framework without need.

## Step 1 — Define behavior

- Write down expected behaviors, edge cases, and non-goals in 3–6 bullets.
- Translate each into an observable assertion (input → output/side effect).
- If behavior is ambiguous, ask the orchestrator/user before encoding a guess.
- For bugs, first reproduce the failure with the smallest realistic input.

## Step 2 — Write the failing test (RED)

- One behavior or bug reproduction per test; descriptive test names.
- Include happy path, edge cases, and error conditions.
- Run the focused test and confirm it **fails for the right reason**
  (assertion failure, not import/setup/typo error).
- If it passes immediately, it does not cover the requested change — fix or
  replace the test.

## Step 3 — Write minimal implementation (GREEN)

- Only enough production code to make the test pass.
- No premature optimization, no unrelated cleanup, no speculative options.
- Run the focused test and confirm it passes.

## Step 4 — Refactor (IMPROVE)

- Remove duplication, improve names and boundaries, simplify conditionals.
- Re-run tests after each meaningful change; tests must stay green.
- Keep the diff scoped to the task.

## Step 5 — Repeat until behavior is complete

Add the next test for the next behavior/edge case and repeat RED → GREEN →
REFACTOR. Then run the relevant suite (not only the new test) to catch
collateral breakage.

## Step 6 — Verify coverage

Run the project's coverage command. Target **80%+** for changed code.
Financial, authentication, and security-critical logic should target **100%**.
If the project defines its own threshold, follow the project and note it.
Report the command and summary; never invent a percentage.

## Edge cases worth testing

1. null / undefined / empty inputs, missing fields
2. invalid types or formats, malformed payloads
3. boundary values (min/max, zero, off-by-one)
4. error paths (network, database, file system, timeouts, partial failures)
5. race conditions / ordering / idempotency where relevant
6. large inputs where performance matters
7. Unicode, emojis, quotes, special characters, locale-sensitive text
8. auth/authorization and ownership checks for protected operations
9. serialization round-trips and backward compatibility

## Test doubles

- Mock external boundaries: HTTP clients, databases, clocks, filesystem,
  third-party SDKs, email/payment providers.
- Do not mock the code under test; use real logic for the unit under test.
- Prefer fakes/in-memory implementations when a mock would encode too much
  implementation detail.
- Assert on observable behavior and contracts, not private method calls.

## Anti-patterns

- Testing private implementation details instead of behavior.
- Shared mutable state or ordering dependencies between tests.
- Assertions that cannot fail (asserting truthy values only or comparing a value
  to itself).
- Editing or deleting a test to hide a real bug.
- Writing implementation before the failing test exists (except pure
  scaffolding such as an exported signature that throws "not implemented").
- Simulating a green run when the environment cannot execute tests.

## Evidence report

```markdown
## TDD Evidence
### Behaviors covered
- ...
### Cycle log
| Step | Test / change | Command | Result |
| --- | --- | --- | --- |
| RED | `path:line` | `...` | FAIL — assertion ... |
| GREEN | `path:line` | `...` | PASS |
| REFACTOR | `path:line` | `...` | PASS |
### Coverage
<command + result, or why unavailable>
### Remaining gaps
- ...
```
