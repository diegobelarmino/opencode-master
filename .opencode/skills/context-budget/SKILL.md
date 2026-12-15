---
name: Context Budget
description: Keep OpenCode OCM sessions lean with DeepSeek and other LLMs by delegating in fresh subagent contexts, reading targeted ranges, checkpointing decisions, compacting safely, and disciplining tool output.
---

# OCM Context Budget

Long sessions degrade model quality and increase cost. OCM optimizes for a lean
main context: the orchestrator holds decisions, plans, and verified evidence;
subagents hold raw exploration and discarded detail.

## Core rules

1. **Search before reading.** Use grep/glob to locate exact files and lines,
   then read only relevant ranges (`offset`/`limit`) instead of loading whole
   large files.
2. **Delegate to fresh context.** Explorations, reviews, verification, and
   focused implementation belong in subagents. Their context is discarded and
   only the structured report returns.
3. **Scope briefs tightly.** Give a subagent one clear question or task and
   the minimal context it needs; do not paste whole conversations or large
   files when paths and requirements are enough.
4. **Avoid duplicate reads.** Track which files/sections were already read;
   re-read only when the file changed or a new section is needed.
5. **Checkpoint decisions.** Before a long task, record goal, constraints,
   decisions, changed files, verified checks, and next steps in a short
   summary/plan/todo. When context grows, keep the checkpoint and drop raw
   exploration detail.
6. **Count subagents.** Each subagent is a separate context window with its own
   token cost. Parallelize independent work when it pays off; do not spawn
   agents for trivial questions.
7. **Keep outputs short.** Ask subagents for structured, concise reports
   (tables, bullets, `path:line` evidence), not transcripts. Quote only the
   relevant error lines.

## Budget discipline by tool

| Tool / action | Budget-friendly pattern | Avoid |
| --- | --- | --- |
| `read` | Targeted ranges with offset/limit | Dumping 2,000-line files |
| `grep` / `glob` | Narrow patterns + paths | Broad searches repeated across agents |
| `bash` / `shell` | Summarize output; cap logs; exact commands | Pasting full test/build logs |
| `subagent` | One clear question + required report shape | "Investigate everything" briefs |
| web fetch/search | Fetch the relevant section/page only | Pasting long articles into context |
| tool output | Extract facts, paths, errors, decisions | Keeping raw JSON/HTML dumps |

## Delegation patterns that save context

- **Explore then plan:** `explorer` returns a compact map; `planner` reads only
  verified paths and returns phases.
- **Implement with evidence:** a writer returns changed files + exact check
  results; the orchestrator does not need the full diff unless reviewing.
- **Fresh review:** `code-reviewer` reads the diff itself and returns a findings
  table; do not paste the implementation reasoning.
- **Parallel read-only fan-out:** several explorers/verifiers on disjoint areas,
  then one synthesis in the orchestrator.
- **Handoff summaries:** when switching specialists, pass the checkpoint + task
  brief, not the full history.

## Signs context is getting heavy

- The model repeats itself, forgets earlier decisions, or re-reads the same
  files.
- Tool outputs dominate the conversation.
- Long command logs or file dumps were pasted without summarizing.
- The agent starts inventing paths or losing track of acceptance checks.

When this happens: summarize state, stop broad searches, delegate remaining
work with a focused brief, or ask OpenCode to compact while preserving the
checkpoint.

## Checkpoint template (compaction-safe)

```markdown
## OCM Session Checkpoint
- Goal: ...
- Repo / branch / scope: ...
- Constraints & decisions: ...
- Files read / changed: ...
- Verified checks (command → result): ...
- Open findings / risks: ...
- Remaining work (owner → step): ...
- Next action: ...
```

## Compaction protocol

1. Write or update the checkpoint **before** compacting or before a long
   multi-agent operation.
2. Drop raw exploration/tool output; keep paths, decisions, and evidence.
3. After compaction, re-read the checkpoint first and verify any file changed
   since it was written.
4. Never rely on memory of a command result that is not in the checkpoint or a
   subagent report.

## Anti-patterns

- Pasting an entire conversation into a subagent brief.
- Spawning a new agent for each tiny lookup.
- Letting a reviewer read the author's chain of thought.
- Reading the same large file in multiple agents without a shared explorer map.
- Keeping giant logs in the main session instead of a summarized table.

## OCM integration

- The `orchestrator` applies this skill to every delegation; the
  `deepseek-playbook` skill adds model-specific prompting rules.
- `multi-agent-orchestration` defines concurrency and fan-out; this skill keeps
  the token cost of that orchestration under control.
