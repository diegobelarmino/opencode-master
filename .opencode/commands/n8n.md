---
description: Design, build, validate, or debug an n8n workflow or API integration
agent: automation-engineer
subagent: true
---

Build or fix the n8n automation/integration: $ARGUMENTS

1. Confirm the integration contract: trigger (webhook/schedule/event), payload
   schema, response/ack, retries/timeouts, idempotency key, security, and which
   n8n instance/environment is in scope.
2. Inspect the repo for existing HTTP/env/logging/test conventions and check
   whether `n8n-mcp` and `N8N_API_URL`/`N8N_API_KEY` are available (names only,
   never print values).
3. Follow the `n8n-automation` skill. Validate node schemas/versions before
   writing workflow JSON. Never activate, update, or delete production workflows
   without explicit approval; export a backup first.
4. Implement app-side code/webhook handlers with env validation, timeouts,
   bounded retries, signature verification, and focused tests.
5. Run real checks (tests/typecheck/lint or workflow validation) and report
   changed files, workflow name/ID/state, required env var names, checks run,
   and rollback/next steps.
