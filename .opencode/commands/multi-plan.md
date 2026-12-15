---
description: "Create a multi-model implementation plan with native OCM subagents (planner + architect + cross-reviewer) without external runtimes or modifying production code."
agent: orchestrator
subagent: false
---

# Multi-Model Plan (Native OCM)

Task: $ARGUMENTS

Create a dual-perspective implementation plan using OCM's native subagents. Do
not depend on `ccg-workflow`, Codex CLI, Antigravity, or any external runtime,
and do not modify production code.

## Workflow

1. **Context:** delegate `explorer` (or read directly) to identify the relevant
   files, patterns, and constraints. Verify paths before planning.
2. **Primary plan:** delegate to `planner` with a self-contained brief (goal,
   scope, constraints, acceptance checks, output format).
3. **Architecture review:** if boundaries, data flow, or trade-offs are
   involved, delegate to `architect` in parallel for design options/ADRs.
4. **Cross-model second opinion:** delegate the drafted plan to
   `cross-reviewer` asking for gaps, risks, simpler alternatives, and missing
   tests. `cross-reviewer` uses its own configured model/provider (edit
   `.opencode/agents/cross-reviewer.md` to point it at another connected
   provider, e.g. Gemini/Claude/OpenAI, for a true cross-provider review).
5. **Synthesize:** merge the primary plan, architecture notes, and reviewer
   feedback into one phased plan with:
   - verified affected files;
   - implementation steps with dependencies and risk levels;
   - testing/verification strategy with concrete commands;
   - risks, mitigations, and open questions.
6. **Stop:** present the plan and wait for explicit confirmation before any
   implementation. Do not write production code in this command.
