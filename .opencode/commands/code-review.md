---
description: Fresh-context review of code changes for quality and regressions
agent: code-reviewer
subagent: true
---

Review the current changes for correctness, security, and maintainability:
$ARGUMENTS

1. Inspect `git status --short`, `git diff`, and `git diff --staged` (fall back
   to recent commits if there is no diff).
2. Read the surrounding code, callers, and tests.
3. Report only real issues with exact `file:line`. HIGH and CRITICAL findings
   require a concrete failure scenario. A clean review with zero findings is
   valid.
4. Finish with a verdict: APPROVE or REQUEST CHANGES.

Do not edit files.
