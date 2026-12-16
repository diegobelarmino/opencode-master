---
name: "security-scan"
description: "Audit OCM/OpenCode agent configuration surfaces for secrets, risky permissions, prompt injection, unsafe MCP servers and hook issues using the built-in OCM AgentShield audit. Use when inspecting .opencode/, AGENTS.md, opencode.jsonc or MCP definitions."
metadata:
  opencode/autoinvoke: false
---

# Security Scan

Use OCM's built-in AgentShield audit for configuration security. For OpenCode projects, run the CLI or the plugin tool:

```bash
ocm agentshield --json
```

Inside OpenCode you can call `ocm_security_agent_config` directly. It audits `.opencode/agents`, `.opencode/commands`, `.opencode/skills`, `.opencode/plugins`, `AGENTS.md`, `opencode.jsonc` / `.mcp.json` and MCP server definitions.

## What It Checks

- Hardcoded secrets and tokens in configuration or instructions (values redacted; report file and line only)
- Hidden Unicode, homoglyphs and prompt-injection phrases in instructions, agents and commands
- Agents without explicit permissions or read-only agents with edit access
- Legacy frontmatter fields
- MCP servers with unpinned `npx` packages, plain `http://` URLs or literal credentials
- Overly broad `external_directory` permissions
- Plugin code using dynamic evaluation such as `eval` or `new Function`

## Workflow

1. Run `ocm agentshield --json` or call `ocm_security_agent_config`.
2. Review findings grouped by severity (CRITICAL/HIGH/MEDIUM/LOW).
3. Report exact `file:line` evidence and concrete fixes without printing secrets.
4. Route code changes to the orchestrator or implementer; this audit is read-only.
5. End with a verdict: BLOCK when critical/high findings remain unresolved, otherwise APPROVE WITH NOTES.
