# Backup and Restore Runbook

Keep a second SSH session open for restore work. Never print secrets or
repository passwords. Use `chmod 600` env files or the OCM secrets vault.

## 1. Preflight

```bash
df -h; df -i; free -h
systemctl list-timers --all --no-pager | head -40
crontab -l 2>/dev/null || true
ls -la /var/backups /root/backups 2>/dev/null || true
docker ps --format '{{.Names}} {{.Image}} {{.Status}}'
docker volume ls
```

## 2. What to back up

- App releases/code, proxy configs (`/etc/nginx`, Traefik static/dynamic),
  systemd units, PM2 ecosystem, compose files.
- Env/secrets — **encrypted**, mode 600, keys stored separately.
- Databases: consistent logical dumps (see below).
- Docker named volumes.
- Traefik/ACME `acme.json` (mode 600; never cat it).
- Firewall rules, crontab/timers.

Staging layout:

```bash
TS=$(date +%Y%m%d-%H%M%S)
install -d -m 700 /var/backups/staging/$TS
```

### PostgreSQL

```bash
sudo -u postgres pg_dump -Fc <db> > /var/backups/staging/$TS/db.dump
# Roles (optional): sudo -u postgres pg_dumpall --roles-only > .../roles.sql
```

### MySQL/MariaDB

```bash
mysqldump --single-transaction --routines --triggers <db> \
  > /var/backups/staging/$TS/db.sql
# Credentials via a 0600 defaults-extra-file, never on the CLI.
```

### SQLite

```bash
sqlite3 /srv/app/data/app.sqlite ".backup '/var/backups/staging/$TS/app.sqlite'"
```

### Docker named volume

```bash
docker run --rm \
  -v <volume>:/data:ro \
  -v /var/backups/staging/$TS:/backup \
  alpine:3.20 tar czf /backup/<volume>.tgz -C /data .
```

### Configs

```bash
tar czf /var/backups/staging/$TS/configs.tgz \
  /etc/nginx /etc/systemd/system /etc/cron.d 2>/dev/null || true
# Include Traefik dirs/compose files under /srv/<app> as needed.
```

### Encrypted offsite (restic example)

```bash
# Restic repository password comes from an env file or prompt, not the command line:
#   export RESTIC_REPOSITORY=...   (from a 0600 env file/vault)
#   restic init
restic backup /var/backups/staging/$TS /srv/<app>/docker-compose.yml /srv/<app>/ecosystem.config.cjs
restic forget --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune
restic snapshots
```

Alternative tools: `borg` (encrypted dedup), `rsync -a` to a separate backup
host, `rclone` to object storage with server-side encryption. Confirm retention
policy before pruning/deleting.

## 3. Scheduling

Prefer a root-owned script plus systemd timer (or `/etc/cron.d/vps-backup` mode
600). Example timer:

```ini
# /etc/systemd/system/vps-backup.timer
[Unit]
Description=Nightly VPS backup

[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true

[Install]
WantedBy=timers.target
```

```bash
systemctl daemon-reload
systemctl enable --now vps-backup.timer
systemctl list-timers vps-backup.timer
journalctl -u vps-backup.service -n 50 --no-pager
```

Alert on failed jobs and stale backup timestamps.

## 4. Restore drill (staging only)

1. Choose a snapshot and **restore into a temporary path/database**, never over
   production.
2. Verify checksums / archive integrity (`tar tzf`, restic `check`).
3. Restore DB into a temp DB, run sanity queries and app-level tests.
4. Start app against restored data in a temporary directory/port if possible;
   check health endpoint and logs.
5. Record time taken (RTO), data loss window (RPO), and result.

### PostgreSQL restore

```bash
createdb <temp_db>
pg_restore --clean --if-exists -d <temp_db> /var/backups/staging/$TS/db.dump
```

### MySQL restore

```bash
mysql <temp_db> < /var/backups/staging/$TS/db.sql
```

### SQLite restore

```bash
sqlite3 /tmp/restored.sqlite ".restore '/var/backups/staging/$TS/app.sqlite'"
sqlite3 /tmp/restored.sqlite "PRAGMA integrity_check;"
```

### Volume restore

```bash
docker run --rm -v <temp_volume>:/data \
  -v /var/backups/staging/$TS:/backup \
  alpine:3.20 tar xzf /backup/<volume>.tgz -C /data
```

## 5. Production restore (only with explicit approval)

1. Notify/confirm maintenance window with the user.
2. Take a fresh backup of the current state first.
3. Stop the dependent service(s) cleanly.
4. Restore, fix ownership/permissions, start, verify health and logs.
5. Keep old data until verification passes; document rollback.

## 6. Verification and report

- [ ] Backup job ran without errors; log output checked.
- [ ] Offsite copy exists and is encrypted; key stored separately.
- [ ] Restore drill executed into a temp location and passed.
- [ ] RPO/RTO recorded; retention and alerting confirmed.
- [ ] Report includes exact commands, outputs (redacted), locations, schedule,
      restore result and risks.
