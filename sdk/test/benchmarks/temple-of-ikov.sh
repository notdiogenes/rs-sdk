#!/usr/bin/env bash
set -euo pipefail

if [[ $# == 2 && $1 == status ]]; then
    status_file=$2/run-status.json
    activity_file=$2/quest.log
    if [[ ! -f $activity_file ]]; then activity_file=$status_file; fi
    activity=$(stat -c %Y "$activity_file")
    age=$(($(date +%s) - activity))
    jq --argjson age "$age" --arg last_activity "$(date -u -d "@$activity" +%FT%TZ)" '
        . + {last_activity_utc:$last_activity} |
        if .status == "running" and $age >= 90 then
            . + {status:"interrupted",reason:"Quest log has stopped updating without a final result"}
        else . end' "$status_file"
    exit
fi

if [[ $# -lt 2 || $# -gt 3 ]]; then
    printf 'Usage: %s empty-bank|bow|stocked-start|boots|bridge|locked-south-gate|fire-warrior|doorway|missing-root|guardian-exit|lucien|completed|resume OUTPUT_DIR [SOURCE_RUN_DIR]\n' "$0" >&2
    printf '       %s status OUTPUT_DIR\n' "$0" >&2
    exit 2
fi

fixture=$1
mkdir -p "$2"
output=$(cd "$2" && pwd)
source_run=${3:-}
if [[ -n $source_run ]]; then source_run=$(cd "$source_run" && pwd); fi
if [[ ${IKOV_BENCH_WORKER:-} != "$output/worker.sh" ]]; then
    repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
    cp "${BASH_SOURCE[0]}" "$output/worker.sh"
    exec env IKOV_BENCH_WORKER="$output/worker.sh" IKOV_BENCH_REPO="$repo" bash "$output/worker.sh" "$@"
fi
repo=${IKOV_BENCH_REPO:?Missing repository path for bench worker}
cd "$repo"
export PATH="$(dirname "$(realpath "$(command -v bun)")"):$PATH"
source_account=ikovbench
if [[ -n $source_run ]]; then
    source_account=$(jq -er '.account // "ikovbench"' "$source_run/fixture.json")
fi
account=${IKOV_BENCH_ACCOUNT:-$source_account}
[[ $source_account =~ ^[a-z0-9_]{1,12}$ && $account =~ ^[a-z0-9_]{1,12}$ ]]
revision=$(git rev-parse HEAD)
export IKOV_SAVE_PROFILE="ikov_$(tr -d '-' </proc/sys/kernel/random/uuid)"
offset=${IKOV_PORT_OFFSET:-0}
web=$((8888 + offset))
gateway=$((7780 + offset))
export GATEWAY_URL="ws://localhost:$gateway"
export RS_LITE_CACHE_DIR="$output/lite-cache"
server_pid=
gateway_pid=
client_pid=
quest_pid=
phase=fixture

cleanup() {
    local code=$?
    trap - EXIT
    if [[ -n $quest_pid ]]; then kill -TERM "$quest_pid" 2>/dev/null || true; fi
    if [[ -f $output/run-status.json ]] && jq -e '.status == "running"' "$output/run-status.json" >/dev/null; then
        local reason="Bench worker exited during $phase with code $code"
        jq --arg end "$(date -u +%FT%TZ)" --arg reason "$reason" '
            . + {status:"interrupted",end_utc:$end,reason:$reason}' "$output/run-status.json" > "$output/run-status.json.tmp"
        mv "$output/run-status.json.tmp" "$output/run-status.json"
    fi
    if [[ -n $server_pid ]]; then
        kill -TERM "$server_pid" 2>/dev/null || true
        for ((poll=0; poll<20; poll++)); do
            kill -0 "$server_pid" 2>/dev/null || break
            sleep 1
        done
    fi
    for pid in "$client_pid" "$gateway_pid" "$server_pid"; do
        if [[ -n $pid ]]; then kill -TERM "$pid" 2>/dev/null || true; fi
    done
    printf 'event=worker-exit phase=%s code=%s time=%s\n' "$phase" "$code" "$(date -u +%FT%TZ)"
    exit "$code"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

printf '%s\n' "$IKOV_SAVE_PROFILE" > "$output/save-profile"
if [[ $fixture == completed || $fixture == resume ]]; then
    test -n "$source_run"
    if [[ $fixture == completed ]]; then
        jq -e '.status == "passed" and .end_journal == "complete"' "$source_run/run-status.json" >/dev/null
    fi
    parent=$(cat "$source_run/save-profile")
    [[ $parent =~ ^ikov_[a-zA-Z0-9_]+$ ]]
    mkdir -p "server/engine/data/players/$IKOV_SAVE_PROFILE"
    cp "server/engine/data/players/$parent/$source_account.sav" "server/engine/data/players/$IKOV_SAVE_PROFILE/$account.sav"
    if [[ $fixture == completed ]]; then
        start_points=$(jq -er '.questPoints' "$source_run/end.json")
        jq -n --arg account "$account" --argjson points "$start_points" \
            '{name:"completed",account:$account,journal:"complete",questPoints:$points}' > "$output/fixture.json"
    else
        jq -n --arg account "$account" --arg source "$source_run" --arg profile "$parent" \
            '{name:"resume",account:$account,source:$source,sourceProfile:$profile,journal:null,questPoints:null}' > "$output/fixture.json"
    fi
else
    bun sdk/test/benchmarks/temple-of-ikov-fixture.ts "$fixture" "$output" "$account"
fi
start_journal=$(jq -r '.journal // ""' "$output/fixture.json")
start_points=$(jq -r '.questPoints // -1' "$output/fixture.json")

if [[ ! -s "bots/$account/bot.env" ]]; then
    bun bots/create-bot.ts "$account" --local > "$output/account-setup.log" 2>&1
fi
(
    umask 077
    sed "s|^SERVER=.*|SERVER=localhost:$web|; s|^GATEWAY_URL=.*|GATEWAY_URL=$GATEWAY_URL|"         "bots/$account/bot.env" > "$output/bot.env"
)

phase=startup
(cd server/engine && exec env NODE_MEMBERS=true NODE_PROFILE="$IKOV_SAVE_PROFILE" NODE_TICKRATE=400 NODE_PLAYER_SAVE_TICKS=150     LOGIN_SERVER=false WEB_PORT="$web" WEB_MANAGEMENT_PORT=$((8898 + offset))     HISCORES_WEB_PORT=$((8889 + offset)) NODE_PORT=$((43594 + offset)) GE_DATABASE="$output/market.sqlite"     bun src/app.ts) > "$output/engine.log" 2>&1 &
server_pid=$!
(cd server/gateway && exec env LOGIN_SERVER=false GATEWAY_HOSTNAME=127.0.0.1 AGENT_PORT="$gateway" bun run gateway) > "$output/gateway.log" 2>&1 &
gateway_pid=$!
curl -fsS --retry 40 --retry-connrefused --retry-delay 1 --max-time 3 "http://127.0.0.1:$web/api/version"     > "$output/game-version.json" 2> "$output/startup.log"
RS_LITE_BACKEND=bun RS_LITE_BOT_ENV="$output/bot.env" bun server/webclient/src/lite/runner.ts "$account" > "$output/lite.log" 2>&1 &
client_pid=$!

phase=check-start
ready=false
first_tick=-1
for ((probe=0; probe<40; probe++)); do
    if bun sdk/cli.ts "$account" state --json > "$output/start.json" 2>> "$output/state-errors.log" &&
        jq -e --arg stage "$start_journal" --argjson points "$start_points" '
            .player != null and .player.isDead == false and
            (.questJournal["7378"] as $journal | (if $stage == "" then
                (["not-started", "in-progress", "complete"] | index($journal) != null)
            else $journal == $stage end)) and
            (.questPoints | type == "number") and ($points < 0 or .questPoints == $points)
        ' "$output/start.json" >/dev/null; then
        tick=$(jq -er '.tick' "$output/start.json")
        if [[ $first_tick -ge 0 && $tick -gt $first_tick ]]; then ready=true; break; fi
        first_tick=$tick
    fi
    kill -0 "$client_pid"
    sleep 1
done
test "$ready" = true
if [[ $fixture == resume ]]; then
    start_journal=$(jq -er '.questJournal["7378"]' "$output/start.json")
    start_points=$(jq -er '.questPoints' "$output/start.json")
    jq --arg stage "$start_journal" --argjson points "$start_points" \
        '. + {journal:$stage,questPoints:$points}' "$output/fixture.json" > "$output/fixture.json.tmp"
    mv "$output/fixture.json.tmp" "$output/fixture.json"
fi
if [[ $fixture == empty-bank ]]; then
    bun --env-file="$output/bot.env" sdk/test/benchmarks/temple-of-ikov-fixture.ts --verify-empty \
        > "$output/fixture-verification.log" 2>&1
fi

phase=quest
start=$(date -u +%FT%TZ)
status_file="$output/run-status.json"
jq -n --arg fixture "$fixture" --arg revision "$revision" --arg start "$start"     '{status:"running",profile:$fixture,revision:$revision,start_utc:$start}' > "$status_file"
printf 'event=run-start fixture=%s revision=%s time=%s\n' "$fixture" "$revision" "$start"
exit_code=0
RS_ACTIVITY_AUDIT=1 bun --env-file="$output/bot.env" control/tasks/quests/temple-of-ikov.ts > "$output/quest.log" 2>&1 &
quest_pid=$!
wait "$quest_pid" || exit_code=$?
quest_pid=
phase=verification
bun sdk/cli.ts "$account" state --json > "$output/end.json" 2>> "$output/state-errors.log" || true
end_journal=$(jq -r '.questJournal["7378"] // "unavailable"' "$output/end.json")
end_points=$(jq -r '.questPoints // -1' "$output/end.json")
last_phase=$(sed -n 's/^\[rs-activity-audit\] //p' "$output/quest.log" | jq -r 'select(.kind == "phase") | .name' | tail -n 1)
reason=$(sed -n 's/^\[rs-activity-audit\] //p' "$output/quest.log" | jq -r 'select(.kind == "failure" and .name == "script-finish") | .message' | tail -n 1)
expected_points=$((start_points + 1))
if [[ $start_journal == complete ]]; then expected_points=$start_points; fi
status=failed
if [[ $exit_code == 0 && $end_journal == complete && $end_points == "$expected_points" ]]; then
    status=passed
fi
jq --arg status "$status" --arg end "$(date -u +%FT%TZ)" --arg stage "$end_journal" --arg phase "$last_phase" --arg reason "$reason" \
    --argjson points "$((end_points - start_points))" --argjson exit "$exit_code" \
    '. + {status:$status,end_utc:$end,end_journal:$stage,quest_points_awarded:$points,last_phase:$phase,reason:$reason,exit:$exit}' \
    "$status_file" > "$status_file.tmp"
mv "$status_file.tmp" "$status_file"
test "$status" == passed
phase=complete
