---
description: Run a security review on the specified code or changes
agent: security-reviewer
subagent: true
---

Run a security review for: $ARGUMENTS

1. Inspect the diff and the high-risk areas: auth, input handling, API
   endpoints, database queries, file uploads, payments, webhooks, external
   requests, secrets, and dependencies.
2. Check against the OWASP Top 10 (2025) list.
3. Report findings by severity with `file:line`, exploit scenario, and fix.
   For secrets, report only the location and kind — never the value.
4. State which audit commands actually ran. End with a verdict: BLOCK or
   APPROVE WITH NOTES.

Do not edit files.
