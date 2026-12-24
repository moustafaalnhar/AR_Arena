#!/usr/bin/env bash
# Sets up everything AR Arena needs on one Linux server (Ubuntu 22.04 or newer, Debian 12 or newer), as root:
#   bash setup.sh your.domain [port]        the port is 443 unless given; another one leaves room for other programs
# Accounts server, https with a free certificate, the relay for matches between mobile networks, and a daily backup.
# Run it again to update: accounts, keys and settings stay. It opens ports only if the ufw firewall is already on, and changes nothing about SSH.
set -euo pipefail; umask 022
say() { echo; echo "== $*"; }; stop() { echo; echo "STOPPED: $*"; exit 1; }
[ "$(id -u)" = 0 ] || stop "Run this as root."; command -v apt-get >/dev/null || stop "This script is for Ubuntu or Debian."
HOST=${1:-}; [[ "$HOST" =~ ^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$ ]] && [[ ! "$HOST" =~ ^[0-9.]+$ ]] || stop "Give your domain name, for example: bash setup.sh ararena.duckdns.org"
PORT=${2:-443}; [[ "$PORT" =~ ^[0-9]{2,5}$ ]] && [ "$PORT" -le 65535 ] && [[ ! " 22 80 3478 8787 " == *" $PORT "* ]] || stop "Port $PORT cannot be used. Choose another one, for example 8500."
URL=https://$HOST; [ "$PORT" = 443 ] || URL=$URL:$PORT
REPO=${REPO:-https://github.com/moustafaalnhar/AR_Arena.git}; APP=/opt/ararena; NODE=/opt/ararena-node; DATA=/var/lib/ararena; ENVF=/etc/ararena.env
export DEBIAN_FRONTEND=noninteractive

say "1/6 Tools"; apt-get update -qq; apt-get install -y -qq git curl ca-certificates openssl xz-utils iproute2 >/dev/null
IP=$(ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -1)
[[ " $(getent ahostsv4 "$HOST" | tr "\n" " ") " == *" $IP "* ]] || stop "$HOST does not point to this server ($IP). Put that address into DuckDNS, wait two minutes and run this again."

# Nothing that already runs here may be pushed aside. Port 80 is needed for the free certificate, whatever port the game uses.
busy() { ss -ltnpH "sport = :$1" 2>/dev/null | grep -v "\"$2" || true; }
for x in "80 caddy" "$PORT caddy" "8787 node"; do set -- $x; W=$(busy "$1" "$2"); [ -z "$W" ] || { echo "$W"; stop "Port $1 is already used by the program above. Nothing was changed. Send this to Claude."; }; done

say "2/6 Node"
case "$(uname -m)" in x86_64) ARCH=x64;; aarch64) ARCH=arm64;; *) stop "Unknown processor $(uname -m)";; esac
if ! "$NODE/bin/node" -e 'const [a,b]=process.versions.node.split(".");process.exit(a==22&&b>=16?0:1)' 2>/dev/null; then
  T=$(mktemp -d); DL=https://nodejs.org/dist/latest-v22.x; curl -fsSL "$DL/SHASUMS256.txt" -o "$T/sums"; F=$(grep -o -m1 "node-v22[0-9.]*-linux-$ARCH.tar.xz" "$T/sums"); curl -fsSL "$DL/$F" -o "$T/$F"
  (cd "$T" && grep " $F\$" sums | sha256sum -c --quiet) || stop "The Node download is damaged. Run this again."
  rm -rf "$NODE"; mkdir -p "$NODE"; tar -xJf "$T/$F" -C "$NODE" --strip-components=1; rm -rf "$T"
fi; "$NODE/bin/node" --version

