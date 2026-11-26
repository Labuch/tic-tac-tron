#!/usr/bin/env bash
# Met en ligne la dernière version de main. Se lance sur le VPS, depuis le dépôt
# cloné, par un utilisateur qui a sudo :
#   ./deploy/update.sh
# Sur ton poste, construit exactement ce qui partirait en production, sans rien
# installer (résultat dans dist-deploy/) :
#   ./deploy/update.sh --build-only
#
# Le même script sert à tous les dépôts : ce qui distingue celui-ci (sous-domaine,
# port, fronts, serveur) est dans deploy/.env. La configuration du VPS (unité
# systemd, nginx, certificat) relève de deploy/install.sh, à lancer avant.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"
set -a
# shellcheck disable=SC1091
source deploy/.env
set +a

HOST="${SUBDOMAIN:+$SUBDOMAIN.}$DOMAIN"
WEB_ROOT="/var/www/$HOST"
OPT="/opt/$APP"
OUT="$REPO/dist-deploy"
SERVER="${SERVER:-none}"

BUILD_ONLY=false
case "${1:-}" in
  --build-only) BUILD_ONLY=true ;;
  "") ;;
  *) echo "Usage : $0 [--build-only]" >&2; exit 2 ;;
esac

if ! $BUILD_ONLY; then
  branch="$(git rev-parse --abbrev-ref HEAD)"
  if [ "$branch" != main ]; then
    echo "Le dépôt est sur « $branch » : on ne met en ligne que main." >&2
    exit 1
  fi
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo "Des fichiers suivis ont été modifiés ici (git status) : rien n'est mis en ligne." >&2
    exit 1
  fi
  echo "→ Récupération de main"
  git pull --ff-only
fi
version="$(git describe --tags --always --dirty 2>/dev/null || echo inconnue)"

echo "→ Construction de $APP $version pour https://$HOST"
rm -rf "$OUT"
mkdir -p "$OUT/web"

# ── Fronts ────────────────────────────────────────────────────────────────────
# WEBS : « dossier:chemin public » séparés par des espaces. Le serveur du dépôt,
# s'il y en a un, répond sous /api/ du même sous-domaine (voir le bloc nginx).
for entry in ${WEBS:-}; do
  dir="${entry%%:*}"
  path="${entry#*:}"
  echo "→ Front $dir → https://$HOST$path"
  (
    cd "$dir"
    npm ci --no-audit --no-fund
    VITE_WS_URL="wss://$HOST/api" VITE_API_URL="/api" npm run build -- --base="$path"
  )
  mkdir -p "$OUT/web$path"
  cp -R "$dir/dist/." "$OUT/web$path"
done

# ── Serveur ───────────────────────────────────────────────────────────────────
case "$SERVER" in
  go)
    echo "→ Serveur Go ($GO_PACKAGE)"
    mkdir -p "$OUT/server/bin"
    (cd "$SERVER_DIR" && CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o "$OUT/server/bin/$APP" "$GO_PACKAGE")
    # Dossiers lus au démarrage, posés à côté du binaire (WorkingDirectory de l'unité).
    for asset in ${SERVER_ASSETS:-}; do
      cp -R "$SERVER_DIR/$asset" "$OUT/server/$asset"
    done
    ;;
  node)
    echo "→ Serveur Node"
    (cd "$SERVER_DIR" && npm ci --no-audit --no-fund && npm run build)
    mkdir -p "$OUT/server"
    cp -R "$SERVER_DIR/dist" "$OUT/server/dist"
    cp "$SERVER_DIR/package.json" "$SERVER_DIR/package-lock.json" "$OUT/server/"
    (cd "$OUT/server" && npm ci --omit=dev --no-audit --no-fund)
    ;;
  none) ;;
  *) echo "SERVER=$SERVER inconnu dans deploy/.env (go, node ou none)" >&2; exit 1 ;;
esac

if $BUILD_ONLY; then
  echo "✓ Construit dans dist-deploy/ (rien n'est installé)"
  exit 0
fi

# ── Installation du web ───────────────────────────────────────────────────────
echo "→ Web → $WEB_ROOT"
sudo install -d -m 755 "$WEB_ROOT"
# Les fichiers hachés d'abord, les pages ensuite : une nouvelle page ne pointe
# jamais vers un fichier absent. Les anciens fichiers restent une semaine, pour
# les onglets ouverts sur la version d'avant.
sudo rsync -a --exclude index.html "$OUT/web/" "$WEB_ROOT/"
sudo rsync -a "$OUT/web/" "$WEB_ROOT/"
sudo find "$WEB_ROOT" -path '*/assets/*' -type f -mtime +7 -delete

# ── Installation du serveur ───────────────────────────────────────────────────
if [ "$SERVER" != none ]; then
  echo "→ Serveur → $OPT"
  if [ "$SERVER" = go ]; then
    sudo install -D -m 755 "$OUT/server/bin/$APP" "$OPT/bin/$APP.new"
    sudo mv "$OPT/bin/$APP.new" "$OPT/bin/$APP"
    for asset in ${SERVER_ASSETS:-}; do
      sudo rsync -a --delete "$OUT/server/$asset/" "$OPT/$asset/"
    done
  else
    sudo install -d -m 755 "$OPT"
    sudo rsync -a --delete "$OUT/server/" "$OPT/"
  fi
  sudo systemctl restart "$APP"

  url="http://127.0.0.1:$PORT${HEALTH:-/}"
  up=false
  for _ in $(seq 1 20); do
    if [ -n "${HEALTH:-}" ]; then
      if body="$(curl -fsS "$url" 2>/dev/null)"; then up=true; break; fi
    else
      # Pas de route de santé : n'importe quelle réponse HTTP suffit.
      code="$(curl -s -o /dev/null -w '%{http_code}' "$url" || true)"
      if [ "$code" != 000 ]; then body="HTTP $code"; up=true; break; fi
    fi
    sleep 1
  done
  if ! $up; then
    echo "✗ Le serveur ne répond pas sur $url. Fin du journal :" >&2
    sudo journalctl -u "$APP" -n 30 --no-pager >&2
    exit 1
  fi
  echo "✓ Serveur en ligne : $body"
fi

# ── Vérification publique, à travers nginx ────────────────────────────────────
code="$(curl -s -o /dev/null -w '%{http_code}' --resolve "$HOST:443:127.0.0.1" "https://$HOST/" || true)"
if [ "$code" != 200 ]; then
  echo "✗ https://$HOST/ répond $code au lieu de 200 : deploy/install.sh a-t-il été lancé ?" >&2
  exit 1
fi
echo "✓ En ligne : https://$HOST ($version)"
