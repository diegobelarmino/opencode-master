---
name: Context Budget
description: Keep OpenCode sessions lean with DeepSeek and other LLMs by delegating in fresh subagent contexts, reading targeted ranges, checkpointing decisions, and compacting safely.
---

# Context Budget

Long sessions degrade model quality and increase cost. Optimize for a lean main
context and persist the rest.

## Rules

1. **Search before reading.** Use grep/glob to locate exact files and lines,
   then read only the relevant ranges (offset/limit) instead of loading whole
   large files.
2. **Delegate to fresh context.** Explorations, reviews, and verification belong
   in subagents — their context is discarded and only the report returns.
3. **Scope briefs tightly.** Give a subagent one clear question or task and
   the minimal context it needs; do not paste whole conversations.
4. **Avoid duplicate reads.** Keep a short mental index of files already read
   and only re-read when the file changed or a new section is needed.
5. **Checkpoint decisions.** Before a long task, record the goal, constraints,
   decisions, and next steps in a short summary (or plan/todo). When context
   grows, keep the checkpoint and drop raw exploration detail.
6. **Count subagents.** Each subagent is a separate context window with its
   own token cost. Use parallelism for independent work where it pays off; do
   not spawn agents for trivial questions.
7. **Keep outputs short.** Ask subagents for structured, concise reports (tables
   and bullets), not transcripts. Quote only the relevant error lines.

## Signs context is getting heavy

- The model repeats itself, forgets earlier decisions, or re-reads the same
  files.
- Tool outputs dominate the conversation.
- Long command logs were pasted without summarizing.

When this happens: summarize state, stop running broad searches, delegate
remaining work with a focused brief, or ask OpenCode to compact and preserve
the checkpoint.

## Compaction-safe summary template

```markdown
## Session checkpoint
- Goal: ...
- Constraints/decisions: ...
- Files changed: ...
- Verified checks: ...
- Remaining work: ...
- Open risks: ...
```
