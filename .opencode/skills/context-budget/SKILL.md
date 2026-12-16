---
name: Context Budget
description: Keep OpenCode OCM sessions lean with DeepSeek and other LLMs by delegating in fresh subagent contexts, reading targeted ranges, checkpointing decisions, compacting safely, and disciplining tool output.
---

# OCM Context Budget

Long sessions degrade model quality and increase cost. OCM optimizes for a lean
main context: the orchestrator holds decisions, plans, and verified evidence;
subagents hold raw exploration and discarded detail.

## Triage before spawning

Use the cheapest path that still gives a correct, verified answer:

1. **No tool** — greetings, thanks, yes/no, wording, trivial math, or a summary
   answerable from the conversation; reply immediately.
2. **Direct read-only tools in this session** — explanation, quick lookup,
   single file/symbol, small summary, or simple command output interpretation.
   Use grep/glob + targeted read; do not spawn `explorer` for a lookup you can
   finish in 1–3 calls.
3. **One specialist** — a bounded question across an unfamiliar area, one
   focused implementation, or a single review. One flash specialist is the
   default; for a trivial single-file edit skip `explorer`/`planner`/parallel
   review and run only the narrowest relevant check.
4. **Plan + writers + verification** — multi-file, risky, or cross-cutting work.
5. **Parallel fan-out** — only independent tasks where concurrency or fresh
   context pays for its own tokens (large exploration, broad reviews, security
   workers, frontend checks).

A subagent is a fresh context window, not a free shortcut. Never spawn an agent
just to avoid using one or two of your own read-only tool calls; never use a
deep/pro specialist when a flash specialist owns the task. Keep review fan-out
proportional to risk.

## Core rules

1. **Search before reading.** Use grep/glob to locate exact files and lines,
   then read only relevant ranges (`offset`/`limit`) instead of loading whole
   large files.
2. **Delegate to fresh context when it pays off.** Explorations, reviews,
   verification, and focused implementation belong in subagents when their
   context is discarded and only the structured report returns. Do not delegate
   trivial questions, simple lookups, or one-line edits to save your own tool
   calls.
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
   agents for trivial questions, greetings, single-file lookups, small
   summaries, or trivial edits.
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
- Creating an `explorer`/`planner`/reviewer for a greeting, simple question, or
  single-file lookup.
- Letting a reviewer read the author's chain of thought.
- Reading the same large file in multiple agents without a shared explorer map.
- Keeping giant logs in the main session instead of a summarized table.

## OCM integration

- The `orchestrator` applies this skill to every delegation; the
  `deepseek-playbook` skill adds model-specific prompting rules.
- `multi-agent-orchestration` defines concurrency and fan-out; this skill keeps
  the token cost of that orchestration under control.
