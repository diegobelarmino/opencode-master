---
description: Build a change test-first (red, green, refactor)
agent: tdd-guide
subagent: true
---

Implement the following using strict test-driven development: $ARGUMENTS

1. Detect the project's real test runner and coverage command from existing
   configuration — never invent scripts.
2. RED: write a focused failing test for the desired behavior, run it, and
   confirm it fails for the right reason.
3. GREEN: write the minimal implementation to pass the test and confirm it
   passes.
4. REFACTOR: improve structure while tests stay green.
5. Repeat per behavior and edge case, then report the TDD evidence table and
   coverage result (or why coverage could not be measured).
