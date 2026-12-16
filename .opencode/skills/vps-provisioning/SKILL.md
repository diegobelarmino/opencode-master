---
name: VPS Provisioning
description: Authorized end-to-end VPS provisioning workflow for greenfield or existing hosts covering provider firewall, OS bootstrap, deploy user and SSH key, directory layout, architecture choice, DNS and TLS readiness, app deployment, migrations, rollback and post-deploy verification.
---

# OCM VPS Provisioning

Use to bootstrap a new VPS or standardize an existing one end-to-end for a
production deployment the user owns or is authorized to operate. Primary OS:
Ubuntu 22.04/24.04 and Debian 12; detect before running commands. RHEL/Rocky/
Alma differ (`dnf`, `firewalld`, `restorecon`/SELinux, `auditd`).

## Safety contract (mandatory)

- **Authorization first:** confirm host/IP, SSH user/key alias, provider and
  ownership, and written authorization. Never touch systems the user does not
  own/control.
- **Keys only:** never request passwords in chat, logs, or arguments. Verify
  the host fingerprint on first connection; never disable host-key checking
  globally.
- **Anti-lockout:** keep a second SSH session open; snapshot or back up configs
  with timestamps; add firewall rules and provider firewall/security-group
  rules before enabling firewalls or changing sshd; validate `sshd -t`; keep the
  session open until a fresh login proves access; never disable password/root
  login before key auth is verified; never change SSH port without firewall +
  provider update and a fresh-connection test; plan rollback.
- **Change hygiene:** read-only preflight inventory first; minimal, idempotent,
  reversible steps; show the diff before applying; never overwrite existing
  sites/containers/configs without inspecting and backing up; ask before
  destructive actions (`rm -rf`, disk/partition changes, firewall flush, reboot,
  data migration, deleting containers/volumes, certificate deletion).
- **Validation before reload:** `sshd -t`, `nginx -t`, Traefik config/logs,
  `docker compose config`, `systemctl daemon-reload`/`systemctl cat`, PM2
  ecosystem checks.
- **Secrets:** never print/commit `.env`, private keys, tokens, certificate
  private keys, or database passwords. Env files `chmod 600` owned by the deploy
  user, or the OCM secrets vault (`secrets-vault`). Redact outputs; no secrets
  in shell history (stdin/env file); inspect third-party scripts before running
  them; prefer official repositories.
- **Production exposure:** internal services bind `127.0.0.1`/private network;
  Docker published ports bypass UFW (use `DOCKER-USER`/nftables/cloud firewall
  or `127.0.0.1:port`); never expose the Docker socket (`2375`/`2376`) or
  Traefik dashboard without auth/TLS; prefer rootless Docker or non-root deploy
  user; no world-writable files; TLS only; security headers; rate limits;
  backups before deploys; monitor disk/logs.
- Shell commands require approval — explain each step.

## Workflow

### 1. Confirm target and preflight

Confirm host, SSH alias, domain(s), app repository/artifact, runtime
(Node/Docker/static), and DNS provider access. Then run read-only inventory:
OS/release, kernel, init, disk/memory, `ss -lntp`, existing
nginx/traefik/docker/pm2/systemd/certbot/fail2ban/ufw/nftables, existing sites/
containers, users/sudo. Record the state and note anything pre-existing that
must not be overwritten.

### 2. Provider/cloud firewall first

- Confirm provider firewall / security group allows only required ports: SSH
  (22 or chosen port), 80 and 443 for the web endpoint.
- If changing the SSH port: add the new port to the provider firewall and host
  firewall before changing sshd, then test with a fresh connection.
- Do not open app/database/cache ports publicly.

### 3. OS bootstrap and hardening baseline

- Update packages (`apt-get update && apt-get upgrade` or `dnf upgrade`).
- Fetch the hardening skill (`vps-production-hardening`) and apply: deploy user
  with sudo, SSH key install, `sshd_config.d` drop-in, UFW/NFTables/firewalld,
  fail2ban, sysctl, time sync, unattended security updates.
- Keep the second SSH session open and validate `sshd -t` and firewall rules
  before reload/enable.

### 4. Deploy user and directory layout

