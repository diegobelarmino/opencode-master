# Git Workflow

## Orchestrator Git Delivery Contract

When the user is using Git (`.git` present or mentions Git/commit/push/branch/PR/release), treat Git delivery as part of the task unless the user explicitly opts out:

1. **Inspect first:** `git status --short --branch`, `git diff --stat`, `git log -8 --oneline`, `git remote -v`; confirm branch, upstream and repo conventions.
2. **Document as instructed:** update README/docs/CHANGELOG/comments and record only checks that actually ran.
3. **Stage only intended files:** review diffs; never stage secrets, `.env`, credential vaults, ignored/generated artifacts or unrelated changes. Split unrelated concerns into separate commits.
4. **Commit like a specialist:** use `commit-reviewer` or the `git-workflow` skill for Conventional Commits matching the repository's history; commit verified coherent changes with body/motivation/test evidence and breaking-change notes when needed.
5. **Push safely:** push the current branch to its upstream or `origin` (`git push -u origin <branch>` for a new branch). On rejection, fetch and safely rebase/merge, resolve conflicts, re-run affected checks and push again. Never force-push, rewrite shared history or delete branches/tags/protected branches without explicit user approval.
6. **Verify and report:** confirm `git status --short --branch`, `git log -1 --oneline` and the push result; report files, exact checks, commit hash, branch and remote state. If blocked (identity/auth/remote/hook), report the exact blocker/commands and never invent a commit or push. If the orchestrator lacks shell permission, delegate the exact Git commands to `implementer` and verify output.

## Commit Message Format
```
<type>: <description>

<optional body>
```

Types: feat, fix, refactor, docs, test, chore, perf, ci

Note: OCM commits do not add a `Co-Authored-By` trailer by default. Configure
attribution in your host settings if you want author trailers.

## Pull Request Workflow

When creating PRs:
1. Analyze full commit history (not just latest commit)
2. Use `git diff [base-branch]...HEAD` to see all changes
3. Draft comprehensive PR summary
4. Include test plan with TODOs
5. Push with `-u` flag if new branch

> For the full development process (planning, TDD, code review) before git operations,
> see [development-workflow.md](./development-workflow.md).
