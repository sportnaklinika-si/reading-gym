#!/bin/bash
# "Everyone is friends with everyone" on the local stack (start it with up.sh first): members join with the switch off,
# then the one-time server script runs exactly as on the real server, then newcomers join with the switch on.
# The switch is turned off again at the end, so api.test.mjs can run after it.
set -e
cd "$(dirname "$0")/../.."
R=$(cygpath -w "$PWD" 2>/dev/null || echo "$PWD")
node() { MSYS_NO_PATHCONV=1 docker run --rm --network bm-test -v "$R:/app" -w /app node:24-alpine node test/server/auto.test.mjs "$1"; }
psql() { MSYS_NO_PATHCONV=1 docker exec bm-db psql -U postgres -v ON_ERROR_STOP=1 -qtA "$@"; }
psql -c "update bm_settings set v = 'false' where k = 'auto_friends'"
node before
psql -f /srv/once/2026-12-03-vsi-prijatelji.sql
node after
psql -c "update bm_settings set v = 'false' where k = 'auto_friends'"
