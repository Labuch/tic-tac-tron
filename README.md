# Tic-Tac-Tron

Morpion modernisé, à deux en temps réel. Le serveur est ws-game seul, sans engine : il relaie les coups entre les joueurs.

En ligne : https://tic-tac-tron.labuch.fr

## Contenu

```text
web/          le front (Vite, React)
server/       module Go : cmd/tictactron (ws-game seul)
deploy/       mise en ligne (voir plus bas)
```

## Développement local

Le serveur et le front tournent chacun dans leur terminal, le serveur sur son port de production (`PORT` de `deploy/.env`) :

```bash
cd server && PORT=8114 go run ./cmd/tictactron
```

```bash
cd web && npm ci && VITE_WS_URL=ws://localhost:8114 npm run dev
```

Pour jouer depuis un téléphone du réseau local : `VITE_WS_URL=ws://<adresse du Mac>:8114 npm run dev -- --host`.

Sans PostgreSQL joignable, le serveur garde les rooms en mémoire ; avec les variables `PG*` de `deploy/server.env.example`, il les sauvegarde comme en production.

```bash
cd server && go test ./...
```

Pour construire exactement ce qui partirait en production, sans rien installer (résultat dans `dist-deploy/`) :

```bash
./deploy/update.sh --build-only
```

## Application installable

Le jeu s'ajoute à l'écran d'accueil d'un téléphone et s'ouvre ensuite en plein
écran, sans la barre du navigateur. Ce qui le rend installable tient dans
`web/public/` :

| Fichier | Rôle |
| --- | --- |
| `manifest.webmanifest` | Nom, couleurs, icônes, `display: standalone` |
| `icon.svg`, `icon-512.png`, `icon-192.png` | Icônes de l'application ; le motif reste dans la zone de sûreté, le fond plein les rend aussi « maskable » |
| `apple-touch-icon.png` | Icône d'iOS, qui ne lit pas le manifeste |
| `sw.js` | Service worker : garde la coquille en cache pour que l'application s'ouvre sans réseau |

Les icônes se regénèrent depuis `icon.svg` (macOS, sans rien installer) :

```bash
cd web/public
qlmanage -t -s 1024 -o . icon.svg
sips -s format png -z 512 512 icon.svg.png --out icon-512.png
sips -s format png -z 192 192 icon.svg.png --out icon-192.png
sips -s format png -z 180 180 icon.svg.png --out apple-touch-icon.png
rm icon.svg.png
```

Le service worker ne met en cache que la coquille : les parties passent par
websocket, hors ligne il n'y a rien à jouer, mais l'application s'ouvre et dit
ce qui se passe au lieu d'afficher la page d'erreur du navigateur. Les appels
sous `/api/` ne sont jamais mis en cache. En développement il n'est pas installé
(`web/src/pwa.ts`), et celui qu'une visite précédente aurait laissé est retiré.

Pour changer ce que le service worker garde, modifier `web/public/sw.js` et y
incrémenter `VERSION` : les anciens caches sont effacés à l'activation.

## Mise en ligne

Le VPS construit lui-même le dépôt cloné, puis le sert : nginx devant, le serveur en service systemd `tic-tac-tron`. Le socle commun (paquets, nginx, certbot, bases, tableau des ports) se prépare une fois avec le dépôt `infra`.

| Fichier | Rôle |
| --- | --- |
| `deploy/.env` | Identité de déploiement : sous-domaine `tic-tac-tron`, port `8114`, fronts, serveur. Versionné, sans secret |
| `deploy/install.sh` | Pose la configuration sur le VPS : réglages du serveur, unité systemd, certificat, bloc nginx. Sans risque à relancer |
| `deploy/update.sh` | Récupère main, construit, remplace le web et le serveur, vérifie qu'ils répondent |
| `deploy/nginx.conf.template` | Bloc nginx : le front en fichiers, `/api/` vers le serveur (préfixe retiré) |
| `deploy/app.service.template` | Unité systemd du serveur |
| `deploy/server.env.example` | Modèle des réglages et secrets du serveur, posés dans `/etc/tic-tac-tron/server.env` |

`install.sh` et `update.sh` sont les mêmes dans tous les dépôts ; ce qui est propre à celui-ci tient dans `deploy/.env` et les gabarits.

| Sur le VPS | Chemin |
| --- | --- |
| Dépôt cloné | où tu veux, par exemple `~/apps/tic-tac-tron` |
| Web | `/var/www/tic-tac-tron.labuch.fr` |
| Serveur | `/opt/tic-tac-tron/bin/tic-tac-tron` |
| Réglages | `/etc/tic-tac-tron/server.env` (root, 600) |
| Journaux | `journalctl -u tic-tac-tron`, `/var/log/nginx/tic-tac-tron.labuch.fr.access.log` |

### Première installation

Une fois, dans l'ordre, sur un VPS où le socle `infra` est en place.

**1. DNS.** Chez OVH, dans la zone labuch.fr : un enregistrement `A` `tic-tac-tron` vers l'IP du VPS (et `AAAA` s'il a une IPv6). Vérifier avant la suite : `dig +short tic-tac-tron.labuch.fr`.

**2. Configuration.** Cloner le dépôt sur le VPS, puis :

```bash
./deploy/install.sh
```

La première fois, il crée `/etc/tic-tac-tron/server.env` depuis `deploy/server.env.example` et s'arrête : remplacer chaque `change-me` (`sudo nano /etc/tic-tac-tron/server.env`), puis relancer `./deploy/install.sh`. Il installe alors l'unité systemd, obtient le certificat de `tic-tac-tron.labuch.fr` et pose le bloc nginx.

**3. Premier envoi du code :**

```bash
./deploy/update.sh
```

**4. Vérifier.** `curl https://tic-tac-tron.labuch.fr/api/health` répond ; le site s'ouvre et une partie se lance à deux onglets.

### Mettre à jour

Pousser sur main, puis sur le VPS, depuis le dépôt cloné :

```bash
./deploy/update.sh
```

Le script refuse de partir si le dépôt du VPS n'est pas sur main ou si un fichier suivi y a été modifié. Un changement dans `deploy/` (bloc nginx, unité, `.env`) demande d'abord `./deploy/install.sh`.

Une mise en ligne redémarre le seul serveur de ce jeu : les autres jeux ne voient rien. Avant de s'arrêter, le serveur écrit en base l'état des rooms ; les joueurs voient une courte coupure, puis leur front se reconnecte.

### En cas de problème

`journalctl -u tic-tac-tron -n 50` pour le serveur, `/var/log/nginx/tic-tac-tron.labuch.fr.error.log` pour nginx. Le serveur seul, sans nginx : `curl http://127.0.0.1:8114/health` sur le VPS.

## À savoir

- **ws-game** vient du module `github.com/Labuch/wsgame`, à la version écrite dans `server/go.mod`. Ce jeu ne change de version que quand on le décide : `cd server && go get github.com/Labuch/wsgame@vX.Y.Z && go mod tidy`, puis tests et mise en ligne. Le README de `wsgame` explique comment travailler sur les deux à la fois.
- **Le front parle au serveur sous `/api/`** : `VITE_WS_URL=wss://tic-tac-tron.labuch.fr/api` au build (posé par `update.sh`), donc `/api/ws/{id}` pour le websocket et `/api/room/{id}` en HTTP. Le préfixe évite toute collision avec les pages du front, comme `/room/{code}`.
- **Les rooms** sont sauvegardées dans le schéma `ws-game`, partagé par tous les jeux : chaque serveur ne nettoie que les rooms de son jeu.
