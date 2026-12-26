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

say "1/6 Tools"
# Only what is missing. Programs that are already here are not updated, other things may depend on them.
NEED=(); for x in git:git curl:curl openssl:openssl xz:xz-utils ss:iproute2; do command -v "${x%%:*}" >/dev/null || NEED+=("${x#*:}"); done; [ -e /etc/ssl/certs/ca-certificates.crt ] || NEED+=(ca-certificates)
if [ ${#NEED[@]} -gt 0 ]; then apt-get update -qq || true; apt-get install -y -qq --no-upgrade "${NEED[@]}" >/dev/null; fi
IP=$(ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -1)
# Nothing that already runs here may be pushed aside.
busy() { ss -ltnpH "sport = :$1" 2>/dev/null | grep -v "\"$2" || true; }
who() { sed -n 's/.*users:(("\([^"]*\)".*/\1/p' <<< "$1" | head -1; }
OTHER=$(busy 80 caddy)$(busy 443 caddy); SHARED=; [ -z "$OTHER" ] || SHARED=1
if [ -n "$SHARED" ]; then
  echo "$(who "$OTHER") already runs a website here. It stays exactly as it is; the game gets port $PORT for itself."; [ "$PORT" != 443 ] || stop "Give another port, for example: bash setup.sh $HOST 8500"
  [[ "$HOST" == *.duckdns.org ]] || stop "On a server that already has a website this script works with a duckdns.org name."
  TOK=/etc/ararena-duckdns.token; if [ ! -s "$TOK" ]; then echo; echo "Open duckdns.org. Your token stands at the top of the page. Paste it here and press Enter."; echo "Nothing shows while you paste, that is normal. It stays on this server."; read -rsp "Token: " T0 < "${TTY:-/dev/tty}"; echo; T0=$(tr -d '[:space:]' <<< "$T0"); [[ "$T0" =~ ^[0-9a-fA-F-]{36}$ ]] || stop "That does not look like a DuckDNS token. It has 36 characters. Run this again."; (umask 077; echo "$T0" > "$TOK"); fi
  # This also points the name at this server. The token travels through a pipe, so that no other user of this machine sees it in the list of programs.
  A=$(printf 'url = "https://www.duckdns.org/update?domains=%s&token=%s&ip=%s"\n' "${HOST%.duckdns.org}" "$(cat "$TOK")" "$IP" | curl -fsS --max-time 30 --retry 6 --retry-delay 5 -K -) || stop "duckdns.org does not answer. Try again in a few minutes."
  [ "$A" = OK ] || { rm -f "$TOK"; stop "DuckDNS refused: $HOST is not a name in your DuckDNS account, or the token is wrong. Add the name on duckdns.org and run this again."; }
  for i in $(seq 1 24); do [[ " $(getent ahostsv4 "$HOST" | tr "\n" " ") " == *" $IP "* ]] && break; sleep 5; done
fi
[[ " $(getent ahostsv4 "$HOST" | tr "\n" " ") " == *" $IP "* ]] || stop "$HOST does not point to this server ($IP). Put that address into DuckDNS, wait two minutes and run this again."

INNER=8787; OURS=caddy; [ -z "$SHARED" ] || { INNER=$PORT; OURS=node; }
for x in "$PORT $OURS" "$INNER node"; do set -- $x; W=$(busy "$1" "$2"); [ -z "$W" ] || { echo "$W"; stop "Port $1 is already used by the program above. Nothing was changed. Send this to Claude."; }; done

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
ALLOWED_ORIGINS=https://moustafaalnhar.github.io
CONF
); fi
# IMPORT_EARLY let the first testers bring their progress from before there was a server. That time is over: with it anyone could invent level 40 and 25,000 LP.
sed -i -E '/^(PUBLIC_URL|TRUST_PROXY|HOST|PORT|TLS_CERT|TLS_KEY|IMPORT_EARLY)=/d; /^# 1: friends who played/d' "$ENVF"; echo "PUBLIC_URL=$URL" >> "$ENVF"; chmod 600 "$ENVF"
if [ -n "$SHARED" ]; then printf 'HOST=0.0.0.0\nPORT=%s\nTRUST_PROXY=0\nTLS_CERT=%s/tls/cert.pem\nTLS_KEY=%s/tls/key.pem\n' "$PORT" "$DATA" "$DATA" >> "$ENVF"; else echo "TRUST_PROXY=1" >> "$ENVF"; fi
if [ -n "$SHARED" ]; then
  # The certificate is proven through DuckDNS, so ports 80 and 443 are not touched. acme.sh is fixed to a version that was read before.
  AC=/opt/ararena-acme; REV=${ACME_REV:-b97f768379c96213161ff2f8d2ae8a67dbf0411b}; [ "$(git -C "$AC" rev-parse HEAD 2>/dev/null)" = "$REV" ] || { rm -rf "$AC"; git clone -q "${ACME_REPO:-https://github.com/acmesh-official/acme.sh.git}" "$AC"; git -C "$AC" -c advice.detachedHead=false checkout -q "$REV"; }
  install -d -m 700 /etc/ararena-acme; install -d -o ararena -g ararena -m 750 "$DATA/tls"
  cat > /usr/local/sbin/ararena-cert <<CONF
#!/bin/sh
# Gets or renews the certificate of the game, by server/setup.sh
export DuckDNS_Token=\$(cat $TOK); A="$AC/acme.sh --home /etc/ararena-acme --server ${ACME_SERVER:-letsencrypt}"
\$A --issue --dns dns_duckdns -d $HOST --keylength ec-384; R=\$?; [ \$R = 0 ] || [ \$R = 2 ] || exit \$R
\$A --install-cert -d $HOST --ecc --fullchain-file $DATA/tls/cert.new --key-file $DATA/tls/key.new || exit 1
chown ararena:ararena $DATA/tls/cert.new $DATA/tls/key.new; chmod 600 $DATA/tls/cert.new $DATA/tls/key.new
if cmp -s $DATA/tls/cert.new $DATA/tls/cert.pem; then rm -f $DATA/tls/cert.new $DATA/tls/key.new; else mv $DATA/tls/key.new $DATA/tls/key.pem; mv $DATA/tls/cert.new $DATA/tls/cert.pem; systemctl try-restart ararena 2>/dev/null || true; fi
exit 0
CONF
  chmod 700 /usr/local/sbin/ararena-cert; echo "Getting the certificate, this takes one or two minutes"
  /usr/local/sbin/ararena-cert > /var/log/ararena-cert.log 2>&1 || { tail -15 /var/log/ararena-cert.log | cut -c1-300; stop "No certificate. Send the lines above to Claude."; }
  printf '[Unit]\nDescription=AR Arena certificate\n[Service]\nType=oneshot\nExecStart=/usr/local/sbin/ararena-cert\n' > /etc/systemd/system/ararena-cert.service
  printf '[Unit]\nDescription=AR Arena certificate, looked at every day\n[Timer]\nOnCalendar=*-*-* 04:10\nRandomizedDelaySec=1h\nPersistent=true\n[Install]\nWantedBy=timers.target\n' > /etc/systemd/system/ararena-cert.timer
fi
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
printf '#!/bin/sh\nexec %s/bin/node %s/server/errors.mjs %s/ararena.db\n' "$NODE" "$APP" "$DATA" > /usr/local/bin/ararena-errors; chmod 755 /usr/local/bin/ararena-errors
printf '#!/bin/sh\nexec bash %s/server/pay-setup.sh "$@"\n' "$APP" > /usr/local/bin/ararena-pay; chmod 755 /usr/local/bin/ararena-pay
systemctl daemon-reload; systemctl enable -q ararena ararena-backup.timer; systemctl restart ararena; systemctl start ararena-backup.timer
[ -z "$SHARED" ] || { systemctl enable -q ararena-cert.timer; systemctl start ararena-cert.timer; }
LOCAL=(http://127.0.0.1:8787/healthz); [ -z "$SHARED" ] || LOCAL=(--resolve "$HOST:$PORT:127.0.0.1" "$URL/healthz")
for i in $(seq 1 20); do curl -fs "${LOCAL[@]}" >/dev/null && break; sleep 1; [ "$i" = 20 ] && { journalctl -u ararena -n 20 --no-pager; stop "The game server did not start. Send these lines to Claude."; }; done; echo "running"

say "4/6 Secure connection (https)"
if [ -n "$SHARED" ]; then echo "ready, on port $PORT"
else
if ! command -v caddy >/dev/null; then
  apt-get install -y -qq caddy >/dev/null 2>&1 || { apt-get install -y -qq gnupg debian-keyring debian-archive-keyring apt-transport-https >/dev/null; curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg; curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list; apt-get update -qq; apt-get install -y -qq caddy >/dev/null; }
fi
C=/etc/caddy/Caddyfile; mkdir -p /etc/caddy; TLS=; [ "$PORT" = 443 ] || [[ "$HOST" == *.localhost ]] || TLS=$'\ttls {\n\t\tissuer acme {\n\t\t\tdisable_tlsalpn_challenge\n\t\t}\n\t}\n'
printf '# AR Arena, written by server/setup.sh\n%s:%s {\n%s\treverse_proxy 127.0.0.1:8787\n}\n' "$HOST" "$PORT" "$TLS" > /etc/caddy/ararena.caddy
# Other sites in this file stay. Only the example page that comes with Caddy is replaced.
if ! grep -q "import /etc/caddy/ararena.caddy" "$C" 2>/dev/null; then [ -f "$C" ] && cp "$C" "$C.before-ararena"; if [ ! -s "$C" ] || grep -q "The Caddyfile is an easy way" "$C" || head -1 "$C" | grep -q "^# AR Arena"; then echo "import /etc/caddy/ararena.caddy" > "$C"; else printf '\nimport /etc/caddy/ararena.caddy\n' >> "$C"; fi; fi
chmod 644 /etc/caddy/ararena.caddy "$C"
caddy validate --config "$C" --adapter caddyfile >/dev/null 2>&1 || stop "The web server settings are wrong. Send this to Claude."
systemctl enable -q caddy; systemctl restart caddy
fi
if command -v ufw >/dev/null && [[ "$(ufw status)" == *"Status: active"* ]]; then [ -n "$SHARED" ] || ufw allow 80/tcp >/dev/null; ufw allow "$PORT/tcp" >/dev/null; fi

say "5/6 Relay for mobile networks"; bash "$APP/server/relay-setup.sh" "$HOST" > /tmp/ararena-relay.txt 2>&1 || { cat /tmp/ararena-relay.txt; stop "The relay did not start."; }
RELAY=$(grep '^RELAY ' /tmp/ararena-relay.txt); rm -f /tmp/ararena-relay.txt; echo "running"

say "6/6 Checking https from outside"
OK=; for i in $(seq 1 30); do curl -fs "$URL/healthz" >/dev/null 2>&1 && { OK=1; break; }; sleep 4; done
[ -n "$OK" ] || { journalctl -u ararena -u caddy -n 15 --no-pager | cut -c1-300; stop "https does not answer yet. If Contabo has a firewall switched on, open port $PORT there (and 80 when no website runs here), then run this again."; }

echo; echo "ALL DONE. Copy these two lines and send them to Claude:"; echo; echo "SERVER $URL"; echo "$RELAY"; echo
