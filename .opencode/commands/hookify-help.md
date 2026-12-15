---
description: "Get help with the hookify system"
---

Display comprehensive hookify documentation.

## Hook System Overview

Hookify creates project-local rule files evaluated by the OCM `ocm-hooks` plugin
to prevent unwanted behaviors. The plugin loads these rules automatically while
hooks are enabled; installing a separate Hookify plugin or Python runtime is not
required.

### Event Types

- `bash`: triggers on Bash tool use and matches command patterns
- `file`: triggers on Write/Edit tool use and matches file paths
- `stop`: triggers when the session goes idle (notes are delivered on the next context; block rules are logged when governance capture is enabled)
- `prompt`: triggers on user message submission and matches input patterns (`user_prompt`)
- `all`: triggers on all events

### Rule File Format

Primary location: `.ocm/hookify/{name}.md` (also `.opencode/hookify/{name}.md` or `.claude/hookify.{name}.local.md`):

```yaml
---
name: descriptive-name
enabled: true
event: bash|file|stop|prompt|all
action: block|warn
pattern: "regex pattern to match"
---
Message to display when rule triggers.
Supports multiple lines.
```

### Commands

- `/hookify [description]` creates new rules and auto-analyzes the conversation when no description is given
- `/hookify-list` lists configured rules
- `/hookify-configure` toggles rules on or off

### Pattern Tips

- use regex syntax
- for `bash`, match against the full command string
- for `file`, match against the file path
- test patterns before deploying
- avoid nested quantifiers such as `(a+)+`; the runtime rejects unsafe regexes
- every regex evaluation also has a 25 ms hard timeout
- malformed or oversized rules fail open with a diagnostic so one bad local rule cannot disable all hooks
- rules are read live from `.ocm/hookify/`, `.opencode/hookify/` and `.claude/hookify.*.local.md`; keep project rules untracked or review them before committing

### Action Behavior

- `warn` adds the rule message as a note to the next model context and allows processing to continue
- `block` denies matching shell/file actions before execution
- `block` on prompt blocks before the prompt is sent; `block` on stop is evaluated when the session goes idle and recorded in `.ocm/governance.jsonl` when `OCM_GOVERNANCE_CAPTURE=1`
- disable any hook ID (including Hookify hooks) with `OCM_DISABLED_HOOKS=prompt:hookify,stop:hookify`