say "3/6 The game server"
id ararena >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin ararena
install -d -o ararena -g ararena -m 750 "$DATA" "$DATA/backups"
if [ -d "$APP/.git" ]; then git -C "$APP" fetch -q --depth 1 origin main; git -C "$APP" reset -q --hard FETCH_HEAD; else rm -rf "$APP"; git clone -q --depth 1 "$REPO" "$APP"; fi
if [ ! -s "$ENVF" ]; then (umask 077; cat > "$ENVF" <<CONF
# Never change TICKET_SECRET on a running game, and never show it to anyone.
TICKET_SECRET=$(openssl rand -hex 32)
DB_FILE=$DATA/ararena.db
TRUST_PROXY=1
ALLOWED_ORIGINS=https://moustafaalnhar.github.io
# 1: friends who played before there was a server keep everything they have. Set it to 0 before the game is in the stores, or people could invent progress.
IMPORT_EARLY=1
CONF
); fi
sed -i '/^PUBLIC_URL=/d' "$ENVF"; echo "PUBLIC_URL=$URL" >> "$ENVF"; chmod 600 "$ENVF"
SAFE="User=ararena
Group=ararena
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
ReadWritePaths=$DATA"
cat > /etc/systemd/system/ararena.service <<CONF
[Unit]
Description=AR Arena accounts server
After=network-online.target
Wants=network-online.target
[Service]
ExecStart=$NODE/bin/node $APP/server/index.mjs
EnvironmentFile=$ENVF
Restart=always
RestartSec=3
MemoryMax=1G
$SAFE
[Install]
WantedBy=multi-user.target
CONF
cat > /etc/systemd/system/ararena-backup.service <<CONF
[Unit]
Description=AR Arena backup
[Service]
Type=oneshot
ExecStart=/bin/sh -c '$NODE/bin/node $APP/server/backup.mjs $DATA/ararena.db $DATA/backups/\$\$(date +%%F-%%H%%M).db && find $DATA/backups -name "*.db" -mtime +14 -delete'
$SAFE
CONF
cat > /etc/systemd/system/ararena-backup.timer <<CONF
[Unit]
Description=AR Arena backup every day
[Timer]
OnCalendar=*-*-* 03:20
Persistent=true
[Install]
WantedBy=timers.target
CONF
systemctl daemon-reload; systemctl enable -q ararena ararena-backup.timer; systemctl restart ararena; systemctl start ararena-backup.timer
for i in $(seq 1 20); do curl -fs http://127.0.0.1:8787/healthz >/dev/null && break; sleep 1; [ "$i" = 20 ] && { journalctl -u ararena -n 20 --no-pager; stop "The game server did not start. Send these lines to Claude."; }; done; echo "running"

say "4/6 Secure connection (https)"
if ! command -v caddy >/dev/null; then
  apt-get install -y -qq caddy >/dev/null 2>&1 || { apt-get install -y -qq gnupg debian-keyring debian-archive-keyring apt-transport-https >/dev/null; curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg; curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list; apt-get update -qq; apt-get install -y -qq caddy >/dev/null; }
fi
C=/etc/caddy/Caddyfile; mkdir -p /etc/caddy; TLS=; [ "$PORT" = 443 ] || [[ "$HOST" == *.localhost ]] || TLS=$'\ttls {\n\t\tissuer acme {\n\t\t\tdisable_tlsalpn_challenge\n\t\t}\n\t}\n'
printf '# AR Arena, written by server/setup.sh\n%s:%s {\n%s\treverse_proxy 127.0.0.1:8787\n}\n' "$HOST" "$PORT" "$TLS" > /etc/caddy/ararena.caddy
# Other sites in this file stay. Only the example page that comes with Caddy is replaced.
if ! grep -q "import /etc/caddy/ararena.caddy" "$C" 2>/dev/null; then [ -f "$C" ] && cp "$C" "$C.before-ararena"; if [ ! -s "$C" ] || grep -q "The Caddyfile is an easy way" "$C" || head -1 "$C" | grep -q "^# AR Arena"; then echo "import /etc/caddy/ararena.caddy" > "$C"; else printf '\nimport /etc/caddy/ararena.caddy\n' >> "$C"; fi; fi
chmod 644 /etc/caddy/ararena.caddy "$C"
caddy validate --config "$C" --adapter caddyfile >/dev/null 2>&1 || stop "The web server settings are wrong. Send this to Claude."
if command -v ufw >/dev/null && [[ "$(ufw status)" == *"Status: active"* ]]; then ufw allow 80/tcp >/dev/null; ufw allow "$PORT/tcp" >/dev/null; fi
systemctl enable -q caddy; systemctl restart caddy

say "5/6 Relay for mobile networks"; bash "$APP/server/relay-setup.sh" "$HOST" > /tmp/ararena-relay.txt 2>&1 || { cat /tmp/ararena-relay.txt; stop "The relay did not start."; }
RELAY=$(grep '^RELAY ' /tmp/ararena-relay.txt); rm -f /tmp/ararena-relay.txt; echo "running"

say "6/6 Checking https from outside"
OK=; for i in $(seq 1 30); do curl -fs "$URL/healthz" >/dev/null 2>&1 && { OK=1; break; }; sleep 4; done
[ -n "$OK" ] || { journalctl -u caddy -n 15 --no-pager | cut -c1-300; stop "https does not answer yet. If Contabo has a firewall switched on, open ports 80 and $PORT there, then run this again."; }

echo; echo "ALL DONE. Copy these two lines and send them to Claude:"; echo; echo "SERVER $URL"; echo "$RELAY"; echo
