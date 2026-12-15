---
name: OCM n8n Automation
description: OCM-native guide to n8n automation and system integration using the n8n Public REST API, webhooks, workflow JSON, and the optional n8n-mcp MCP server, with credentials, security, retries, idempotency, testing, and debugging patterns.
---

# OCM n8n Automation

Use this skill when a project needs workflow automation or system integration
through n8n — for example connecting a built app to email, CRM, payments,
spreadsheets, messaging, AI agents, or scheduled jobs. The `automation-engineer`
agent owns this workflow; any writer can apply it for small integrations.

## Choose the integration path

| Need | Path |
| --- | --- |
| App triggers an automation | Call an n8n **Webhook** URL (`POST/GET /webhook/<path>`) |
| n8n calls the app after an event | Expose an authenticated app endpoint; n8n **HTTP Request** node calls it |
| Manage workflows programmatically | n8n **Public REST API** at `<N8N_API_URL>/api/v1` |
| AI agent builds/validates/debugs workflows | Optional **`n8n-mcp`** MCP (`ocm mcp add n8n-mcp`) |
| Simple in-process job without n8n | Prefer project-native queue/cron/code; n8n is for external integration and visual workflows |

Always confirm with the user which n8n instance (URL), environment
(dev/staging/prod), and permissions are in scope before changing workflows.

## Environment variables

Store secrets in the environment or the n8n UI credential store — never in
source, workflow JSON, logs, or docs:

```bash
N8N_API_URL=https://your-n8n.example.com   # origin or /api/v1; normalize in code
N8N_API_KEY=n8n_api_...                    # Public API key (X-N8N-API-KEY)
N8N_WEBHOOK_BASE=https://your-n8n.example.com
N8N_MCP_ACCESS_TOKEN=...                   # optional native n8n MCP token (n8n 2.34+)
```

In app code, validate required env vars at startup and fail clearly when
missing. Do not print values; report only variable names and `file:line`.

## n8n MCP (`n8n-mcp`) setup

```bash
ocm mcp add n8n-mcp
```

