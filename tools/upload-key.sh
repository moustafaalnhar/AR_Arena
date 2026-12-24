#!/bin/bash
# Makes the key that signs the versions for Google Play. Run it once, on a machine of your own:  bash upload-key.sh
# It prints two values for GitHub (Settings > Secrets and variables > Actions). Never send them to anyone and never put them in a chat.
set -eu; umask 077
D=${1:-$HOME/ararenas-key}; [ ! -e "$D/upload.p12" ] || { echo "There is already a key in $D. Google knows only that one, so nothing was changed."; exit 1; }
command -v openssl >/dev/null || { echo "openssl is missing: apt install openssl"; exit 1; }
mkdir -p "$D"; P=$(openssl rand -hex 20)
openssl req -x509 -newkey rsa:2048 -sha256 -nodes -days 10950 -subj "/CN=AR Arenas" -keyout "$D/k.pem" -out "$D/upload-certificate.pem" 2>/dev/null
PW="$P" openssl pkcs12 -export -name upload -inkey "$D/k.pem" -in "$D/upload-certificate.pem" -out "$D/upload.p12" -passout env:PW
rm -f "$D/k.pem"; printf '%s' "$P" > "$D/password.txt"
cat <<T

The key is ready. Keep a copy of the folder $D somewhere safe, but not on GitHub.

In GitHub open  Settings > Secrets and variables > Actions > New repository secret  and add these two:

Name:   PLAY_KEY_PASSWORD
Secret: $P

Name:   PLAY_KEY
Secret: (one long line, copy all of it)
$(base64 < "$D/upload.p12" | tr -d '\n')

T
