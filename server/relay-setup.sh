#!/usr/bin/env bash
# Sets up the relay that lets phones on different mobile networks play together (coturn, a TURN server). Ubuntu or Debian, as root:
#   bash relay-setup.sh [your.domain]
# It can be run again: the word stays the same. It opens only the relay's own ports, and only if the ufw firewall is already on. It changes nothing about SSH.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run this as root."; exit 1; }
command -v apt-get >/dev/null || { echo "This script is for Ubuntu or Debian."; exit 1; }
IP=$(ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -1); HOST=${1:-$IP}
[[ "$HOST" =~ ^[A-Za-z0-9.-]+$ ]] || { echo "That is not a domain name: $HOST"; exit 1; }
if [ "$HOST" != "$IP" ] && [[ " $(getent ahostsv4 "$HOST" | tr "\n" " ") " != *" $IP "* ]]; then echo "Warning: $HOST does not point to $IP yet. Correct that, or phones will not find the relay."; fi

export DEBIAN_FRONTEND=noninteractive; if [ -f /etc/turnserver.conf ] && ! grep -q "^realm=ararena" /etc/turnserver.conf && command -v turnserver >/dev/null && ss -lunpH "sport = :3478" | grep -q turnserver; then echo "Another program on this server already uses a relay on port 3478. It was not touched. Send this to Claude."; exit 1; fi
command -v turnserver >/dev/null && command -v openssl >/dev/null || { apt-get update -qq || true; apt-get install -y -qq --no-upgrade coturn openssl >/dev/null; }
KEEP=/etc/ararena-relay.key; [ -s "$KEEP" ] || (umask 077; openssl rand -hex 16 > "$KEEP"); WORD=$(cat "$KEEP")

[ -f /etc/turnserver.conf ] && [ ! -f /etc/turnserver.conf.before-ararena ] && cp /etc/turnserver.conf /etc/turnserver.conf.before-ararena
cat > /etc/turnserver.conf <<CONF
listening-port=3478
listening-ip=$IP
relay-ip=$IP
min-port=49160
max-port=49960
realm=ararena
fingerprint
lt-cred-mech
user=ararena:$WORD
# The word is inside the app, so anyone can read it. These lines keep it harmless: little traffic each, and no way into private networks or this machine.
user-quota=400
total-quota=400
max-bps=64000
stale-nonce=600
no-multicast-peers
no-cli
no-tcp-relay
no-tls
no-dtls
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.0.0.0-192.0.0.255
denied-peer-ip=192.168.0.0-192.168.255.255
denied-peer-ip=198.18.0.0-198.19.255.255
denied-peer-ip=240.0.0.0-255.255.255.255
allowed-peer-ip=$IP
syslog
CONF
chown root:turnserver /etc/turnserver.conf 2>/dev/null || true; chmod 640 /etc/turnserver.conf
[ -f /etc/default/coturn ] && { sed -i '/TURNSERVER_ENABLED/d' /etc/default/coturn; echo TURNSERVER_ENABLED=1 >> /etc/default/coturn; }

if command -v ufw >/dev/null && [[ "$(ufw status)" == *"Status: active"* ]]; then ufw allow 3478/tcp >/dev/null; ufw allow 3478/udp >/dev/null; ufw allow 49160:49960/udp >/dev/null; fi
systemctl enable coturn >/dev/null 2>&1 || true; systemctl restart coturn; sleep 2
if systemctl is-active -q coturn; then echo; echo "The relay is running."; else echo "The relay did not start. Send this to Claude:"; journalctl -u coturn -n 20 --no-pager; exit 1; fi
echo "Copy this one line and send it to Claude:"; echo
echo "RELAY $HOST $WORD"; echo
