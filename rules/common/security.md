# Security Guidelines

## Mandatory Security Checks

Before ANY commit:
- [ ] No hardcoded secrets (API keys, passwords, tokens)
- [ ] All user inputs validated
- [ ] SQL injection prevention (parameterized queries)
- [ ] XSS prevention (sanitized HTML)
- [ ] CSRF protection enabled
- [ ] Authentication/authorization verified
- [ ] Rate limiting on all endpoints
- [ ] Error messages don't leak sensitive data
- [ ] Dependency audit clean: no package with known vulnerabilities, and versions updated to the newest safe stable release

## Dependency Safety

- Before choosing a stack or adding/updating any package, check its latest stable version, changelog/breaking changes, maintenance status, provenance, and vulnerability advisories.
- Use native audit tools for the stack (`npm audit`, `osv-scanner`, `pip-audit`, `cargo audit`, `govulncheck`, `bundle audit`) and `ocm_security_deps` in OCM projects.
- Never use a package with a known vulnerability, abandoned maintenance, suspicious origin, or no compatible patched version. Reject it or choose a safer alternative instead.
- Prefer current patched versions, pin as appropriate, update dependencies whenever safely possible, and re-run tests/audits after each update. Exceptions require explicit human approval and documented risk.

## Secret Management

- NEVER hardcode secrets in source code
- ALWAYS use environment variables or a secret manager
- Validate that required secrets are present at startup
- Rotate any secrets that may have been exposed

## Security Response Protocol

If security issue found:
1. STOP immediately
2. Use **security-reviewer** agent
3. Fix CRITICAL issues before continuing
4. Rotate any exposed secrets
5. Review entire codebase for similar issues
