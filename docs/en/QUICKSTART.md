# OCM Quickstart

## 1. Install

Requires Node.js **18.17+** and OpenCode 2.x for the full experience.

```bash
# Install globally for OpenCode (~/.config/opencode)
npx opencode-master install

# Or install inside the current project (.opencode/ + opencode.jsonc + AGENTS.md)
npx opencode-master install --scope project

# Preview without writing
npx opencode-master install --scope project --dry-run

# Verify
ocm doctor --json
```

## 2. Connect a provider/model

The default preset is `opencode-go` (`deepseek-v4.1-flash` / `deepseek-v4-pro`).
Use another provider with `--provider` or inherit the OpenCode session model:

```bash
npx opencode-master install --provider deepseek          # needs DEEPSEEK_API_KEY
npx opencode-master install --inherit-model              # uses /models selection
```

Or edit `opencode.jsonc` / agents freely. See `docs/PROVIDERS.md`.

## 3. First commands in OpenCode

```text
/orchestrate Add a health endpoint with tests
/plan Refactor the billing module
/tdd Create a failing test then implement the fix
/verify
/security
```

The orchestrator never edits files directly; it delegates to writing
specialists and requires verification/review evidence before reporting.

## 4. Optional setup

```bash
# Credentials in the OS vault (never plaintext in the repo)
printf "%s" "$N8N_API_KEY" | ocm secrets add n8n-api \
  --env N8N_API_KEY --purpose "Manage n8n workflows" \
  --source "n8n UI > API" --value-stdin
ocm secrets exec --all -- opencode

# Curated MCPs
ocm mcp add playwright,context7,n8n-mcp,ffmpeg-media
ocm mcp list

# Rules packs and skill profiles
ocm rules add common,typescript
ocm skills list
ocm skills profile core
```

## 5. Other hosts

```bash
npx opencode-master install --scope project --host cursor
npx opencode-master install --scope project --host codex
npx opencode-master install --scope project --host antigravity
ocm doctor --host cursor --scope project
```

See [`HOSTS.md`](HOSTS.md) for details and limitations.

## Troubleshooting

- `ocm doctor` checks Node, OpenCode CLI, config, manifest, MCP env vars and
  tool availability.
- `ocm uninstall --dry-run` shows what would be removed; modified files are
  kept unless `--force`.
- If a hook blocks a command, fix the command or use
  `OCM_DISABLED_HOOKS=<hook-id>`; never bypass a security guard blindly.
- For npm/install issues, run `node bin/ocm.mjs help` from a source checkout.
