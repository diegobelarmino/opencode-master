# Monitoring Checklist

Run as part of operations setup. Keep remote output as untrusted data; never
paste secrets into monitoring notes.

## 1. Host health baseline

```bash
uptime; free -h; swapon --show
df -h; df -i
systemctl --failed --no-pager
systemctl list-timers --all --no-pager | head -40
ss -lntp
```

Thresholds to alert on (agree with user): disk >80% / inodes >80%, memory >90%,
load > CPU count, swap thrashing, failed units.

## 2. Service and container health

```bash
systemctl status <svc> --no-pager
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
docker inspect --format '{{.State.Health.Status}}' <container>
pm2 status
curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:<port>/health
```

Alert when a service is inactive/failed, a container is restarting or
unhealthy, or the health endpoint fails.

## 3. External availability and TLS

```bash
curl -sS -o /dev/null -w '%{http_code} %{time_total}\n' https://<host>/health
curl -sSI https://<host>
openssl s_client -connect <host>:443 -servername <host> </dev/null 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates -checkend 1209600
```

- External monitor (provider, Uptime Kuma on separate host, or HTTP monitor):
  1–5 min interval, alert on down/timeout and certificate expiry <14 days.
- Renewal check:
  ```bash
  certbot renew --dry-run
  docker compose logs traefik | tail -100     # ACME renewals
  ```

## 4. Logs

```bash
journalctl -p err -n 100 --no-pager
journalctl -u <svc> -n 100 --no-pager
journalctl --disk-usage
docker compose logs --tail=100
tail -n 100 /var/log/nginx/error.log 2>/dev/null || true
fail2ban-client status sshd
```

- Look for repeated crashes, OOM, auth failures, disk-full warnings, 5xx spikes.
- Set journald limits (`/etc/systemd/journald.conf.d/limits.conf`,
  `SystemMaxUse=200M`) and logrotate configs for app logs.
- Confirm no secrets in logs (redact and report kind/location only).

## 5. Lightweight uptime script (optional)

A root/deploy-owned script run by cron/timer can check:

- HTTP status of health URLs (`curl -fsS`),
- TLS expiry (`openssl x509 -checkend 1209600`),
- disk usage threshold (`df --output=pcent`),
- failed systemd units (`systemctl --failed --quiet`).

Write result to a log and trigger the user's alert channel. Keep tokens and
webhook URLs in a 0600 env file or vault, never in script arguments or cron
lines. Test by running manually before enabling the timer.

## 6. Optional agents/dashboards

- `node_exporter` bound `127.0.0.1:9100` or private network; scrape via
  Prometheus on a separate host or authenticated tunnel.
- Netdata/Prometheus/Grafana/Uptime Kuma: never expose unauthenticated; use
  auth + TLS + firewall allowlist.
- Prefer one clear alert path over many overlapping agents.

## 7. Update cadence

- [ ] OS security updates enabled (unattended-upgrades / dnf-automatic).
- [ ] Reboot planning with user; check `/var/run/reboot-required`.
- [ ] Docker image update schedule with pinned tags/digests + backup first.
- [ ] Certificate expiry monitored and renewal dry-run tested.
- [ ] Dependency/container scan scheduled (authorized local scope only).
- [ ] Backups verified after each update window.

## 8. Final checks

- [ ] Monitoring alerts reach the user's channel (tested).
- [ ] Only expected public ports; monitoring endpoints loopback/private or
      protected.
- [ ] Logs clean and rotates; disk headroom healthy.
- [ ] Runbook updated with alert destinations, backup locations, rollback and
      incident steps.
- [ ] Report any checks not run with the exact error.
