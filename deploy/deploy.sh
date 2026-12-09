#!/usr/bin/env bash
# Deploy the Sharefeed demo site (P6, ADR 0009): one static nginx container behind the host's traefik.
#   deploy/deploy.sh             build HEAD from a clean `git archive`, run it, install the route, verify inside and in public
#   deploy/deploy.sh --rollback  run the previous image again (held by the stopped `sharefeed-pegang-undur` container)
#   deploy/deploy.sh --status    container, tags, rollback image, internal and public health
#
# Host values live in deploy/hos.env (not tracked; template deploy/hos.env.example):
#   SHAREFEED_NETWORK SHAREFEED_DOMAIN PROXY_CONTAINER PROXY_DYNAMIC_DIR CERT_RESOLVER  optional: BUILD_CMD MIN_FREE_GB ALIAS_CHECK
set -euo pipefail
cd "$(dirname "$0")"
[ -r hos.env ] || { echo "deploy/hos.env missing (copy deploy/hos.env.example)"; exit 1; }
# shellcheck disable=SC1091
. ./hos.env
: "${SHAREFEED_NETWORK:?}" "${SHAREFEED_DOMAIN:?}" "${PROXY_CONTAINER:?}" "${PROXY_DYNAMIC_DIR:?}" "${CERT_RESOLVER:?}"
BUILD_CMD=${BUILD_CMD:-docker build}   # an image builder that accepts `docker build` arguments
MIN_FREE_GB=${MIN_FREE_GB:-20}
export SHAREFEED_NETWORK
DC="docker compose -f compose.yaml"
URL="https://$SHAREFEED_DOMAIN"
APP=sharefeed-web
HOLDER=sharefeed-pegang-undur
ROUTE_FILE=sharefeed.yaml

inner_ok() { docker exec "$APP" wget -qO- -T 10 http://127.0.0.1:8080/healthz 2>/dev/null | grep -qx ok; }
public_code() { curl -s -m 20 -o /dev/null -w '%{http_code}' "$URL$1" || true; }
# Certificates use the HTTP-01 challenge: a name that does not resolve fails it for every name on the router.
dns_ok() { [ -n "$(dig +short "$SHAREFEED_DOMAIN" @1.1.1.1 2>/dev/null)" ] || getent ahosts "$SHAREFEED_DOMAIN" >/dev/null; }

hold_previous() {  # $1 = image ID the replaced container ran: keep it by ID in a stopped container
  local prev id=${1:-}
  prev=$(cat PREVIOUS_TAG 2>/dev/null) || { echo "note: first deploy, no rollback image yet"; return 0; }
  [ -n "$id" ] || id=$(docker image inspect -f '{{.Id}}' "sharefeed:$prev" 2>/dev/null) || id=""
  [ -n "$id" ] || { echo "WARNING: rollback image sharefeed:$prev not found; --rollback will fail" >&2; return 1; }
  docker rm -f "$HOLDER" >/dev/null 2>&1 || true
  docker tag "$id" "sharefeed:$prev"
  docker create --name "$HOLDER" --network none --restart no --label "sharefeed.tag=$prev" "sharefeed:$prev" >/dev/null
  echo "rollback image held: sharefeed:$prev (${id:7:12})"
}

case "${1:-}" in
  --status)
    $DC ps
    echo "current $(cat CURRENT_TAG 2>/dev/null || echo -) · previous $(cat PREVIOUS_TAG 2>/dev/null || echo -)"
    docker inspect -f 'rollback holder: {{index .Config.Labels "sharefeed.tag"}}' "$HOLDER" 2>/dev/null || echo "rollback holder: none"
    if inner_ok; then echo "internal /healthz ok"; else echo "internal /healthz FAILED"; fi
    echo "public / $(public_code /) · /ms/ $(public_code /ms/)"
    exit 0 ;;
  --rollback)
    TAG=$(cat PREVIOUS_TAG 2>/dev/null) || { echo "no PREVIOUS_TAG"; exit 1; }
    if ! docker image inspect "sharefeed:$TAG" >/dev/null 2>&1; then
      id=$(docker inspect -f '{{.Image}}' "$HOLDER" 2>/dev/null) || { echo "image sharefeed:$TAG is gone"; exit 1; }
      docker tag "$id" "sharefeed:$TAG"
    fi
    [ -r CURRENT_TAG ] && cp CURRENT_TAG PREVIOUS_TAG ;;
  "")
    [ -z "$(git -C .. status --porcelain)" ] || { echo "working tree not clean: commit first (the image is built from HEAD)"; exit 1; }
    free=$(df -BG --output=avail / | tail -1 | tr -dc 0-9)
    [ "$free" -ge "$MIN_FREE_GB" ] || { echo "less than ${MIN_FREE_GB} GB free on /, stopping"; exit 1; }
    TAG=$(git -C .. rev-parse --short HEAD)-$(date -u +%Y%m%d%H%M)
    ctx=$(mktemp -d); trap 'rm -rf "$ctx"' EXIT
    git -C .. archive HEAD | tar -x -C "$ctx"   # clean tree: untracked and ignored files never reach the image
    $BUILD_CMD -t "sharefeed:$TAG" "$ctx"
    [ -r CURRENT_TAG ] && cp CURRENT_TAG PREVIOUS_TAG ;;
  *) echo "usage: deploy.sh [--rollback|--status]"; exit 2 ;;
