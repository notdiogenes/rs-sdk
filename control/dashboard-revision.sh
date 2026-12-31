#!/usr/bin/env bash
set -euo pipefail

source_dir=$1
stamp=$2
role=${4:-legacy}
# Old installations continue running until the separate services are installed.
case "$role" in
    legacy)
        if [[ "$3" == changed ]]; then exit 1; fi
        if [[ "$3" == record ]]; then exit 0; fi
        exit 2
        ;;
    web)
        files=(
            "$source_dir/dashboard-console.ts" "$source_dir/dashboard-worker-restart.ts" "$source_dir/dashboard-runtime-transport.ts"
            "$source_dir/dashboard-item-art.js" "$source_dir/dashboard-items.webp"
            "$source_dir/../castle-wars/management.ts" "$source_dir/dashboard-web.ts" "$source_dir/dashboard-pvp.ts" "$source_dir/dashboard-public-pvp.ts" "$source_dir/dashboard-pvp-bridge.js" "$source_dir/dashboard-presentation.ts" "$source_dir/dashboard-quests.ts"
            "$source_dir/duel-archive.ts" "$source_dir/duel-capture.ts"
            "$source_dir/dashboard-travel-map.ts" "$source_dir/dashboard-travel-route.ts" "$source_dir/dashboard-map-bookmarks.ts" "$source_dir/world-map/"*.bin
            "$source_dir/../sdk/navgrid/"{navgrid.bin.gz,format.ts,requirements.ts,obj-tables.json,travel-capabilities.ts,planner-client.ts,transports.json}
            "$source_dir/../server/content/maps/"{labels.txt,*.jm2}
            "$source_dir/../server/content/scripts/player/interfaces/questlist.if" "$source_dir/../server/content/pack/interface.pack"
        )
        ;;
    worker)
        # ExecStartPost records the new stamp after the service starts.
        worker_stamp_version='Fleet Desk worker restart inputs v17'
        if [[ "$3" == changed ]]; then
            if [[ ! -r "$stamp" ]] || ! IFS= read -r installed_version < "$stamp" ||
                [[ "$installed_version" != "$worker_stamp_version" ]]; then
                exit 1
            fi
        fi
        # Only dependencies of the long-lived worker, pathfinder and client
        # belong here. The worker reloads plan policy and starts task scripts
        # from the selected release on demand.
        files=(
            "$source_dir/dashboard-worker.ts" "$source_dir/dashboard-pathfinder.ts" "$source_dir/dashboard-toolkit-planner.ts"
            "$source_dir/dashboard-runtime.ts" "$source_dir/dashboard-monitor.ts"
            "$source_dir/dashboard-runtime-api.ts" "$source_dir/dashboard-runtime-transport.ts"
            "$source_dir/dashboard-task-policy-contract.ts"
            "$source_dir/dashboard-task-activity.ts" "$source_dir/dashboard-revisions.ts"
            "$source_dir/dashboard-task-update.ts" "$source_dir/task-update-safety.ts"
            "$source_dir/dashboard-activity.ts" "$source_dir/dashboard-control-mode.ts" "$source_dir/dashboard-session.ts" "$source_dir/dashboard-inventory.ts"
            "$source_dir/dashboard-diagnostics.ts" "$source_dir/dashboard-live-state.ts" "$source_dir/dashboard-audit.ts" "$source_dir/dashboard-audit-schema.ts"
            "$source_dir/dashboard-audit-insights.ts" "$source_dir/dashboard-last-activity.ts" "$source_dir/hosted-bot.ts"
            "$source_dir/dashboard-fleet-stats.ts" "$source_dir/dashboard-quests.ts"
            "$source_dir/dashboard-demo.ts" "$source_dir/dashboard-roster.ts" "$source_dir/dashboard-plan-runner.ts"
            "$source_dir/dashboard-commands.ts" "$source_dir/dashboard-command-actions.ts" "$source_dir/bank-locations.ts"
            "$source_dir/dashboard-travel-supplies.ts" "$source_dir/../sdk/travel-supplies.ts" "$source_dir/../sdk/travel-cost.ts"
            "$source_dir/../sdk/actions.ts" "$source_dir/../sdk/combat-target-guard.ts" "$source_dir/../sdk/index.ts" "$source_dir/../sdk/trade-helpers.ts"
            "$source_dir/../sdk/npc-reach.ts" "$source_dir/../sdk/obstacle.ts"
            "$source_dir/../server/content/pack/obj.pack"
            "$source_dir/dashboard-runtime-groups.ts" "$source_dir/dashboard-runtime-pools.ts"
            "$source_dir/runtime-task-host.ts" "$source_dir/runtime-task-worker.ts"
            "$source_dir/fleet-task.ts" "$source_dir/shared-entry.ts" "$source_dir/shared-tasks.ts" "$source_dir/adapter-compatibility.ts" "$source_dir/adapter-release.ts" "$source_dir/fletching-selection.ts"
            "$source_dir/../sdk/execution-context.ts" "$source_dir/../sdk/local-sdk-frames.ts"
            "$source_dir/runtime-profile.ts" "$source_dir/fleet-health.ts"
            "$source_dir/../sdk/state-lookups.ts" "$source_dir/../sdk/planner-memory.ts"
            "$source_dir/../server/webclient/src/lite/native-session.ts"
            "$source_dir/../sdk/audit-trace.ts"
            "$source_dir/../sdk/"pathfinding*.ts "$source_dir/../sdk/collision-data.json"
            "$source_dir/../server/vendor/rsmod-pathfinder/rsmod-pathfinder.js" "$source_dir/../server/vendor/rsmod-pathfinder/rsmod_bg.wasm"
            "$source_dir/../sdk/inventory-command.ts" "$source_dir/../sdk/fleet-telemetry.ts"
            "$source_dir/fleet-gateway.ts" "$source_dir/../sdk/state-stream.ts"
            "$source_dir/../sdk/chat-history.ts" "$source_dir/../sdk/chunking.ts"
            "$source_dir/../server/gateway/"{gateway,types,traffic,state-fanout,state-patches}.ts
            "$source_dir/../server/engine/src/util/"{MemoryDiagnostics,NetworkPressure}.ts
            "$source_dir/../server/webclient/src/lite/runner.ts" "$source_dir/../server/webclient/src/lite/pool.ts"
            "$source_dir/../server/webclient/src/lite/session.ts" "$source_dir/../server/webclient/src/lite/net/GameConnection.ts"
            "$source_dir/../server/webclient/src/lite/LiteClient.ts" "$source_dir/../server/webclient/src/lite/actions.ts"
            "$source_dir/../server/webclient/src/lite/protocol/incoming.ts"
            "$source_dir/../server/webclient/src/bot/StateCollector.ts" "$source_dir/../server/webclient/src/bot/quest-journal.ts"
        )
        # A release manifest or native source change activates the new pathfinder.
        lite_dir="$source_dir/../server/lite-rust"
        files+=("$lite_dir/Cargo.toml" "$lite_dir/Cargo.lock"
            "$source_dir/../server/webclient/src/lite/NativeWorker.ts"
            "$source_dir/../server/webclient/src/lite/net/login-config.ts")
        while IFS= read -r -d '' input; do files+=("$input"); done < <(
            find -L "$lite_dir/src" -type f -name '*.rs' -print0 | LC_ALL=C sort -z
        )
        files+=("$source_dir/../server/webclient/src/wordfilter/WordFilter.ts")
        while IFS= read -r -d '' input; do files+=("$input"); done < <(
            find -L "$source_dir/../server/webclient/src/lite" -maxdepth 1 -name 'native-*.ts' ! -name '*.test.ts' -print0 | LC_ALL=C sort -z
        )
        native_dir="$source_dir/../sdk/native-pathfinder"
        files+=("$source_dir/../server/vendor/native-pathfinder/manifest.json" "$native_dir/Cargo.toml" "$native_dir/Cargo.lock")
        while IFS= read -r -d '' input; do files+=("$input"); done < <(
            find -L "$native_dir/src" -type f -print0 | LC_ALL=C sort -z
        )
        files+=("$source_dir/../server/content/pack/loc.pack")
        # The running toolkit planner validates committed transport catalogs over IPC.
        while IFS= read -r -d '' input; do files+=("$input"); done < <(
            find -L "$source_dir/../sdk/navgrid" -maxdepth 1 -type f ! -name '*.test.ts' ! -name transports.json -print0 | LC_ALL=C sort -z
        )
        while IFS= read -r -d '' input; do files+=("$input"); done < <(
            find -L "$source_dir/../server/content/scripts" -type f -name '*.loc' -print0 | LC_ALL=C sort -z
        )
        ;;
    *) exit 2 ;;
esac
# The offline release check uses the same ownership list without recording a stamp.
if [[ "$3" == inputs ]]; then
    printf '%s\0' "${files[@]}"
    exit 0
fi
revision=$(sha256sum -- "${files[@]}")
if [[ "$role" == worker ]]; then
    revision="$worker_stamp_version"$'\n'"$revision"
fi

case "$3" in
    changed)
        [[ ! -f "$stamp" || $(cat -- "$stamp") != "$revision" ]]
        ;;
    record)
        temp=$(mktemp "$stamp.XXXXXX")
        trap 'rm -f -- "$temp"' EXIT
        printf '%s\n' "$revision" > "$temp"
        mv -- "$temp" "$stamp"
        ;;
    *) exit 2 ;;
esac
