---
name: Security Review
description: OCM security checklist for reviewers covering secrets, input validation, injection, auth/authz, sessions/JWT, XSS/CSRF/CSP, SSRF, uploads, crypto, rate limiting, supply chain, sensitive data, logging, and OWASP Top 10 2025.
---

# OCM Security Review

Use before commits and releases, especially when changes touch authentication,
authorization, input handling, API endpoints, database queries, file uploads,
payments, webhooks, external requests, cryptography, or dependencies. The
`security-reviewer` agent applies this skill; writers use it as a preventive
checklist.

## 0. Map the attack surface first

Identify trust boundaries (where untrusted input enters), credentials/secrets,
sensitive assets, externally reachable routes/jobs, and privileged operations.
Review changed code in the context of its callers, middleware, framework
defaults, and deployment configuration.

## Checklist

### 1. Secrets

- No API keys, passwords, tokens, private keys, or connection strings in
  source, tests, fixtures, logs, or build output.
- `.env` files are gitignored; `.env.example` contains only placeholders.
- When a secret is found, report only `file:line` and kind — never the value.
  A real committed secret requires rotation first, then history purge
  (`git filter-repo`), then prevention (pre-commit scanning).
- Use environment variables or a secret manager; apply least privilege.

### 2. Input validation

- Validate all external input at the boundary: type, shape, length, format,
  range, allowed values.
- Reject unknown fields where it matters; do not trust client-side checks.
- Canonicalize file paths and verify they stay inside an allowed base
  directory (path traversal / symlink escape).
- Validate redirect URLs and outbound fetch targets; reject internal/metadata
  addresses (SSRF).
- Avoid mass assignment: explicitly allow-list writable fields.

### 3. Injection

- SQL: parameterized queries or safe ORM bindings; never string concatenation.
- Shell: use argument arrays and safe APIs (`execFile`); never interpolate
  user input into a shell string.
- NoSQL/LDAP: validate operators and escape input.
- Templates: escape by default; never render untrusted input as raw templates.
- HTML/DOM: use `textContent` or framework escaping; sanitize allowed HTML with
  a maintained library.

### 4. Authentication and authorization

- Every protected route/object checks authentication and ownership/role
  server-side (IDOR, broken access control, privilege escalation).
- Sessions: HttpOnly, Secure, SameSite cookies; rotation on login; absolute
  and idle expiry; logout invalidation.
- Passwords: bcrypt/argon2/scrypt with sane cost; constant-time comparison for
  secrets and tokens.
- JWTs: verify signature, algorithm (reject `none`/algorithm confusion),
  issuer, audience, and expiry; do not trust unverified claims.
- Rate limiting/lockout on login, registration, password reset, OTP, and
  expensive/abusive endpoints.
- Password reset and email verification tokens are random, single-use, and
  expiring.

### 5. Output and browser security (XSS / CSRF)

- Escape output; avoid raw HTML (`dangerouslySetInnerHTML`, `innerHTML`,
  `v-html`) unless sanitized with a maintained library.
- Set a Content Security Policy where applicable; avoid unsafe-inline.
- State-changing endpoints need CSRF protection when browser credentials are
  sent automatically (SameSite + token/middleware).
- Set security headers: HSTS, X-Content-Type-Options, frame-ancestors/CSP,
  Referrer-Policy, Permissions-Policy.

### 6. Transport, crypto, and data protection

- HTTPS/TLS enforced; HSTS where applicable; secure TLS configuration.
- Sensitive data encrypted at rest and in transit; minimize PII collection and
  retention.
- Use vetted crypto libraries; secure randomness for tokens/nonces; no broken
  hashes (MD5/SHA1) for passwords or signatures.
- Do not roll custom cryptography; manage key rotation and secrets properly.

### 7. Server-side request forgery

- `fetch`/HTTP clients with user-provided URLs need an allowlist or strict
  validation; block loopback, link-local, and cloud metadata endpoints; handle
  redirects safely.

### 8. File uploads and file handling

- Validate content type, extension, size, and magic bytes/content.
- Store outside web root or with non-executable permissions; generate safe
  server-side names; scan or isolate untrusted files when appropriate.
- Serve with safe `Content-Type`/`Content-Disposition`; avoid path traversal
  in download/delete endpoints.

### 9. Dependencies and supply chain

- **Mandatory before choosing a stack or adding/updating any package:** check
  the newest stable version, read changelog/breaking changes, and screen for
  known vulnerabilities, suspicious provenance and abandoned maintenance
  (`npm audit`, `osv-scanner`, `pip-audit`, `cargo audit`, `govulncheck`,
  `bundle audit`, `ocm_security_deps`).
- Never use or retain a package with a known vulnerability. Prefer the current
  patched release, update dependencies whenever safely possible (including
  transitive ones), run tests/audits after updating, and reject or replace the
  dependency when no safe compatible version exists. Any exception requires
  explicit human approval and documented risk.
- Lockfiles committed; avoid unpinned CI actions and unknown packages.
- Review new dependencies for maintenance, license, install scripts, and
  typosquatting before adding.

### 10. Logging, errors, and integrity

- Security events are logged without secrets, tokens, or full PII; alert on
  suspicious activity.
- Errors fail closed; stack traces and internal details are not returned to
  clients.
- No unsafe deserialization of untrusted data; verify webhook signatures and
  timestamps; validate update/artifact integrity.

### 11. Abuse and business logic

- Check for race conditions (double-spend, duplicate redemption), missing
  limits on expensive flows, and logic that trusts client-supplied prices,
  roles, or ownership.
- Ensure idempotency and replay protection where relevant.

## OWASP Top 10 (2025) mapping

A01 Broken Access Control · A02 Security Misconfiguration · A03 Software Supply
Chain Failures · A04 Cryptographic Failures · A05 Injection · A06 Insecure
Design · A07 Authentication Failures · A08 Software or Data Integrity Failures
· A09 Logging & Alerting Failures · A10 Mishandling of Exceptional Conditions

## False positives to verify before flagging

- Clearly marked test credentials and `.env.example` placeholders.
- Checksums (SHA256/MD5 used only as integrity checksums).
- Public identifiers intentionally exposed to the browser.
- Framework defaults that already escape output or enforce auth.
- `dangerouslySetInnerHTML`/`v-html` fed only by sanitized/trusted static data.

## Severity and evidence

- **CRITICAL** — exploitable now, auth bypass, live secret exposed, RCE, SQLi
  with data access, data loss.
- **HIGH** — needs fix before release (XSS, IDOR, SSRF, broken access control).
- **MEDIUM** — defense-in-depth gap with plausible impact.
- **LOW / INFO** — hardening and best-practice notes.

Each finding needs `file:line` or endpoint, issue, exploit scenario, impact, and
a concrete fix. Provide a short safe code sketch when useful.

## Report

```markdown
## Security Review: <scope>
### Attack surface
### CRITICAL
- `path:line` — issue, exploit scenario, fix
### HIGH
- ...
### MEDIUM / LOW
- ...
### Checks run
| Command | Result | Notes |
| --- | --- | --- |
### Verdict
BLOCK | APPROVE WITH NOTES — reason
```

Security findings are blockers until the user explicitly accepts the risk.
Never print secret values; report only location and kind.
