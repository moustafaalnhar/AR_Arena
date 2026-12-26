#!/usr/bin/env bash
# Switches payments through Wayl on and off. On the server, as root:
#   ararena-pay          asks for the key and starts with test payments, which cost nothing and work only for the player you name
#   ararena-pay live     real payments, for everybody
#   ararena-pay off      closes the shop. What players already bought stays theirs
#   ararena-pay list     the latest payments
set -euo pipefail; ENVF=${ENVF:-/etc/ararena.env}; TTY=${TTY:-/dev/tty}; APP=${APP:-/opt/ararena}; NODE=${NODE:-/opt/ararena-node/bin/node}
stop() { echo; echo "STOPPED: $*"; exit 1; }
[ "$(id -u)" = 0 ] || stop "Run this as root."; [ -s "$ENVF" ] || stop "The game server is not set up yet. Run setup.sh first."
get() { sed -n "s/^$1=//p" "$ENVF" | tail -1; }
put() { local t; t=$(mktemp "$ENVF.XXXX"); chmod 600 "$t"; { grep -v "^$1=" "$ENVF" || true; [ -z "$2" ] || printf '%s=%s\n' "$1" "$2"; } > "$t"; mv "$t" "$ENVF"; }
restart() { systemctl restart ararena; sleep 3; systemctl is-active -q ararena || { journalctl -u ararena -n 15 --no-pager | cut -c1-300; stop "The game server did not start. Send these lines to Claude. They contain no key."; }; }
# The key goes to curl through a pipe, so that no other user of this machine sees it in the list of programs.
valid() { [ "$(printf 'header = "X-WAYL-AUTHENTICATION: %s"\n' "$1" | curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -K - "${WAYL_HOST:-https://api.thewayl.com}/api/v1/verify-auth-key" || true)" = 200 ]; }
KEY=$(get WAYL_KEY)
case "${1:-test}" in
  list) exec "$NODE" "$APP/server/payments.mjs" "$(get DB_FILE)";;
  off) put WAYL_KEY ""; put WAYL_ENV ""; put WAYL_TESTERS ""; restart; echo "The shop is closed and the key was removed from this server.";;
  live)
    [ -n "$KEY" ] || stop "First run: ararena-pay"; valid "$KEY" || stop "Wayl does not accept the key. Run: ararena-pay"
    echo "From now on players pay real money, and test purchases are taken back."; read -rp "Type yes to continue: " A < "$TTY"; [ "$A" = yes ] || stop "Nothing was changed."
    put WAYL_ENV live; put WAYL_TESTERS ""; restart; echo; echo "DONE. The shop is open for everybody.";;
  test)
    echo "Paste your Wayl API key and press Enter. Nothing shows while you paste, that is normal."; [ -z "$KEY" ] || echo "(Just press Enter to keep the key that is already here.)"
    read -rsp "Key: " K < "$TTY"; echo; K=$(tr -d '[:space:]' <<< "$K"); K=${K:-$KEY}; [[ "$K" =~ ^[A-Za-z0-9._~+/=:-]{8,2000}$ ]] || stop "That does not look like a key. Run this again."
    valid "$K" || stop "Wayl did not accept this key. Copy it again from your Wayl dashboard and run this again."
    echo "Wayl accepts the key."; read -rp "Your username in the game (only this player can make test payments): " U < "$TTY"; U=$(tr -d '\r\n,' <<< "$U"); [ -n "$U" ] || stop "A username is needed. Create an account in the game first."
    put WAYL_KEY "$K"; put WAYL_ENV test; put WAYL_TESTERS "$U"; restart; echo; echo "DONE. Close the game and open it again as $U, then buy something in the Store. No real money is used."; echo "When it works, run: ararena-pay live";;
  *) stop "Use: ararena-pay, ararena-pay live, ararena-pay off or ararena-pay list";;
esac
