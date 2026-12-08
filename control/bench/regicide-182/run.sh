#!/usr/bin/env bash
set -euo pipefail

if (($# < 2)); then
    echo "Usage: bash $0 prep|stage-0|stage-1 OUTPUT_DIR [fixture IDs ...]" >&2
    exit 2
fi

suite=$1
output_dir=$2
shift 2
bench=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo=$(cd "$bench/../../.." && pwd)
case "$suite" in
    prep)
        worlds=(65 66 67 68)
        defaults=(1 12 40 41 42 43 44 45 46 47 2 14 15 16 17 18 29 49 50 51 3 19 20 21 22 23 57 58 59 60 4 25 26 28 65 66 67 68 69 70 11 13 24 27)
        ;;
    stage-0)
        worlds=(76 77)
        defaults=(7 1 6 11 12 13 2 3 4 5 8 9 10)
        ;;
    stage-1)
        worlds=(78 79)
        defaults=(1 2 3 4 5 6 7 8 9 10 11 12)
        ;;
    *) echo "Unknown Regicide bench suite: $suite" >&2; exit 2 ;;
esac
if (($# == 0)); then set -- "${defaults[@]}"; fi
if [[ -n "${REGICIDE_BENCH_WORLD_IDS:-}" ]]; then
    IFS=, read -r -a worlds <<< "$REGICIDE_BENCH_WORLD_IDS"
fi
if (("${#worlds[@]}" > 4)); then
    echo "Use up to four local worlds" >&2
    exit 2
fi
for world in "${worlds[@]}"; do
    if [[ ! "$world" =~ ^[1-9][0-9]?$ ]]; then
        echo "Invalid world ID: $world" >&2
        exit 2
    fi
done

REGICIDE_BENCH_CANDIDATE=$(cd "${REGICIDE_BENCH_CANDIDATE:-$repo}" && pwd)
REGICIDE_BENCH_ENGINE=$(cd "${REGICIDE_BENCH_ENGINE:-$REGICIDE_BENCH_CANDIDATE}" && pwd)
export REGICIDE_BENCH_CANDIDATE REGICIDE_BENCH_ENGINE
export REGICIDE_BENCH_BUN=${REGICIDE_BENCH_BUN:-$(command -v bun)}
export REGICIDE_BENCH_PROFILE_PREFIX=r182$(python3 -c 'import secrets; print(secrets.token_hex(4))')
export REGICIDE_BENCH_ACCOUNT_TAG=${REGICIDE_BENCH_PROFILE_PREFIX: -3}
export REGICIDE_STAGE0_SCHEDULE=fixtures
export REGICIDE_STAGE0_BATCH=${REGICIDE_STAGE0_BATCH:-c}
export REGICIDE_STAGE1_BATCH=${REGICIDE_STAGE1_BATCH:-a}
export REGICIDE_PREP_BATCH=${REGICIDE_PREP_BATCH:-g}
export REGICIDE_PREP_SEED=${REGICIDE_PREP_SEED:-18259261207}
export PYTHONDONTWRITEBYTECODE=1
mkdir -m 0700 -- "$output_dir"
export REGICIDE_BENCH_OUTPUT=$(cd "$output_dir" && pwd)
mkdir -m 0700 "$REGICIDE_BENCH_OUTPUT/private"

{
    printf '%s\n' "$suite"
    git -C "$REGICIDE_BENCH_CANDIDATE" rev-parse HEAD
    git -C "$REGICIDE_BENCH_ENGINE" rev-parse HEAD
    "$REGICIDE_BENCH_BUN" --version
    printf 'Fixture IDs: %s\n' "$*"
} >"$REGICIDE_BENCH_OUTPUT/candidate.txt"
tracked=(
    control/bench/regicide-preparation.ts
    control/tasks/quests/{regicide,regicide-supplies,regicide-route,shared,toolkit-quest,underground-pass-route,underground-pass-supplies,quest-world-supplies}.ts
)
(cd "$REGICIDE_BENCH_CANDIDATE" && sha256sum "${tracked[@]}") >"$REGICIDE_BENCH_OUTPUT/candidate.sha256"

world_pids=()
cleanup() {
    if (("${#world_pids[@]}")); then
        kill -TERM "${world_pids[@]}" 2>/dev/null || true
        wait "${world_pids[@]}" 2>/dev/null || true
    fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

for world in "${worlds[@]}"; do
    world_dir="$REGICIDE_BENCH_OUTPUT/world-$world"
    mkdir -p "$world_dir/cache"
    (
        cd "$REGICIDE_BENCH_ENGINE/server/engine"
        export NODE_PORT=$((43600 + world)) WEB_PORT=$((8900 + world))
        export WEB_MANAGEMENT_PORT=$((8950 + world)) HISCORES_WEB_PORT=$((8990 + world))
        export NODE_PROFILE="${REGICIDE_BENCH_PROFILE_PREFIX}w$world" NODE_MEMBERS=true NODE_TICKRATE=400
        export NODE_RATELIMIT_DEVICE_LOGIN=20 LOGIN_SERVER=false WEB_TRANSPORT_WORKER=false
        export BUILD_VERIFY=false BUILD_LIVE_RELOAD=false
        if [[ "$suite" == stage-0 ]]; then
            exec "$REGICIDE_BENCH_BUN" --preload "$bench/stage-0-timer.js" src/app.ts
        fi
        exec "$REGICIDE_BENCH_BUN" src/app.ts
    ) >"$world_dir/engine.log" 2>&1 &
    world_pids+=("$!")
    (
        cd "$REGICIDE_BENCH_ENGINE/server/gateway"
        export AGENT_PORT=$((7800 + world)) GATEWAY_HOSTNAME=127.0.0.1 LOGIN_SERVER=false
        exec "$REGICIDE_BENCH_BUN" run gateway.ts
    ) >"$world_dir/gateway.log" 2>&1 &
    world_pids+=("$!")
    curl --noproxy '*' -fsS --retry 45 --retry-connrefused --retry-delay 1 --max-time 2 \
        "http://127.0.0.1:$((8900 + world))/api/version" >"$world_dir/game-version.json" 2>"$world_dir/startup-probe.log"
    printf 'World %s revision %s\n' "$world" "$(cat "$world_dir/game-version.json")"
done

world_list=$(IFS=,; echo "${worlds[*]}")
code=0
if [[ "$suite" == stage-* ]]; then
    REGICIDE_JOURNAL_STAGE="${suite#stage-}" REGICIDE_JOURNAL_WORLDS=$world_list \
        python3 -u "$bench/journal-run.py" "$@" || code=$?
else
    REGICIDE_PREP_WORLDS=$world_list python3 -u "$bench/prep-182-run.py" "$@" || code=$?
fi
(cd "$REGICIDE_BENCH_CANDIDATE" && sha256sum --check "$REGICIDE_BENCH_OUTPUT/candidate.sha256")
exit "$code"
