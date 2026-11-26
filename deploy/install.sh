#!/usr/bin/env bash
# Installe, ou remet d'aplomb, la configuration de ce dépôt sur le VPS : réglages
# du serveur, unité systemd, certificat et bloc nginx. Se lance sur le VPS,
# depuis le dépôt cloné, par un utilisateur qui a sudo :
#   ./deploy/install.sh            une première fois, puis à chaque changement de deploy/
#   ./deploy/install.sh --print    affiche l'unité et le bloc nginx produits, sans rien installer
#
# Sans risque à relancer : chaque étape regarde ce qui est déjà en place. L'unité
# systemd et le bloc nginx sont produits depuis deploy/*.template et deploy/.env :
# c'est là qu'on les change, jamais sur le VPS. Le même script sert à tous les
# dépôts. Le code, lui, part avec deploy/update.sh.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"
set -a
# shellcheck disable=SC1091
source deploy/.env
set +a

HOST="${SUBDOMAIN:+$SUBDOMAIN.}$DOMAIN"
SERVER_NAMES="$HOST${ALIASES:+ $ALIASES}"
WEB_ROOT="/var/www/$HOST"
OPT="/opt/$APP"
CERT_DIR="${CERT_DIR:-/etc/letsencrypt/live/$HOST}"
PORT="${PORT:-}"
NODE_BIN="${NODE_BIN:-/usr/bin/node}"
export APP DOMAIN HOST SERVER_NAMES WEB_ROOT OPT CERT_DIR PORT NODE_BIN

# Seules ces variables sont remplacées : $host, $uri… restent pour nginx.
VARS='${APP} ${DOMAIN} ${HOST} ${SERVER_NAMES} ${WEB_ROOT} ${OPT} ${CERT_DIR} ${PORT} ${NODE_BIN}'
render() { envsubst "$VARS" < "$1"; }

UNIT_TEMPLATE=deploy/app.service.template
NGINX_TEMPLATE=deploy/nginx.conf.template

if [ "${1:-}" = "--print" ]; then
  if [ -f "$UNIT_TEMPLATE" ]; then
    echo "# ─── /etc/systemd/system/$APP.service"
    render "$UNIT_TEMPLATE"
  fi
  echo "# ─── nginx : $HOST.conf"
  render "$NGINX_TEMPLATE"
  exit 0
fi

for tool in envsubst certbot nginx rsync curl; do
  command -v "$tool" >/dev/null || { echo "Outil manquant sur le VPS : $tool (voir le README du dépôt infra)." >&2; exit 1; }
done

# ── 0. Socle commun : le dépôt infra pose le format des journaux nginx ────────
if [ ! -f /etc/nginx/conf.d/labuch.conf ]; then
  echo "Le socle nginx du dépôt infra manque (/etc/nginx/conf.d/labuch.conf) : lance d'abord son install.sh." >&2
  exit 1
fi

# ── 1. Serveur : réglages, puis unité systemd ─────────────────────────────────
if [ -f "$UNIT_TEMPLATE" ]; then
  settings="/etc/$APP/server.env"
  if ! sudo test -f "$settings"; then
    sudo install -d -m 755 "/etc/$APP"
    sudo install -m 600 deploy/server.env.example "$settings"
    echo "→ $settings créé depuis deploy/server.env.example."
    echo "  Remplace chaque change-me (sudo nano $settings), puis relance ./deploy/install.sh."
    exit 1
  fi
  if sudo grep -q 'change-me' "$settings"; then
    echo "$settings contient encore des change-me : complète-le (sudo nano $settings), puis relance." >&2
    exit 1
  fi
  echo "→ Unité systemd $APP"
  render "$UNIT_TEMPLATE" | sudo tee "/etc/systemd/system/$APP.service" >/dev/null
  sudo systemctl daemon-reload
  sudo systemctl enable "$APP" >/dev/null
  # Le dossier du binaire : le premier ./deploy/update.sh le remplit.
  sudo install -d -m 755 "$OPT"
fi

# ── 2. Certificat ─────────────────────────────────────────────────────────────
if ! sudo test -d "$CERT_DIR"; then
  echo "→ Certificat Let's Encrypt pour $SERVER_NAMES (le DNS doit déjà pointer sur ce VPS)"
  domains=()
  for name in $SERVER_NAMES; do domains+=(-d "$name"); done
  # certonly : certbot ne touche pas au bloc nginx, produit ci-dessous ; le
  # crochet recharge nginx à chaque renouvellement.
  sudo certbot certonly --nginx --cert-name "$HOST" "${domains[@]}" \
    --deploy-hook "systemctl reload nginx"
fi

# ── 3. Bloc nginx ─────────────────────────────────────────────────────────────
if [ -d /etc/nginx/sites-enabled ]; then
  conf="/etc/nginx/sites-available/$HOST.conf"
else
  conf="/etc/nginx/conf.d/$HOST.conf"
fi
echo "→ nginx : $conf"
sudo install -d -m 755 "$WEB_ROOT"
backup=""
if sudo test -f "$conf"; then
  backup="$(mktemp)"
  sudo cp "$conf" "$backup"
fi
render "$NGINX_TEMPLATE" | sudo tee "$conf" >/dev/null
if [ -d /etc/nginx/sites-enabled ]; then
  sudo ln -sf "$conf" "/etc/nginx/sites-enabled/$HOST.conf"
fi
if ! sudo nginx -t; then
  echo "✗ nginx refuse le nouveau bloc : l'ancien est remis en place." >&2
  if [ -n "$backup" ]; then
    sudo cp "$backup" "$conf"
  else
    sudo rm -f "$conf" "/etc/nginx/sites-enabled/$HOST.conf"
  fi
  exit 1
fi
sudo systemctl reload nginx

echo "✓ Configuration en place pour https://$HOST. Mise en ligne du code : ./deploy/update.sh"
