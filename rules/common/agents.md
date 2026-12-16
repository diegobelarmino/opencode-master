# Agent Orchestration

## Available Agents

OCM bundles 92 specialized agents under `.opencode/agents/`. The primary
coordinator is `orchestrator`; specialists run as subagents with clean context
and return structured reports to the coordinator.

| Agent | Purpose | When to Use |
|-------|---------|-------------|
| orchestrator | Coordination and delegation | Multi-step work across specialists |
| explorer | Codebase mapping and searches | Locate files, symbols, callers and tests |
| planner | Implementation planning | Complex features, refactoring |
| architect | System design | Architectural decisions and trade-offs |
| tdd-guide | Test-driven development | New features, bug fixes |
| code-reviewer | Code review | After writing code |
| security-reviewer | Security analysis | Before commits |
| build-error-resolver | Build and type error fixes | When build fails |
| e2e-runner | End-to-end testing | Critical user flows |
| refactor-cleaner | Dead code cleanup | Code maintenance |
| doc-updater | Documentation | Updating docs |
| frontend-designer | Web, mobile and cross-platform UI | Interface design and QA |
| vps-engineer | Authorized Linux VPS operations | Hardening, TLS, containers, backups |
| pentester | Authorized security assessment | Scope-based validation and remediation |
| reverse-engineer | Authorized reverse engineering | Static-first binary, firmware and protocol analysis |
| malware-analyst | Defensive malware triage | Isolated-lab analysis and reporting |
| security-planner | MultiDive Security planning | Goals, intents and replanning |
| security-validator | Independent validation | Verify findings and retest fixes |
| security-judge | MultiDive Security final gate | Adjudicate evidence and finalize audits |

For the full roster, run `ocm list`.

## Immediate Agent Usage

No user prompt needed:
1. Complex feature requests - Use the **planner** agent
2. Code just written/modified - Use the **code-reviewer** agent
3. Bug fix or new feature - Use the **tdd-guide** agent
4. Architectural decision - Use the **architect** agent

## Parallel Task Execution

ALWAYS use parallel Task execution for independent operations:

```markdown
# GOOD: Parallel execution
Launch 3 agents in parallel:
1. Agent 1: Security analysis of auth module
2. Agent 2: Performance review of cache system
3. Agent 3: Type checking of utilities

# BAD: Sequential when unnecessary
First agent 1, then agent 2, then agent 3
```

## Delegation Completion Contract

Applies to every agent at every depth (parent, child, grandchild):

1. **Your final message IS the deliverable.** Never end your turn with "waiting for background agents" — a spawned task is not a completed task. Ending your turn while children are running orphans their results (completed children cannot notify a parent whose turn has ended).
2. **If you delegate, you own collection.** Wait for results, integrate them, then return. Fire-and-forget delegation is forbidden.
3. **Decompose only when the work cannot fit in one context.** Do not re-delegate a task already sized for a single agent — depth is an outcome, not a plan.

> Rationale: observed failure mode — research agents followed "Parallel Task Execution" above, spawned children, and returned "waiting" as their final answer. All children completed successfully but their results were orphaned. The parallel rule without a completion contract produces zombie tasks.

## Multi-Perspective Analysis

For complex problems, use split role sub-agents:
- Factual reviewer
- Senior engineer
- Security expert
- Consistency reviewer
- Redundancy checker
