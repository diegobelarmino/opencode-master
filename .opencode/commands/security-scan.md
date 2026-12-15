---
description: "Audit OpenCode agent/config security surfaces (AgentShield-style): agents, commands, skills, plugins, AGENTS.md, opencode.jsonc and MCP servers. Optional path argument; use the security-scan skill for guidance."
agent: security-reviewer
subagent: true
---

# OCM AgentShield Security Scan

Audit target: $ARGUMENTS (default: current project)

Run the OCM AgentShield-style audit and turn findings into a prioritized remediation plan.

## Steps

1. Call the `ocm_security_agent_config` tool (built into the OCM security plugin) to
   audit the project's `.opencode/agents`, `.opencode/commands`, `.opencode/skills`,
   `.opencode/plugins`, `AGENTS.md`, `opencode.jsonc`/`.mcp.json` and MCP server
   definitions. If the tool is unavailable, run the CLI in shell:
   `ocm agentshield --json` (or `node <path-to-opencode-master>/bin/ocm.mjs agentshield --json`).
2. Also call `ocm_security_audit` for a repository secret scan and dependency audit
   when the user asks for a full security review.
3. Check the reported surfaces:
   - hardcoded secrets in configs/instructions (never print the values — report
     `file:line` and kind only);
   - hidden Unicode / prompt-injection phrases in instructions/agents/commands;
   - agents without explicit permissions or read-only agents that can edit;
   - legacy V1 frontmatter fields;
   - MCP servers with unpinned `npx` packages, plain `http://` URLs, or literal
     credentials in env/headers;
   - overly broad `external_directory` permissions;
   - plugin code using `eval`/`new Function`.
4. Report findings grouped by severity (CRITICAL/HIGH/MEDIUM/LOW) with location
   and concrete fix. Do not edit files; route fixes to the orchestrator/implementer.
   End with a verdict: BLOCK (critical/high unresolved) or APPROVE WITH NOTES.
   Note that this is the OCM native AgentShield-style audit; the external
   `npx ecc-agentshield scan` targets Claude Code configs only.
