#!/usr/bin/env bash
# Vin Bot on an Android phone (Termux). Run in Termux:
#   curl -fsSL https://raw.githubusercontent.com/adobe4/Knightbot-MD/main/scripts/termux.sh | bash
# Run it again any time to update and restart the bot. Your settings are kept.
set -e
DIR="$HOME/vin-bot"
REPO="https://github.com/adobe4/Knightbot-MD"

echo "== Vin Bot: installing tools (a few minutes the first time) =="
pkg update -y >/dev/null 2>&1 || true
pkg install -y nodejs-lts git ffmpeg imagemagick libwebp >/dev/null

if [ -d "$DIR/.git" ]; then
  echo "== Updating Vin Bot =="
  git -C "$DIR" pull --ff-only
else
  echo "== Downloading Vin Bot =="
  git clone --depth 1 "$REPO" "$DIR"
fi
cd "$DIR"

echo "== Installing packages =="
# sharp (stickers from images) usually can't build on Android; the bot runs without it.
npm install --omit=dev --omit=optional --legacy-peer-deps --no-audit --no-fund >/dev/null 2>&1 \
  || npm install --omit=dev --omit=optional --legacy-peer-deps --no-audit --no-fund

if [ ! -f .env ]; then
  echo
  echo "== Setup (only once) =="
  exec 3</dev/tty
  read -r -u 3 -p "Your WhatsApp number (e.g. 255712345678): " NUM
  echo "Paste your SESSION_ID from vin-bot.vercel.app/#/pair (starts with VINBOT~),"
  read -r -u 3 -p "or press Enter to pair with a code instead: " SID
  TOKEN=$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')
  {
    echo "OWNER_NUMBER=$NUM"
    echo "API_TOKEN=$TOKEN"
    echo "BOT_NAME=Vin Bot"
    echo "AUTO_STATUS_VIEW=true"
    if [ -n "$SID" ]; then echo "SESSION_ID=$SID"; else echo "PAIRING_NUMBER=$NUM"; fi
  } > .env
  echo "Saved settings to $DIR/.env"
fi

TOKEN=$(grep '^API_TOKEN=' .env | cut -d= -f2-)
termux-wake-lock 2>/dev/null || true
echo
echo "== Starting Vin Bot =="
echo "Dashboard (open in this phone's browser): http://localhost:3000/?token=$TOKEN#/home"
echo "Keep Termux open. To stop: Ctrl+C. To start again later: cd ~/vin-bot && npm start"
echo
exec npm start
