# SSH and Firewall Checklist

Run read-only items first. Keep a second SSH session open throughout.

## Preflight

```bash
cat /etc/os-release
uname -r
ps -p 1 -o comm=
ss -lntp
systemctl --failed --no-pager
sshd -T | grep -E 'permitrootlogin|passwordauthentication|pubkeyauthentication|kbdinteractive|port'
ufw status verbose 2>/dev/null || nft list ruleset 2>/dev/null || firewall-cmd --list-all 2>/dev/null
getent group sudo
id deploy 2>/dev/null || true
ls -la /etc/ssh/sshd_config.d/ 2>/dev/null || true
```

## Backup

```bash
ts=$(date +%Y%m%d-%H%M%S)
mkdir -p /root/backups/$ts
cp -a /etc/ssh /root/backups/$ts/ssh
cp -a /etc/fail2ban /root/backups/$ts/fail2ban 2>/dev/null || true
cp -a /etc/sysctl.d /root/backups/$ts/sysctl.d 2>/dev/null || true
```

## Deploy user and key

```bash
adduser --disabled-password --gecos "" deploy     # Ubuntu/Debian
usermod -aG sudo deploy                            # RHEL: wheel
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
# Append the PUBLIC key only; never paste private keys.
install -m 600 -o deploy -g deploy /dev/stdin /home/deploy/.ssh/authorized_keys <<'KEY'
ssh-ed25519 <PUBLIC_KEY>
KEY
ssh-keygen -lf /home/deploy/.ssh/authorized_keys
```

## SSH drop-in

`/etc/ssh/sshd_config.d/99-hardening.conf`:

```text
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
MaxAuthTries 4
LoginGraceTime 30
ClientAliveInterval 300
ClientAliveCountMax 2
X11Forwarding no
AllowAgentForwarding no
AllowTcpForwarding no
PermitEmptyPasswords no
```

Validate and reload:

```bash
sshd -t
sshd -T | grep -E 'permitrootlogin|passwordauthentication|pubkeyauthentication|kbdinteractive'
systemctl reload ssh     # RHEL: systemctl reload sshd
```

Only apply `PasswordAuthentication no` and `PermitRootLogin no` after key login
works. Verify in a NEW terminal:

```bash
ssh -o PreferredAuthentications=publickey deploy@HOST 'whoami && sudo -n true || true'
```

## Firewall ordering

1. Allow SSH.
2. Allow HTTP/HTTPS only if a web endpoint exists.
3. Enable/default-deny or reload.
4. Test a new SSH session.

UFW (Debian/Ubuntu):

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw default deny incoming
ufw default allow outgoing
ufw enable
ufw status verbose
```

nftables: edit `/etc/nftables.conf`, then `nft -c -f /etc/nftables.conf` and
`systemctl reload nftables`.

firewalld (RHEL family):

```bash
firewall-cmd --permanent --add-service=ssh
firewall-cmd --permanent --add-service=http
firewall-cmd --permanent --add-service=https
firewall-cmd --reload
firewall-cmd --list-all
```

Changing SSH port: update UFW/nftables/firewalld rule and the provider
firewall/security group first, edit `Port` in sshd, `sshd -t`, reload, then test
a fresh connection.

## fail2ban

```bash
fail2ban-client -t
systemctl restart fail2ban
fail2ban-client status sshd
```

## Rollback

```bash
cp -a /root/backups/<ts>/ssh/sshd_config /etc/ssh/sshd_config
systemctl reload ssh
ufw disable    # only with a second session open; prefer restoring prior rules
```
