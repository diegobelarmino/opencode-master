# Supported hosts (OpenCode, Claude Code, Cursor, Codex, Antigravity)

Portuguese: [`../HOSTS.md`](../HOSTS.md)

OCM is native to **OpenCode 2**, where every feature works: agents, commands,
skills, plugins/hooks, security/desktop/reverse-engineering tools,
provider/models and `generate_image`. The other four hosts have a **native
installer adapter** via `ocm install --host <name>` (alias `--target`) that
converts formats and keeps a managed manifest for idempotent reinstall and safe
uninstall without destroying existing user content.

## Support matrix

| Feature | OpenCode | Claude Code | Cursor | Codex | Antigravity |
| --- | --- | --- | --- | --- | --- |
| Install | `ocm install` | `ocm install --host claude` | `ocm install --host cursor` | `ocm install --host codex` | `ocm install --host antigravity` |
| Global scope | `~/.config/opencode` | `~/.claude` + `~/.claude/CLAUDE.md` + `~/.claude.json` | `~/.cursor` | `~/.codex` + `~/.agents/skills` | `~/.gemini/config` |
| Project scope | `.opencode/` + `opencode.jsonc` | `.claude/` + `CLAUDE.md` + `.mcp.json` | `.cursor/` | `.codex/` + `.agents/skills/` + `AGENTS.md` | `.agents/` |
| Agents | 92 (`agents/*.md` V2) | 92 (`.claude/agents/*.md`, `name`/`description`/`model: inherit`; read-only with restricted `tools:`) | 92 (`.cursor/agents/*.md`, `name`/`description`/`model`/`readonly`) | 92 (`.codex/agents/*.toml`, `name`/`description`/`developer_instructions`) | 92 (`.agents/agents/*.md`, `model: pro/flash`, `subagent`) |
| Skills | 386 (core profile hides via metadata) | visible profile skills only (`.claude/skills/`; `core`=37, `minimal`=4, `full`=386) | visible profile skills only (`core`=37, `minimal`=4, `full`=386) | same as Cursor (`.agents/skills/`) | same as Cursor |
| Commands/slash | 122 in `.opencode/commands` | 122 in `.claude/commands/*.md` (`description`/`argument-hint`, keeps `$ARGUMENTS`) | 122 in `.cursor/commands/*.md` | 122 as manual skills `ocm-cmd-<id>` in `.agents/skills/` | 122 workflows in `.agents/workflows/*.md` |
| Rules/instructions | managed `AGENTS.md` + `opencode.jsonc` | managed `CLAUDE.md` block + `.claude/rules/ocm.md` | `.cursor/rules/ocm.mdc` (`alwaysApply`) | `AGENTS.md` (project) / `~/.codex/AGENTS.md` (global) | `.agents/rules/ocm.md` (`trigger: always_on`) |
| MCPs (`--mcp`) | `mcp.servers` in `opencode.jsonc` | `.mcp.json` (project) / `~/.claude.json` (global), `mcpServers`; `{env:VAR}` → `${VAR}` | `.cursor/mcp.json` (`mcpServers`) | `.codex/config.toml` (`[mcp_servers.*]`) | `.agents/mcp_config.json` (`mcpServers`) |
| OCM plugins/hooks (6 plugins: 23 hooks, `ocm_command`, `ocm_security_call`, `ocm_security_*`/`ocm_desktop_*`/`ocm_re_*` tools, MultiDive engine) | Full | Not ported | Not ported | Not ported | Not ported |
| `ocm` CLI (secrets, memory, rules, mcp, tools, canvas, security...) | Yes | Yes (terminal) | Yes (terminal) | Yes (terminal) | Yes (terminal) |
| Models/provider/`generate_image` | Yes, configured by `ocm install` | choose in Claude Code; agents use `model: inherit` | configure in Cursor | configure in Codex | configure in Antigravity |

## Quick install