The preset runs `npx -y n8n-mcp@2.107.0` in stdio mode with
`MCP_MODE=stdio`, `LOG_LEVEL=error`, `DISABLE_CONSOLE_OUTPUT=true` (requires
Node.js 22.23.4+ or 24.22.1+ per the package engine; Docker is an alternative).
Without n8n credentials it exposes node documentation, schema lookup, workflow
validation, and template search. To enable workflow management tools, make
`N8N_API_URL` and `N8N_API_KEY` available to the OpenCode server (environment
or the server's `environment` map in `opencode.jsonc`). Optionally add
`N8N_MCP_ACCESS_TOKEN` for native instance-level MCP features (agents,
version history, dynamic node resources); it is a separate secret from the
Public API key.

Guidance when using `n8n-mcp` tools:

- Look up node schemas and validate workflow JSON before deploying.
- Prefer search/validate/template tools before writing nodes from memory; node
  types and parameters change between n8n versions.
- Use read-only tool restrictions (`DISABLED_TOOL_OPERATIONS` or
  `DISABLED_TOOLS`) for inspection-only sessions.
- Never ask the MCP/agent to reveal credential values; credentials are managed
  in n8n's UI/credential store, not in workflow JSON.

## n8n Public REST API essentials

Base URL: `$N8N_API_URL/api/v1` (self-hosted or `https://<name>.app.n8n.cloud/api/v1`).
Auth header on every call: `X-N8N-API-KEY: $N8N_API_KEY`. Self-hosted exposes
interactive API docs at `$N8N_API_URL/api/v1/docs`; shapes can change between
n8n versions, so verify there or with `n8n-mcp` before relying on a field.

Common operations:

| Action | Request | Notes |
| --- | --- | --- |
| List workflows | `GET /workflows?limit=50&active=true` | Paginate with `nextCursor` |
| Get workflow | `GET /workflows/{id}` | Full exportable JSON; backup before edits |
| Create workflow | `POST /workflows` | Body requires `name`, `nodes`, `connections`, `settings`; `active` is ignored |
| Update workflow | `PUT /workflows/{id}` | Full replace: GET, mutate, PUT (do not send a partial object) |
| Activate / publish | `POST /workflows/{id}/activate` | Old API also uses `/activate` (deprecated in favor of publish) |
| Deactivate | `POST /workflows/{id}/deactivate` | Production webhooks stop responding |
| Delete workflow | `DELETE /workflows/{id}` | Hard delete; export/backup first and get user approval |
| List executions | `GET /executions?workflowId=...&status=error&limit=20` | Use `includeData=true` only when needed (large/redactable) |
| Execute workflow | `POST /workflows/{id}/execute` | Takes no custom input; for runtime payloads use a Webhook node |

Reliability details:

- Use `Idempotency-Key` on supported POSTs/retries (unique key per logical
  operation; same key + same request returns the first response).
- Handle `429` with `Retry-After`/rate-limit headers and exponential backoff.
- Treat `PUT /workflows/{id}` as destructive full replacement; never drop nodes
  or settings accidentally.
- Use API key scopes (n8n 2.14+) limited to what the integration needs.

Minimal workflow JSON skeleton (verify node `typeVersion` against the target
n8n version / `n8n-mcp`):

```json
{
  "name": "app-order-created",
  "nodes": [
    {
      "parameters": {
        "httpMethod": "POST",
        "path": "app-order-created",
        "options": {}
      },
      "name": "Webhook",
      "type": "n8n-nodes-base.webhook",
      "typeVersion": 2.1,
      "position": [0, 0],
      "webhookId": "replace-with-uuid"
    }
  ],
  "connections": {},
  "settings": { "executionOrder": "v1" }
}
```

## Webhook contract for app integration

When your app calls n8n:

- Production URL: `$N8N_WEBHOOK_BASE/webhook/<path>` — works only after the
  workflow is **active**.
- Test URL: `$N8N_WEBHOOK_BASE/webhook-test/<path>` — works only while the
  editor is listening for a test event.
- Send JSON with an explicit contract (`event`, `version`, `occurredAt`,
  `data`, `idempotencyKey`); validate the same shape inside n8n.
- Secure webhooks: use HTTPS, verify a shared-secret HMAC signature or
  allowlist at the receiving workflow, validate input fields, limit payload
  size, and never trust caller-supplied URLs or expressions blindly.
- Respond quickly (ack) and do slow work asynchronously; otherwise callers
  time out and retry.
- Make consumers idempotent (dedupe by event id / idempotency key) because
  webhooks can be delivered more than once.
- On the app side set timeouts, bounded retries with backoff, and log
  correlation IDs without logging secrets or full PII.

Example app call (Node/TypeScript):

```ts
const res = await fetch(`${process.env.N8N_WEBHOOK_BASE}/webhook/order-created`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-OCM-Signature": signature, // HMAC of raw body with shared secret
  },
  body: JSON.stringify({ event: "order.created", version: 1, data: order }),
  signal: AbortSignal.timeout(10_000),
})
if (!res.ok) throw new Error(`n8n webhook failed: ${res.status}`)
```

When n8n calls your app:

- Expose an authenticated HTTPS endpoint (verify a shared secret/HMAC or OAuth
  token, not only a path secret).
- Validate and bound request body; enforce rate limits; make handlers
  idempotent; return explicit status codes and small JSON responses.
- Keep secrets in n8n credentials/HTTP node credentials, never hardcoded in
  node parameters or workflow JSON.

## Design and testing workflow

1. Define the integration contract: trigger, payload schema, success/error
   responses, retry/timeout behavior, idempotency key, ownership.
2. Check the repo for existing integration conventions, env handling, HTTP
   client wrappers, and logging.
3. Build/validate the workflow JSON with `n8n-mcp` when available or verify
   against target instance API docs. Keep workflows small, named clearly, with
   error handling/error workflow and sticky-note documentation.
4. Implement app-side code with env validation, timeouts, retries, signature
   verification, and tests using mocked fetch/webhook payloads.
5. Verify in a non-production instance or test webhook first. Never activate,
   modify, or delete production workflows without explicit user approval.
6. Document required env vars, webhook paths, payloads, retry behavior, and
   rollback steps.

## Security and operations checklist

- [ ] API keys/tokens are env/secret-store only; not in JSON, source, or logs
- [ ] API key scopes are least-privilege and keys can be rotated
- [ ] Production vs dev/staging n8n instances are separated
- [ ] Webhooks use HTTPS + HMAC/shared-secret verification and validate input
- [ ] Outbound HTTP nodes restrict arbitrary user-controlled URLs (SSRF)
- [ ] Retries are bounded; idempotency prevents duplicate side effects
- [ ] Error workflow/alerting exists for failed executions
- [ ] Workflow backup exported before update/delete
- [ ] Execution data may contain PII/secrets — redact before sharing
- [ ] Secrets never printed in shell output or reports

## Troubleshooting

| Symptom | Check / action |
| --- | --- |
| `401`/`403` from `/api/v1` | Header name `X-N8N-API-KEY`, key validity/scopes, base URL includes `/api/v1` |
| `404` on webhook | Workflow not active (prod URL) or editor not listening (test URL), path mismatch, wrong instance |
| `400 workflow cannot be activated` | Workflow has no trigger/webhook/polling node |
| `PUT` dropped fields | PUT is full replace; GET the workflow, mutate, send the whole object |
| Duplicate processing | Caller retries; add idempotency key + dedupe in workflow/handler |
| `429` | Back off using rate-limit headers; batch/paginate requests |
| MCP missing management tools | Set `N8N_API_URL` + `N8N_API_KEY` in the OpenCode server environment |
| Workflow JSON validation errors | Look up node schema/version with `n8n-mcp` or target instance docs |

## OCM handoff

- `automation-engineer` implements workflows/integration code and reports
  changed files, validation commands, and required env vars.
- `test-runner` verifies project checks; `security-reviewer` reviews webhook
  auth, secret handling, and API endpoints.
- Report template:

```markdown
## n8n Integration
### Contract
- Trigger / payload / response / idempotency: ...
### Changes
- `path` — ...
### Workflow
- Name / ID (if deployed) / active state: ...
- Validation: ...
### Env & setup
- Variables needed (names only): ...
### Checks & next steps
- ...
```
