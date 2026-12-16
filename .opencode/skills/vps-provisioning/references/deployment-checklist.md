# Deployment Checklist

Use in order. Keep a second SSH session open. Record commands and outputs.

## 1. Authorization and inventory

- [ ] Host/IP, SSH user and key alias confirmed.
- [ ] Provider/ownership and written authorization confirmed.
- [ ] Preflight read-only inventory run (OS, disk, services, ports, proxy,
      containers, firewall, certs, users).
- [ ] Snapshot taken or configs backed up under `/root/backups/<ts>/`.

## 2. Provider firewall

- [ ] Inbound allows SSH (or chosen port), 80, 443 only.
- [ ] SSH port change (if any) applied at provider first.
- [ ] No database/cache/app ports open publicly.

## 3. OS baseline

```bash
cat /etc/os-release
apt-get update && apt-get -y upgrade    # or dnf upgrade -y
timedatectl
swapon --show
```

- [ ] Deploy user + sudo + SSH key verified from a fresh session.
- [ ] `sshd -t` passes; key-only login proven.
- [ ] Firewall allows SSH before enable/reload; 80/443 allowed.
- [ ] fail2ban active; sysctl hardening applied; unattended updates enabled.

## 4. Directory layout and packages

```bash
install -d -m 750 -o deploy -g deploy /srv/<app>
install -d -m 750 -o deploy -g deploy /var/log/<app>
```

- [ ] Official repo packages installed for chosen architecture.
- [ ] No world-writable directories.

## 5. DNS and certificates

```bash
dig +short A <host>
dig +short AAAA <host>
curl -I http://<host>/.well-known/acme-challenge/ 2>/dev/null || true
```

- [ ] DNS A/AAAA resolves to the VPS public IP.
- [ ] Ports 80/443 reachable before ACME challenge.
- [ ] Staging certificate first when unsure; production verified.
- [ ] Auto-renew tested (`certbot renew --dry-run` or ACME logs).

## 6. App deployment

- [ ] Artifact fetched (git/rsync/registry) to `/srv/<app>`.
- [ ] Env file created from template, `chmod 600`, owned by deploy.
- [ ] No secrets in compose/unit files or git.
- [ ] DB backed up before migration; migration ran; rollback path recorded.
- [ ] Restart policy and healthcheck configured.
- [ ] Proxy/TLS in front (load `vps-reverse-proxy-tls`).
- [ ] Validators passed: `nginx -t`, `docker compose config`,
      `systemd-analyze verify`, Traefik config/logs.

## 7. Verification

```bash
curl -sS -o /dev/null -w '%{http_code} %{redirect_url}\n' http://<host>
curl -sS -o /dev/null -w '%{http_code}\n' https://<host>
curl -sI https://<host>
openssl s_client -connect <host>:443 -servername <host> -verify_return_error </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates
ss -lntp
systemctl status <svc> --no-pager
docker compose ps          # if containers
pm2 status                 # if PM2
```

- [ ] HTTPS 200; HTTP redirects to HTTPS.
- [ ] TLS chain verifies; expiry acceptable; headers present.
- [ ] Only expected public ports; internal binds loopback.
- [ ] Logs clean, no secrets.

## 8. Operations and handoff

- [ ] Backup schedule + offsite/encrypted + restore drill.
- [ ] Uptime/HTTP monitor, TLS expiry alert, disk/memory alerts.
- [ ] Runbook with deploy/rollback commands and backup locations written.
- [ ] Rollback verified or documented (previous image/release/config backup).