- Non-root deploy user (`deploy`) owns app directories; no direct root deploys.
- Suggested layout:
  - `/srv/<app>` — app releases, code, `docker-compose.yml`, env files.
  - `/var/www/<site>` — static sites.
  - `/opt/<app>` — optional binaries; `/var/log/<app>` — app logs.
  - `/home/deploy/.ssh` `700`, keys `600`.
- Set ownership and permissions; ensure no world-writable paths.

### 5. Package baseline

Install only what the chosen architecture needs (official repos preferred):
`git`, `curl`, `ca-certificates`, `ufw`/`firewalld`, `fail2ban`, `nginx` or
`traefik`/`caddy`, `certbot` or ACME, Docker Engine + Compose plugin, Node LTS
or runtime, build tools as needed. Avoid random install scripts piped to shell.

### 6. Choose architecture

| Option | When | Stack |
| --- | --- | --- |
| A. Containers + proxy | Modern multi-service apps | Docker Compose + Traefik/Nginx |
| B. Process runtime | Node/Python/Go single service | PM2 or systemd + Nginx |
| C. Static | SPA/docs/marketing | Nginx or Caddy serving build output |

Load `vps-process-and-containers` for A/B and `vps-reverse-proxy-tls` for the
proxy/TLS layer.

### 7. DNS and TLS readiness

- Verify DNS `A`/`AAAA` records for each hostname point to the VPS public IP
  (`dig +short <host>`); wait for propagation before requesting certificates.
- Decide certificate strategy: certbot (`--nginx` or webroot) for Nginx, ACME
  resolver for Traefik, automatic for Caddy. Prefer staging during first-time
  setup to avoid rate limits, then production.
- Confirm the provider firewall permits 80/443 before ACME challenge.

### 8. Reverse proxy setup

- Configure Nginx or Traefik to terminate TLS and proxy to the app bound on
  loopback/internal network. Apply security headers, HTTP→HTTPS redirect, rate
  limits, and reasonable body size/timeouts. Validate `nginx -t` /
  `docker compose config`, reload, and test.
- Never expose proxy admin/dashboard without auth and TLS.

### 9. Deploy app artifact

- Fetch app via git (`git clone` deploy key), `rsync`, or container registry
  (`docker login --password-stdin` or credential helper; never in CLI args).
- Env files: create from a template or secret manager, `chmod 600`, owned by
  deploy. Never commit or echo values.
- Database migrations: back up the database before migrating; run migrations in
  a controlled step with a rollback plan; avoid migrations in the same reload as
  unverified code.
- Healthchecks: HTTP health endpoint or container healthcheck; configure restart
  policy (`unless-stopped` for Docker, `Restart=on-failure` for systemd, or PM2
  restart policy).
- Zero-downtime: rolling container update / `pm2 reload` or release symlink
  switch; otherwise schedule a maintenance window and state it.
- Rollback plan: previous image tag/digest, previous release symlink, config
  backup, DB backup. Record exact rollback commands before deploying.

### 10. Post-deploy verification

- HTTP/HTTPS status and redirect: `curl -I http://...`, `curl -I https://...`.
- TLS chain and expiry: `openssl s_client -connect host:443 -servername host -verify_return_error`.
- Headers: HSTS, `X-Content-Type-Options`, `Referrer-Policy`.
- Process/container health: `systemctl status`, `docker compose ps`, `pm2 status`.
- Ports: `ss -lntp` shows only expected public ports; internal on loopback.
- Logs clean: `journalctl -u <svc> -n 100`, `docker compose logs --tail=100`,
  nginx/Traefik error logs; no secret leakage.

### 11. Backups, monitoring and handoff

- Complete `vps-operations-backup-monitoring`: schedule backups (3-2-1), restore
  test, uptime/TLS/disk checks.
- Produce a handoff runbook: host, paths, services, deploy/rollback commands,
  backups, monitoring, open risks, and any checks not run.

## Rollback

- Revert to the previous image tag or release symlink, restore config backups,
  reload with validators, and re-run post-deploy verification.
- Keep the second SSH session open until access and services are proven.

## Reference

- `references/deployment-checklist.md` — ordered commands and verification.