esac

if [ -n "${ALIAS_CHECK:-}" ]; then $ALIAS_CHECK || { echo "network alias check failed, nothing was started"; exit 1; }; fi
dns_ok || { echo "$SHAREFEED_DOMAIN does not resolve: nothing was started (a failing name breaks certificates for the router)"; exit 1; }
old_id=$(docker inspect -f '{{.Image}}' "$APP" 2>/dev/null || true)
SHAREFEED_TAG=$TAG $DC up -d --force-recreate "$APP"
echo "$TAG" > CURRENT_TAG

route=$(mktemp)
sed -e "s|@DOMAIN@|$SHAREFEED_DOMAIN|g" -e "s|@CERT_RESOLVER@|$CERT_RESOLVER|g" traefik.yaml.tmpl > "$route"
docker cp "$route" "$PROXY_CONTAINER:$PROXY_DYNAMIC_DIR/$ROUTE_FILE"; rm -f "$route"

for _ in $(seq 20); do [ "$(docker inspect -f '{{.State.Health.Status}}' "$APP" 2>/dev/null)" = healthy ] && break; sleep 3; done
no_rollback=0; hold_previous "$old_id" || no_rollback=1

# Keep only the current and previous images of this project; the host disk is shared with other projects.
docker images sharefeed --format '{{.Tag}}' | grep -vxF -e "$TAG" -e "$(cat PREVIOUS_TAG 2>/dev/null || echo -)" \
  | sed 's/^/sharefeed:/' | xargs -r docker rmi >/dev/null 2>&1 || true

ok=0
for _ in $(seq 6); do inner_ok && { ok=1; break; }; sleep 10; done
[ "$ok" = 1 ] || { echo "tag $TAG · internal /healthz failed; undo with deploy/deploy.sh --rollback"; exit 1; }
# A new route or certificate can take a little while: wait and retry before calling it a failure.
en=000; bm=000
for _ in $(seq 9); do en=$(public_code /); bm=$(public_code /ms/); [ "$en$bm" = 200200 ] && break; sleep 10; done
echo "tag $TAG · public / $en · /ms/ $bm"
[ "$en$bm" = 200200 ] || { echo "public pages are not 200 yet: check the certificate and route; undo with deploy/deploy.sh --rollback"; exit 1; }
[ "$no_rollback" = 0 ] || { echo "live, but no rollback image is held (warning above)"; exit 1; }
