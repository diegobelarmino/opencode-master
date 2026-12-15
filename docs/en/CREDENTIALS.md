# Credential vault (`ocm secrets`)

OCM stores credentials in the **operating system vault** — no plaintext in
code, config or metadata.

| Platform | Backend | Where the value lives |
| --- | --- | --- |
| Windows | DPAPI (`CurrentUser`) | `secrets.dpapi.json` with ciphertext bound to the current Windows user/machine |
| macOS | Keychain (`security`) | User's Keychain |
| Linux | Secret Service / libsecret (`secret-tool`) | Session/user keyring |

The **metadata** lives in `.ocm/secrets.json` (project scope, default) or
`~/.config/opencode/ocm/secrets.json` (global scope) and contains only:

- `id`, `label`, `provider`
- `env` — environment variable name injected into tools/MCPs
- `purpose` — what it is for (required)
- `source` — where it came from (required)
- `owner`, `notes`, `backend`, `createdAt`, `updatedAt`, `lastUsedAt`

**No secret value is written to metadata or printed by `list`/`show`.** If the
OS backend is unavailable, commands **fail closed** — there is no plaintext
fallback.

## Commands

```bash
ocm secrets backend
ocm secrets list [--json]
ocm secrets show <id> [--json] [--reveal]
ocm secrets reveal <id>
ocm secrets update <id> [--label/--purpose/--source/--provider/--env/--owner/--notes/--value...]

# Add (avoid --value; prefer stdin or file):
printf "%s" "$N8N_API_KEY" | ocm secrets add n8n-api \
  --env N8N_API_KEY \
  --label "n8n Public API" \
  --provider n8n \
  --purpose "Manage n8n workflows and executions via /api/v1" \
  --source "n8n UI > Instance settings > n8n API" \
  --value-stdin

ocm secrets add openai-key --env OPENAI_API_KEY --label "OpenAI" \
  --purpose "Image generation (gpt-image-2)" \
  --source "platform.openai.com > API keys" --value-file ./key.txt

ocm secrets remove n8n-api

# Use without printing the secret (injects the env into the child process):
ocm secrets exec n8n-api -- npm run deploy
ocm secrets exec n8n-api,openai-key -- <command...>
```

Value flags: `--value-stdin` (recommended), `--value-file <path>` or
`--value <secret>` (avoid: can appear in shell history/process list).
`--force` on `add` replaces an existing credential; prefer `update`.

## Injecting into MCPs (`{env:...}`)

Presets such as `firecrawl`, `exa`, `jira`, `notion` and `n8n-mcp` use
`{env:VAR}` references in `opencode.jsonc`. OpenCode resolves those from its
own process environment. Inject vault credentials when launching OpenCode:

```bash
ocm secrets exec --all -- opencode
# or only what you need:
ocm secrets exec n8n-api,firecrawl -- opencode
```

That makes `{env:N8N_API_KEY}`, `{env:FIRECRAWL_API_KEY}`, etc. work without
literal keys in config. Never put secret values directly in `opencode.jsonc`.

For Cursor/Codex/Antigravity installs, `--mcp` presets avoid writing literal
values; start the host through `ocm secrets exec --all -- <host>` or provide
the env vars in the OS environment so the host inherits them.

## Scopes

- Default: `project` → `.ocm/secrets.json` plus backend storage for the
  project/cwd.
- `--scope global` → `~/.config/opencode/ocm/secrets.json`.
- `--dir <path>` chooses another project.

## Security rules

- `.ocm/secrets*.json` is gitignored; metadata and ciphertext should not be
  committed.
- `list`/`show` mask the value (`********`). Only `reveal`/`--reveal` prints
  the value — use only when necessary and never echo it in answers/logs.
- OCM hooks block direct editing of `.ocm/secrets*.json` via edit/write tools
  (use the CLI) and continue blocking hardcoded secrets in code/shell.
- Prefer least-privilege API keys; rotate if leaked.
- macOS uses the `security` CLI backend; Linux requires
  `libsecret-tools`/`secret-tool`; Windows requires PowerShell (DPAPI).
- `ocm_security_secrets` continues to report only `file:line:kind` (no value).
