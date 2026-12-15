---
description: Fix build, type, or lint errors with minimal diffs
agent: build-error-resolver
subagent: true
---

Fix the build/type errors for: $ARGUMENTS

1. Run the failing command and collect all errors.
2. Fix one error at a time with the smallest correct change. Do not use
   `any`, ignore comments, or edit tests to hide failures.
3. Re-run the check after each fix; revert changes that add new errors.
4. Stop and report if a fix requires architecture or design changes.
5. Report before/after error counts and the final command output.