```bash
# OpenCode (default, project or global)
npx opencode-master install
npx opencode-master install --scope project --host opencode

# Claude Code
npx opencode-master install --scope project --host claude
npx opencode-master install --scope global --host claude --mcp playwright,context7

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

- `--skills-profile minimal|core|full` (default `core`: only the 37 visible
  skills are installed on non-OpenCode hosts; `full` installs all 386).
- `--mcp id1,id2` converts catalog presets to the host's MCP format. On Claude
  Code `{env:VAR}` becomes `${VAR}` (native host expansion) in
  `.mcp.json`/`~/.claude.json`; Codex uses `env_vars = ["VAR"]`. Start the host
  with the vault when needed: `ocm secrets exec --all -- claude` (or
  `cursor`/`codex`/`antigravity`).
- `--dry-run` shows the plan; `--force` overwrites conflicts.
- `ocm uninstall --host <host> --scope ...` removes/restores only what OCM
  created, preserving user rules/files and MCP entries.

## Verification

```bash
ocm doctor                       # OpenCode
ocm doctor --host claude --scope project
ocm doctor --host cursor --scope project
ocm doctor --host codex --scope global
ocm doctor --host antigravity --scope project
```

The host doctor checks the manifest, intact/modified files and reports
host-specific limitations (OpenCode-only plugins/hooks, etc.). Install,
idempotent reinstall, doctor and uninstall for all five hosts are covered by
`test/hosts.test.mjs`.

## Important limitations

- **OpenCode plugins/hooks and native tools are not ported** to Claude
  Code/Cursor/Codex/Antigravity: `ocm-hooks` (23 guards), `ocm_security_*`,
  `ocm_desktop_*`, `ocm_re_*`, `ocm_command`, `ocm_security_call`, the
  `multidive-security` plugin/engine copied by the installer and integrated
  `generate_image` remain OpenCode-only. On the other hosts use the `ocm` CLI
  (including `ocm security operations|call` with a human principal) and MCP
  presets (`--mcp`) for external tools; the `security-planner`/workers/
  validator/judge, `reverse-engineer`/`malware-analyst`, `frontend-designer`
  and `vps-engineer` agents, `/security-audit`/`/reverse`/`re-*`/`/frontend`/
  `/vps` commands and matching skills are installed as converted files, but
  without OpenCode plugin tools (`ocm_re_*`, `ocm_security_call`). Browser
  QA/SSH checks and approvals in those agents depend on the host's
  tools/permissions (for example shell ask has no equivalent OpenCode gate).
- **MultiDive Security on other hosts:** local storage
  (`multidive-data/security`), `ocm security` CLI and engine are used in the
  terminal with a human principal; agent integration via `ocm_security_call`,
  the plugin's fail-closed human gate and script tools stay in OpenCode. For
  full MultiDive audits with agents, use OpenCode.
- **Claude Code:** agents are `.claude/agents/*.md` with `model: inherit`;
  read-only agents receive restricted `tools:` (`Read`, `Grep`, `Glob`, `LS`
  plus `Bash`/`WebFetch`/`WebSearch` when permitted in source) — a tool
  allowlist, not OpenCode's RBAC. Commands in `.claude/commands` keep
  `$ARGUMENTS` and drop unsupported `agent`/`subagent` fields; rules are in
  `.claude/rules/ocm.md` plus the managed `CLAUDE.md` block (global
  `~/.claude/CLAUDE.md`). Project MCP goes to `.mcp.json`; global scope merges
  into `~/.claude.json` preserving other keys and restoring on uninstall.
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
  removed) to match the Agent Skills standard read by Claude Code, Cursor,
  Codex and Antigravity.
- **Models/LLM:** `ocm install` configures models only in OpenCode
  (`opencode.jsonc`). Claude Code/Cursor/Codex/Antigravity pick models in the
  host; agent model tiers map to `inherit` / `pro` / `flash` where each format
  accepts it.
