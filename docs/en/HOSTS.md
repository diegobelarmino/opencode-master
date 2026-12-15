# Supported hosts (OpenCode, Cursor, Codex, Antigravity)

OCM is native to **OpenCode 2**, where every feature works: agents, commands,
skills, plugins/hooks, security/desktop tools, provider/models and integrated
`generate_image`. For the other three hosts, an **installer adapter** is
available via `ocm install --host <name>` (alias `--target`), converting
formats and keeping a managed manifest for idempotent reinstall and safe
uninstall.

## Support matrix

| Feature | OpenCode | Cursor | Codex | Antigravity |
| --- | --- | --- | --- | --- |
| Install | `ocm install` | `ocm install --host cursor` | `ocm install --host codex` | `ocm install --host antigravity` |
| Global scope | `~/.config/opencode` | `~/.cursor` | `~/.codex` + `~/.agents/skills` | `~/.gemini/config` |
| Project scope | `.opencode/` + `opencode.jsonc` | `.cursor/` | `.codex/` + `.agents/skills/` + `AGENTS.md` | `.agents/` |
| Agents | 82 (`agents/*.md` V2) | 82 (`.cursor/agents/*.md`, `name`/`description`/`model`/`readonly`) | 82 (`.codex/agents/*.toml`, `name`/`description`/`developer_instructions`) | 82 (`.agents/agents/*.md`, `model: pro/flash`, `subagent`) |
| Skills | 336 (core profile hides ECC via metadata) | only visible profile skills (`core`=13, `minimal`=4, `full`=336) | same as Cursor | same as Cursor |
| Commands/slash | 109 in `.opencode/commands` | 109 in `.cursor/commands/*.md` | 109 as manual skills `ocm-cmd-<id>` in `.agents/skills/` | 109 workflows in `.agents/workflows/*.md` |
| Rules/instructions | managed `AGENTS.md` + `opencode.jsonc` | `.cursor/rules/ocm.mdc` (`alwaysApply`) | `AGENTS.md` (project) / `~/.codex/AGENTS.md` (global) | `.agents/rules/ocm.md` (`trigger: always_on`) |
| MCPs (`--mcp`) | `mcp.servers` in `opencode.jsonc` | `.cursor/mcp.json` (`mcpServers`) | `.codex/config.toml` (`[mcp_servers.*]`) | `.agents/mcp_config.json` (`mcpServers`) |
| OCM plugins/hooks (23 hooks, `ocm_security_*`/`ocm_desktop_*` tools) | ✅ full | ❌ not ported | ❌ not ported | ❌ not ported |
| `ocm` CLI (secrets, memory, rules, mcp, tools, canvas...) | ✅ | ✅ (terminal) | ✅ (terminal) | ✅ (terminal) |
| Models/provider/`generate_image` | ✅ configured by `ocm install` | configure in Cursor | configure in Codex | configure in Antigravity |

## Quick install

```bash
# OpenCode (default, project or global)
npx opencode-master install
npx opencode-master install --scope project --host opencode

# Cursor
npx opencode-master install --scope project --host cursor
npx opencode-master install --scope global --host cursor --mcp playwright,context7

# Codex
npx opencode-master install --scope project --host codex
npx opencode-master install --scope global --host codex --mcp n8n-mcp

# Antigravity
npx opencode-master install --scope project --host antigravity
npx opencode-master install --scope global --host antigravity --mcp n8n-mcp,ffmpeg-media
```

Common options:

- `--skills-profile minimal|core|full` (default `core`: only visible OCM skills
  are installed on non-OpenCode hosts; `full` installs all 336).
- `--mcp id1,id2` — converts catalog presets to the host's MCP format.
  `{env:VAR}` references are never written in plaintext; the server inherits
  the variable from the process (Codex uses `env_vars = ["VAR"]`). Start the
  host with the vault: `ocm secrets exec --all -- cursor` (or `codex` /
  `antigravity`).
- `--dry-run` shows the plan; `--force` overwrites conflicts.
- `ocm uninstall --host <host> --scope ...` removes/restores only what OCM
  created, preserving user rules/files and MCP entries.

## Verification

```bash
ocm doctor                       # OpenCode
ocm doctor --host cursor --scope project
ocm doctor --host codex --scope global
ocm doctor --host antigravity --scope project
```

The host doctor checks the manifest, intact/modified files and reports
host-specific limitations (OpenCode-only plugins/hooks, etc.).

## Important limitations

- **OpenCode plugins/hooks and native tools are not ported** to
  Cursor/Codex/Antigravity: `ocm-hooks` (23 guards), `ocm_security_*`,
  `ocm_desktop_*` and integrated `generate_image` remain OpenCode-only. On the
  other hosts use the `ocm` CLI for security/secrets and MCP presets (`--mcp`)
  for external tools.
- **Codex:** agents are TOML under `.codex/agents`; read-only is instruction
  only (Codex has no per-agent readonly flag). Commands become skills
  `ocm-cmd-<id>` under `.agents/skills`. Project MCP config in
  `.codex/config.toml` requires a trusted project.
- **Cursor:** agents use `readonly: true` for read-only roles; commands live in
  `.cursor/commands`; rules in `.cursor/rules/ocm.mdc`.
- **Antigravity:** commands become workflows in `.agents/workflows` (still
  supported format, 12k character limit; long commands are truncated with a
  note — use the full command in OpenCode if needed). Agents use `model: pro`
  for deep roles and `flash` for the rest.
- **Skills on non-OpenCode hosts:** frontmatter is normalized (`name` equals
  the folder ID, `description` preserved, `opencode/autoinvoke` metadata
  removed) to match the Agent Skills standard read by Cursor, Codex and
  Antigravity.
- **Models/LLM:** `ocm install` configures models only in OpenCode
  (`opencode.jsonc`). Cursor/Codex/Antigravity pick models in the host; agent
  model tiers map to `inherit` / `pro` / `flash` where each format accepts it.
