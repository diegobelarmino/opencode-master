---
name: TDD Workflow
description: Test-first development workflow (red, green, refactor) with test-runner detection, edge-case checklist, coverage targets, and an evidence report.
---

# TDD Workflow

Use when adding behavior, fixing a bug, or refactoring code that has (or should
have) automated tests. Adapted from ECC's `tdd-workflow` concept.

## Steps

### 0. Detect the test runner

Read the project configuration first — never invent commands:

| Stack | Where to look | Typical commands |
| --- | --- | --- |
| Node/TS | `package.json` scripts, `vitest.config.*`, `jest.config.*` | `npm test`, `npm run test:coverage` |
| Python | `pyproject.toml`, `pytest.ini`, `tox.ini` | `pytest`, `pytest --cov` |
| Go | `go.mod`, `Makefile` | `go test ./... -cover` |
| Rust | `Cargo.toml` | `cargo test`, `cargo llvm-cov` |

If the repository has no tests yet, choose the runner that matches the stack
and keep the first test minimal; state the choice in the report.

### 1. Write the failing test (RED)

- Describe one behavior or bug reproduction per test.
- Include happy path, edge cases, and error conditions.
- Run the test and confirm it **fails for the right reason**.

### 2. Write minimal implementation (GREEN)

- Only enough production code to make the test pass.
- No premature optimization or unrelated cleanup.
- Run the test and confirm it passes.

### 3. Refactor (IMPROVE)

- Remove duplication, improve names and boundaries.
- Re-run tests after each change; tests must stay green.

### 4. Repeat until the requested behavior is complete.

### 5. Verify coverage

Run the project's coverage command. Target **80%+** for changed code.
Financial, authentication, and security-critical logic should target **100%**.
If the project defines its own threshold, follow the project and note it.

## Edge cases worth testing

1. null / undefined / empty inputs
2. invalid types or formats
3. boundary values (min/max)
4. error paths (network, database, file system)
5. race conditions / ordering where relevant
6. large inputs where performance matters
7. Unicode, emojis, quotes, special characters

## Anti-patterns

- Testing private implementation details instead of behavior.
- Shared state or ordering dependencies between tests.
- Assertions that cannot fail (asserting truthy values only).
- Mocking the code under test instead of external boundaries.
- Editing a test to hide a real bug.

## Evidence report

```markdown
## TDD Evidence
### Behaviors covered
- ...
### Cycle log
| Step | Test / change | Command | Result |
| --- | --- | --- | --- |
### Coverage
<command + result or why unavailable>
### Remaining gaps
- ...
```
