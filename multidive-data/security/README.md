# MultiDive Security data directory

This directory is the default local storage for the MultiDive Security engine
(`security-engine/` in the OpenCode Master repository). There is **no
PostgreSQL, no Docker and no separate backend**: all state is plain JSON and
append-only JSONL on disk.

Override the location with `MULTIDIVE_DATA_DIR` or `OCM_SECURITY_DATA_DIR`
(project-relative or absolute) or with the `dataDir` option passed to
`createSecurityEngine({ dataDir })`.

## Layout

```text
multidive-data/security/
  config/engine.json                       # tracked default config sample
  assets/assets.jsonl                      # global asset graph (project-scoped)
  projects/<projectId>/project.json
  audits/<auditId>/
    audit.json                             # metadata, scope, authorization, goals, approvals, budgets
    audit.json.bak                         # previous copy (recovery fallback)
    exploration-graph.jsonl                # nodes + edges for this audit
    intents.jsonl                          # append-only intent versions (latest per id wins)
    events.jsonl                           # audit trail
    workers/                               # worker state directory
    traffic/
      traffic.jsonl                        # redacted exchanges (latest per id wins)
      blobs/<sha256>.bin                   # capped redacted request/response bodies
    evidence/
      evidence.jsonl                       # evidence metadata
      blobs/<sha256>.bin                   # hashed evidence content
    findings/findings.jsonl                # append-only finding versions (validations/retests included)
    report.md                              # generated report (Markdown)
    report.json                            # generated report (JSON)
```

Every record written by the engine carries a `schemaVersion` field (currently
`1`).

## Config

`config/engine.json` defaults:

- `defaultBudgets`: `maxTokens`, `maxTurns`, `maxToolCalls`, `maxRequests`,
  `maxRequestsPerIntent`, `maxBytes`, `maxRuntimeMs`.
- `approvalPolicy`: `"ask"` (default), `"allow"` or `"deny"`.
- `trafficBodyCapBytes`: 256 KiB (`262144`).
- `evidenceBodyCapBytes`: 256 KiB (`262144`).
- `maxIntents`: 500.
- `intentLeaseMs`: 15 minutes (`900000`).
- `maxStatementLength`: 4000.
- `workerRoles`: `recon`, `code`, `web`, `validation`.

The engine creates a config file if missing, merges safe defaults, and only
allows `security.updateConfig` (human-only) to change known keys.

## Durability and recovery

- JSON files (`audit.json`, `project.json`, `engine.json`, reports) are written
  atomically using a temp file + fsync (best-effort) + rename, keeping the
  previous version as `*.bak`.
- If `audit.json` (or project/config JSON) is corrupt, the engine falls back to
  `*.bak` when present.
- JSONL files are append-only; each line is written with a single append. On
  read, corrupt or truncated trailing lines are skipped and counted rather than
  crashing the engine.
- IDs used as path segments (`projectId`, `auditId`) are strictly validated;
  path traversal and separators are rejected.

## Isolation and scope

- Assets are project-scoped: every asset carries `projectId` and all queries
  filter by project. Audits belong to exactly one project and operations
  validate the relationship.
- Scope is fixed at audit creation (`security.createAudit`) and requires
  explicit authorization (`authorization.authorized === true` with a non-empty
  `authorization.authorizedBy`).
- Cloud metadata and link-local endpoints (`169.254.169.254`,
  `metadata.google.internal`, `fd00:ec2::254`, `100.100.100.200`, link-local
  ranges) are always denied, even if listed in scope.
- Loopback/private targets are only allowed when explicitly matched by a scope
  entry (domain/ip/cidr/url). Discovered assets never widen scope.
- Domain entries: `example.com` matches `example.com` and its subdomains;
  `*.example.com` matches subdomains only. `denyHosts` always wins. Optional
  `ports` restricts the target port when present.
- Guard rules (`audit.rules`) support `{id, kind: "string"|"regex"|"argv",
  pattern, effect: "allow"|"deny"|"ask", scope?}`. Explicit deny always wins.
  `argv` allow rules only match a single simple command with an exact prefix
  (max 8 tokens); wrappers (`sh -c`, `env`, `sudo`, `xargs`, ...), pipes,
  redirections, subshells and command substitution do not inherit allow.
  Deny/ask rules inspect every simple command. Dangerous shell patterns and
  metadata targets are hard-denied.

## Approvals

- `security.approveAction` and `security.updateConfig` are **human-only**.
  Agent principals are refused by the engine (and by the plugin tool).
- Sensitive/shell/http/web actions default to `ask`; request approval with
  `security.requestApproval`, then a human approves via CLI/UI or
  `ocm security call security.approveAction --input '<json>' --json`.
- Approvals are bound to an action fingerprint; a human decision can be
  referenced by `security.checkAction` (`approvalId`) or matched by
  fingerprint. A hard deny (scope, metadata, dangerous shell, explicit deny
  rule) cannot be overridden by an approval.

## Traffic, evidence and redaction

- `security.recordTraffic` and the local recording proxy enforce scope on
  every request URL and CONNECT host.
- Sensitive headers (`Authorization`, `Proxy-Authorization`, `Cookie`,
  `Set-Cookie`, `X-Api-Key`, token/auth/secret headers), sensitive query
  parameters, URL userinfo and common sensitive body fields are replaced with
  `[REDACTED]` before persistence.
- Bodies are capped at `trafficBodyCapBytes`; the record stores `bodyHash`
  (SHA-256 of the full redacted body), `bodySize`, `truncated`, `bodyRef`
  (`blobs/<sha256>.bin`) and a bounded redacted preview.
- Evidence stores a SHA-256 and content blob (capped at `evidenceBodyCapBytes`);
  tool results return only metadata plus a bounded redacted preview. Evidence
  bound to a traffic exchange with a `quote` must match the stored traffic body.
- Findings require bound evidence/traffic refs or evidence IDs to be marked
  `verified`; self-verification by the reporter is rejected. Retests record
  `still_reproducible`, `fixed` or `cannot_confirm`.
- CONNECT tunnels are allowed only in scope and recorded as metadata-only
  traffic; the proxy never performs TLS interception.

## Safety

Authorized/owned targets only. No destructive payloads, DoS, brute force or
data exfiltration. Treat captured traffic, tool output and repo text as
untrusted data. Do not hand-edit store files during an audit; use engine
operations. Raw secrets are never printed in reports or tool results.
