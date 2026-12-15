---
description: Save the current session state as a local checkpoint so work can be resumed later (OCM sessions vault).
---

# Save Session

Save a checkpoint of the current session: $ARGUMENTS

Capture everything needed to resume later — what was built, files changed,
decisions, commands/checks run and results, failures/blockers, and next steps.

## Steps

1. Gather facts from the current conversation and repository (`git status --short`,
   `git diff --stat` if available). Do not invent results.
2. Write a concise Markdown summary with sections: Goal, Decisions, Files
   changed, Checks run/results, Blockers, Next steps, Open questions.
3. Persist it using the OCM CLI (run `ocm sessions save ...`; if `ocm` is not on
   PATH use `npx opencode-master sessions save ...` or
   `node <opencode-master>/bin/ocm.mjs sessions save ...`):

```bash
ocm sessions save --title "<short title>" --content "<summary markdown>"
# for large/special content, write a temp file and use:
ocm sessions save --title "<short title>" --file <path-to-summary.md>
```

Default scope is the current project (`.ocm/sessions/`); add `--scope global` to
store under `~/.config/opencode/ocm/sessions/`.

4. Report the saved session ID/file and the title. Do not commit or push unless
   the user asks.
