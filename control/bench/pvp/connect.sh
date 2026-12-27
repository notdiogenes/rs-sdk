#!/usr/bin/env bash
# Run on the player's computer. Use standard SSH config for identity and port.
set -euo pipefail
umask 077
if [[ $# != 1 || -z "$1" || "$1" == -* ]]; then
    echo 'Usage: bash control/bench/pvp/connect.sh USER@VPS' >&2
    exit 2
fi
host=$1
repo=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
revision=$(git -C "$repo" rev-parse HEAD)
remote='bash ~/rs-sdk-sync/control/bench/pvp/host.sh'
if ssh "$host" "$remote check $revision" </dev/null; then
    echo 'Reusing the prepared arena.'
else
    status=$?
    if [[ $status != 10 ]]; then exit "$status"; fi
    (
        stage=$(mktemp -d)
        trap 'rm -rf -- "$stage"' EXIT
        echo "Building the game locally from $revision"
        git -C "$repo" archive "$revision" server/engine server/content | tar -x -C "$stage"
        cd "$stage/server/engine"
        HUSKY=0 bun install --frozen-lockfile
        BUILD_VERIFY=false bun --smol tools/pack/Build.ts
        cd data
        tar -czf "$stage/game.tar.gz" pack/server pack/client pack/ondemand.zip \
            pack/main_file_cache.dat pack/main_file_cache.idx{0,1,2,3,4} pack/.cache/maps-server.zip
        if command -v sha256sum >/dev/null; then
            digest=$(sha256sum "$stage/game.tar.gz")
        else
            digest=$(shasum -a 256 "$stage/game.tar.gz")
        fi
        ssh "$host" "$remote prepare $revision ${digest%% *}" < "$stage/game.tar.gz"
    )
fi
exec ssh -tt -o ExitOnForwardFailure=yes -L 127.0.0.1:8790:127.0.0.1:8790 "$host" "$remote play $revision"
