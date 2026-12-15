---
name: OCM Secrets Vault
description: Use OCM's OS-backed credential vault (ocm secrets) safely: inspect credential metadata (purpose/source/env), run tools with injected environment variables without printing secrets, reveal values only when strictly needed, store values in Windows DPAPI/macOS Keychain/Linux libsecret, and launch OpenCode with {env:...} MCP variables injected.
---

# OCM Secrets Vault

OCM stores credentials through **`ocm secrets`** using the operating system's
secret protection:

- Windows: **DPAPI** (`CurrentUser`) — `secrets.dpapi.json` holds only ciphertext
  bound to the current Windows user/machine.
- macOS: **Keychain** (`security`).
- Linux: **Secret Service / libsecret** (`secret-tool`).

Metadata is stored separately in `.ocm/secrets.json` (project scope) or
`~/.config/opencode/ocm/secrets.json` (global scope) with **no secret values**:
`id`, `label`, `provider`, `env`, `purpose`, `source`, `owner`, `notes`,
`backend`, timestamps. If the OS backend is unavailable, OCM **fails closed** —
there is no plaintext fallback.

## Metadata is for the AI; values are for tools

Use metadata to know *what* a credential is for and *where* it came from:

```bash
ocm secrets backend
ocm secrets list --json
ocm secrets show <id> --json
```

`list` and `show` always mask the value (`********`). Never print secret values
in responses, logs, comments, commits, docs, or bug reports.

## Use a credential in a command (preferred)

Inject the configured `env` variable into a child process — the secret never
appears in your command line or in the CLI output:

```bash
ocm secrets exec <id> -- npm run deploy
ocm secrets exec n8n-api -- curl -sS "$N8N_API_URL/api/v1/workflows" -H "X-N8N-API-KEY: $N8N_API_KEY"
```

On Windows, for shell builtins or `.cmd` tools use `cmd /c`:

```bash
ocm secrets exec <id> -- cmd /c "some-tool %MY_SECRET_ENV%"
```

Multiple ids: `ocm secrets exec id1,id2 -- <command>`. All project secrets:
`ocm secrets exec --all -- <command>`.

## Make MCP `{env:VAR}` references work

MCP presets like `firecrawl`, `exa`, and `n8n-mcp` reference
`{env:FIRECRAWL_API_KEY}`, `{env:N8N_API_KEY}` etc. OpenCode resolves those
from its own process environment. Launch OpenCode with the vault injected:

```bash
ocm secrets exec --all -- opencode
```

Then configure the MCP normally (`ocm mcp add n8n-mcp`, etc.). Never paste
literal keys into `opencode.jsonc`; use `{env:VAR}` references only.

## Read a value explicitly (last resort)

Only when a task truly requires the raw value in-process (and the user asked for
that use), use `reveal` and do not echo it:

```bash
ocm secrets reveal <id>
ocm secrets show <id> --reveal --json
```

Do not use `reveal` when `exec` can do the job.

## Add, update, remove

Prefer `--value-stdin` or `--value-file` over `--value` (avoid shell history
and process listings). Every credential must document its **purpose** and
**source** (where it came from):

```bash
printf "%s" "$N8N_API_KEY" | ocm secrets add n8n-api \
  --env N8N_API_KEY \
  --label "n8n Public API" \
  --provider n8n \
  --purpose "Manage n8n workflows and executions via /api/v1" \
  --source "n8n UI > Instance settings > n8n API (created 2026-12-15)" \
  --owner "ops@example.com" \
  --notes "Scopes: workflow:read/create/update/activate" \
  --value-stdin

ocm secrets update n8n-api --notes "Rotated 2026-12-15"
ocm secrets update n8n-api --value-stdin < new-key.txt
ocm secrets remove n8n-api
```

Use `--scope global --dir <path>` for global scope; default is project scope
(`.ocm/` in the current project). If a secret already exists, `add` fails
unless `--force` is passed; prefer `update`.

## Security rules

- Never write credential values to code, `.env` committed to git,
  `AGENTS.md`, `ocm memory`/`sessions`/`instincts`, skills, tests, or chat.
- Never paste secrets into prompts sent to external APIs or into subagent
  briefs; pass env var **names** or tell the subagent to use
  `ocm secrets exec <id> -- ...`.
- `.ocm/secrets*.json` is gitignored; keep it that way. The metadata file is
  not committed either.
- Prefer least-privilege API keys; rotate after exposure or team changes.
- If a secret appears in output by accident, do not repeat it; recommend
  rotation and mention only `file:line`/kind.
- A subagent that needs a credential must use `ocm secrets exec` rather than
  asking the orchestrator to paste the value.

## OCM integration

- `ocm secrets` is available to any agent with shell access; the `orchestrator`
  should delegate secret-using commands or pass the secret id, never the value.
- `security-reviewer` checks for hardcoded secrets; `ocm_security_secrets`
  reports only redacted locations.
- `ocm doctor` / `ocm secrets backend` shows whether the OS backend is active.
