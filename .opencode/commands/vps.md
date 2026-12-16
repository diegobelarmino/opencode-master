---
description: Authorized VPS production workflow for auditing, hardening, provisioning and deploying a Linux VPS with SSH/firewall, reverse proxy/TLS, containers or PM2/systemd, backups and monitoring
agent: vps-engineer
subagent: true
---

Run an authorized VPS production task for: $ARGUMENTS

1. Confirm authorization: the exact host/IP, SSH user and key alias, provider or
   ownership, and written authorization. If any fact is missing, stop and ask.
2. Run a read-only preflight inventory (OS/release, kernel, init, running
   services, listening ports, disk/memory, existing nginx/traefik/docker/pm2/
   systemd/certbot/fail2ban/firewall, sites/containers, users/sudo). Keep the
   check idempotent and record evidence.
3. Choose the mode from the request: `audit` (report only), `harden`,
   `provision`, or `deploy` (provision may include harden + deploy). State the
   plan and approval needed for each SSH command.
4. Take a backup or provider snapshot and prepare the anti-lockout protocol:
   open and keep a second SSH session, back up configs with a timestamp, plan
   and state rollback before changing sshd/firewall.
5. Load the relevant skills: `vps-production-hardening`, `vps-provisioning`,
   `vps-reverse-proxy-tls`, `vps-process-and-containers`,
   `vps-operations-backup-monitoring`, plus `secrets-vault` and
   `security-review` when handling secrets or reviewing exposure.
6. Apply minimal, idempotent, reversible changes with approval. Show diffs,
   validate configs before reload (`sshd -t`, `nginx -t`, `docker compose
   config`, `systemd-analyze verify`, Traefik logs/config), and never expose
   internal services or Docker socket by default.
7. Verify from a fresh SSH session and externally: login works, expected ports
   only, HTTP/HTTPS status and redirects, TLS chain/expiry, headers, process or
   container health, clean logs. Keep the original session until verified.
8. Configure backups and monitoring: schedules, offsite/encrypted storage,
   restore drill, uptime/TLS/disk checks, log rotation limits, update cadence.
9. Deliver a report with exact commands and outputs, changed files, backups,
   rollback steps, remaining risks and handoff. If a change fails validation,
   roll back to the recorded backup and report the failure. Reply in the user's
   language. Do not commit or push.
