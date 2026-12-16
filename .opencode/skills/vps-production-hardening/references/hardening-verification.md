# Hardening Verification

Run after every change, from a fresh SSH session where applicable. Record
command + output in the report (redact secrets).

## Access

```bash
ssh -o PreferredAuthentications=publickey deploy@HOST 'id; sudo -l'
# Expect password/root login to fail; verify from a fresh session, not the open one.
ssh -o PubkeyAuthentication=no -o PreferredAuthentications=password root@HOST true
```

## sshd

```bash
sshd -t
sshd -T | grep -E 'permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyauthentication|maxauthtries|logingracetime|x11forwarding|allowagentforwarding|allowtcpforwarding'
```

## Firewall and ports

```bash
ufw status verbose                 # Debian/Ubuntu
nft list ruleset                   # nftables
firewall-cmd --list-all            # RHEL family
ss -lntp                           # only expected listeners
docker ps --format '{{.Names}} {{.Ports}}' 2>/dev/null || true
```

Expect loopback binds for internal services and no `0.0.0.0` database/cache
ports.

## fail2ban

```bash
fail2ban-client -t
fail2ban-client status
fail2ban-client status sshd
journalctl -u fail2ban -n 50 --no-pager
```

## sysctl and system

```bash
sysctl kernel.randomize_va_space net.ipv4.conf.all.rp_filter net.ipv4.tcp_syncookies \
  kernel.dmesg_restrict kernel.kptr_restrict net.ipv4.ip_forward
timedatectl
swapon --show
df -h; free -h
systemctl --failed --no-pager
grep -R "world-writable" /dev/null 2>/dev/null || true
```

Check `ip_forward` stays `1` when Docker/routing is in use.

## Updates, logs, extras

```bash
systemctl status unattended-upgrades --no-pager   # or dnf-automatic
journalctl -u ssh -n 50 --no-pager
journalctl --disk-usage
ls /etc/logrotate.d/
getenforce 2>/dev/null || sestatus 2>/dev/null || true   # RHEL family
aa-status 2>/dev/null || true
```

## Final report checklist

- [ ] Authorization, host and SSH alias recorded.
- [ ] Preflight inventory captured.
- [ ] Backups created and paths listed.
- [ ] `sshd -t` passed; new login proven from a fresh session.
- [ ] Second session kept open until verified.
- [ ] Firewall rule for SSH existed before enable/reload.
- [ ] Only expected ports listening (loopback for internal).
- [ ] fail2ban, sysctl, time sync, updates confirmed.
- [ ] Rollback commands documented.
