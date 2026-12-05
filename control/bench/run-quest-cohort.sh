#!/usr/bin/env bash
set -euo pipefail

if (( $# < 2 )); then
    printf 'Usage: bash %s <quest-basename> <account>:<offset-seconds> [...]\n' "$0" >&2
    exit 2
fi

quest=$1
shift
task="control/tasks/quests/$quest.ts"
if [[ ! $quest =~ ^[a-zA-Z0-9_-]+$ || ! -f $task ]]; then
    printf 'Unknown quest script from the repository root: %s\n' "$quest" >&2
    exit 2
fi

declare -A seen=()
accounts=()
offsets=()
for fixture in "$@"; do
    if [[ ! $fixture =~ ^([a-zA-Z0-9_][a-zA-Z0-9_-]*):([0-9]+)$ ]]; then
        printf 'Expected account:offset-seconds, got %s\n' "$fixture" >&2
        exit 2
    fi

    account=${BASH_REMATCH[1]}
    offset=${BASH_REMATCH[2]}
    if [[ -v "seen[$account]" || ! -f bots/"$account"/bot.env ]]; then
        printf 'Duplicate account or missing bot.env: %s\n' "$account" >&2
        exit 2
    fi
    seen[$account]=1
    accounts+=("$account")
    offsets+=("$offset")
done

logs=$(mktemp -d "./$quest-bench.XXXXXX")
start_epoch=$(date +%s)
pids=()
printf 'logs=%s\n' "$logs"

for index in "${!accounts[@]}"; do
    account=${accounts[index]}
    offset=${offsets[index]}
    (
        printf 'account=%s offset=%ss\n' "$account" "$offset"
        delay=$(( start_epoch + 10#$offset - $(date +%s) ))
        if (( delay > 0 )); then
            sleep "$delay"
        fi
        printf 'start=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)"
        status=0
        RS_ACTIVITY_AUDIT=1 bun --env-file="bots/$account/bot.env" "$task" || status=$?
        printf 'exit=%s finish=%s\n' "$status" "$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)"
        exit "$status"
    ) > "$logs/$account.log" 2>&1 &
    pids+=("$!")
done

failed=0
for pid in "${pids[@]}"; do
    if ! wait "$pid"; then
        failed=$(( failed + 1 ))
    fi
done
printf 'nonzero_exits=%s\n' "$failed"
(( failed == 0 ))
