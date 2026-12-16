# systemd Service Template

Path: `/etc/systemd/system/app.service` (replace `app`, paths and user).

```ini
[Unit]
Description=App production service
Documentation=https://example.com/docs
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=deploy
Group=deploy
WorkingDirectory=/srv/app/current
Environment=NODE_ENV=production
EnvironmentFile=/etc/app/app.env
ExecStart=/usr/bin/node /srv/app/current/dist/server.js
Restart=on-failure
RestartSec=5
TimeoutStopSec=30
KillSignal=SIGTERM
KillMode=mixed
StandardOutput=journal
StandardError=journal

# Hardening
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/srv/app/data /var/log/app
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
LockPersonality=true
MemoryDenyWriteExecute=false
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
CapabilityBoundingSet=
AmbientCapabilities=
# Resource limits (optional)
# MemoryMax=512M
# CPUQuota=100%
# TasksMax=256
# Hardening note:
# - ProtectHome=true hides /home; only enable if the app lives under /srv or
#   /opt. If the app is under /home/deploy, set ProtectHome=false.
# - MemoryDenyWriteExecute can break V8/JIT; leave false for Node.

[Install]
WantedBy=multi-user.target
```

## Commands

```bash
systemd-analyze verify /etc/systemd/system/app.service
systemctl daemon-reload
systemctl cat app.service
systemctl enable --now app.service
systemctl status app.service --no-pager
journalctl -u app.service -n 100 --no-pager
systemctl restart app.service
```

## Env file

```bash
install -d -m 750 -o deploy -g deploy /etc/app
install -m 600 -o deploy -g deploy /dev/null /etc/app/app.env
# Populate via editor or stdin; never echo values into shell history.
```

## Rollback

Restore the timestamped unit backup, run `systemctl daemon-reload`, restart,
verify status and logs. Keep the previous release directory for symlink flip.
