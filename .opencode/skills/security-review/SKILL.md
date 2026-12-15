---
name: Security Review
description: Security checklist for OCM reviewers covering secrets, input validation, injection, auth, XSS/CSRF, rate limiting, sensitive data, dependencies, and OWASP Top 10 2025.
---

# Security Review

Use before commits and releases, especially when changes touch authentication,
input handling, API endpoints, database queries, file uploads, payments,
webhooks, external requests, or dependencies.

## Checklist

### 1. Secrets

- No API keys, passwords, tokens, private keys, or connection strings in
  source, tests, logs, or fixtures.
- `.env` files are gitignored; `.env.example` contains only placeholders.
- When a secret is found, report only `file:line` and kind — never the value.
  Rotation is required if a real secret was committed.

### 2. Input validation

- Validate all external input at the boundary: type, length, format, range.
- Reject unknown fields where it matters; do not trust client-side checks.
- Canonicalize file paths and verify they stay inside an allowed base
  directory.

### 3. Injection

- SQL: parameterized queries or safe ORM bindings; never string concatenation.
- Shell: use argument arrays and safe APIs; never interpolate user input into
  a shell string.
- NoSQL/LDAP/template injection: validate operators and escape output.

### 4. Authentication and authorization

- Every protected route/object checks authentication and ownership (IDOR).
- Sessions: secure cookie flags (HttpOnly, Secure, SameSite), rotation on
  login, expiry.
- Passwords: bcrypt/argon2/scrypt with sane cost; constant-time comparison for
  secrets and tokens.
- JWTs: verify signature, algorithm, issuer, audience, and expiry.
- Add rate limiting / lockout on login and expensive or abusable endpoints.

### 5. Output and browser security (XSS / CSRF)

- Escape output; use `textContent` / framework escaping rather than raw HTML.
  Sanitize allowed HTML with a maintained library.
- Set a Content Security Policy where applicable.
- State-changing endpoints need CSRF protection when browser credentials are
  sent automatically.

### 6. Transport and data protection

- HTTPS/TLS enforced; HSTS where applicable.
- Sensitive data encrypted at rest and in transit; PII minimized.
- Crypto: use vetted libraries, secure randomness for tokens, no broken
  hashes (MD5/SHA1) for passwords.

### 7. Server-side request forgery

- `fetch` / HTTP clients with user-provided URLs need an allowlist or strict
  validation; block link-local/private metadata endpoints.

### 8. Dependencies and supply chain

- Run the project's audit tool (`npm audit --audit-level=high`,
  `pip-audit`, `cargo audit`, `govulncheck`).
- Lockfiles committed; avoid unpinned CI actions and unknown packages.
- Review new dependencies for maintenance and license before adding.

### 9. Logging and error handling

- Security events are logged without secrets, tokens, or full PII.
- Errors fail closed; stack traces and internal details are not returned to
  clients.
- No unsafe deserialization of untrusted data; verify webhook signatures.

## False positives to verify before flagging

- Clearly marked test credentials and `.env.example` placeholders.
- Checksums (SHA256/MD5 used only as integrity checksum).
- Public identifiers intentionally exposed to the browser.
- Framework defaults that already escape output or enforce auth.

## Report

```markdown
### CRITICAL
- `path:line` — issue, exploit scenario, fix
### HIGH
- ...
### MEDIUM / LOW
- ...
### Verdict
BLOCK | APPROVE WITH NOTES — reason
```

Security findings are blockers until the user explicitly accepts the risk.
