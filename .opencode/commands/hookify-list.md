---
description: "List all configured hookify rules"
---

Find and display all hookify rules in a formatted table.

## Steps

1. Find all Hookify rule files: `.ocm/hookify/*.md`, `.opencode/hookify/*.md` and `.claude/hookify.*.local.md`
2. Read each file's frontmatter:
   - `name`
   - `enabled`
   - `event`
   - `action`
   - `pattern`
3. Display them as a table:

| Rule | Enabled | Event | Pattern | File |
|------|---------|-------|---------|------|

4. Show the rule count and remind the user that `/hookify-configure` can change state later.
   Events supported by OCM: `bash`, `file`, `prompt`, `stop`, `all`.
