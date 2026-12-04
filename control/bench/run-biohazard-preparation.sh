#!/usr/bin/env bash
# Run from the repository root with the local Engine, Gateway, and Lite dependencies installed.
# Usage: bash control/bench/run-biohazard-preparation.sh /absolute/new-output-dir user1 user2 user3 user4
set -euo pipefail

if [[ $# -lt 2 || "$1" != /* || ! -f control/bench/biohazard-preparation.ts ]]; then
    printf 'Usage from the repo root: %s /absolute/new-output-dir <local-account>...\n' "$0" >&2
    exit 2
fi
out=$1
shift
script=control/bench/biohazard-preparation.ts
for account in "$@"; do
    if [[ ! "$account" =~ ^[a-z][a-z0-9]{2,11}$ || -e "bots/$account" || -e "server/engine/data/players/main/$account.sav" ]]; then
        printf 'Expected a fresh local account name, received %s\n' "$account" >&2
        exit 2
    fi
done
if [[ $(printf '%s\n' "$@" | sort -u | wc -l) != "$#" ]]; then
    printf 'Account names must be distinct.\n' >&2
    exit 2
fi

mkdir "$out"
sha256sum "$script" > "$out/script.sha256"
git rev-parse HEAD > "$out/revision.txt"
export NODE_PROFILE=main LOGIN_SERVER=false
(cd server/engine && exec bun run start) > "$out/engine.log" 2>&1 &
engine=$!
(cd server/gateway && GATEWAY_HOSTNAME=127.0.0.1 exec bun run gateway) > "$out/gateway.log" 2>&1 &
gateway=$!
trap 'kill "$engine" "$gateway" 2>/dev/null || true' EXIT

for ((check=0; check<120; check++)); do
    if curl --noproxy '*' -fsS http://localhost:8888/api/version > "$out/version.tmp" 2>/dev/null; then
        mv "$out/version.tmp" "$out/version.json"
        break
    fi
    sleep 0.5
done
test -s "$out/version.json"

run_client() {
    local account=$1 mode=$2 lite rc=0
    (cd server/webclient && RS_LITE_CACHE_DIR="$out/lite-cache" exec bun src/lite/runner.ts "$account") > "$out/$account-$mode-lite.log" 2>&1 &
    lite=$!
    timeout 1500 bun --env-file="bots/$account/bot.env" "$script" "$mode" "$account" > "$out/$account-$mode.log" 2>&1 || rc=$?
    if (( rc == 0 )); then
        for ((check=0; check<40; check++)); do
            kill -0 "$lite" 2>/dev/null || break
            sleep 0.25
        done
        # A successful controller should have logged the Lite client out.
        if kill -0 "$lite" 2>/dev/null; then rc=90; fi
    fi
    kill "$lite" 2>/dev/null || true
    wait "$lite" 2>/dev/null || true
    printf '%s\n' "$rc" > "$out/$account-$mode.status"
    return "$rc"
}

pids=()
offset=0
for account in "$@"; do
    bun bots/create-bot.ts "$account" --local > "$out/$account-create.log" 2>&1
    bun "$script" seed "$account" > "$out/$account-seed.log" 2>&1
    (
        sleep "$offset"
        run_client "$account" start
        run_client "$account" verify
        cp "server/engine/data/players/main/$account.sav" "$out/$account.sav"
    ) &
    pids+=("$!")
    offset=$((offset + 10))
done
result=0
for pid in "${pids[@]}"; do
    wait "$pid" || result=1
done
exit "$result"
