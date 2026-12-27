#!/usr/bin/env bash
# Remote half of connect.sh. Never edit the checkout or change a fleet service.
set -euo pipefail
umask 077
repo=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
mode=${1:-}
revision=${2:-}
if [[ ! "$revision" =~ ^[0-9a-f]{40}$ ]] || ! git -C "$repo" cat-file -e "$revision^{commit}"; then
    echo 'The requested revision is missing from the sync checkout.' >&2
    exit 1
fi
export PATH="$HOME/.bun/bin:$PATH"
base="${XDG_CACHE_HOME:-$HOME/.cache}/rs-sdk-arena"
mkdir -p "$base"
exec 9>"$base/arena.lock"
flock -n 9 || { echo 'An arena is already running for this user.' >&2; exit 1; }
version=$(bun --version)
inputs=(package.json bun.lock tsconfig.json sdk server/engine server/webclient control/bench/pvp control/bench/script-project
        server/content/maps/free2play.csv server/content/maps/multiway.csv)
source_id=$(git -C "$repo" ls-tree "$revision" -- "${inputs[@]}" server/content | git hash-object --stdin)
release="$base/$source_id-$version"

check_memory() {
    local available
    available=$(awk '/^MemAvailable:/ {print int($2/1024)}' /proc/meminfo)
    if [[ -z "$available" || "$available" -lt 1024 ]]; then
        echo "Arena deferred. Available memory ${available:-unknown} MiB, target 1024 MiB." >&2
        exit 1
    fi
}
check_memory
case "$mode" in
    check)
        if [[ ! -f "$release/.prepared" ]]; then exit 10; fi
        ;;
    prepare)
        expected=${3:-}
        [[ "$expected" =~ ^[0-9a-f]{64}$ ]] || exit 2
        scratch=$(mktemp -d "$base/.prepare-XXXXXXXX")
        trap 'rm -rf -- "$scratch"' EXIT
        cat > "$scratch/game.tar.gz"
        (cd "$scratch" && printf '%s  game.tar.gz\n' "$expected" | sha256sum --check --strict)
        if [[ -f "$release/.prepared" ]]; then exit 0; fi
        git -C "$repo" archive "$revision" -- "${inputs[@]}" | tar -x -C "$scratch"
        (
            cd "$scratch"
            tar -xzf game.tar.gz -C server/engine/data
            rm game.tar.gz
            export HUSKY=0 PUPPETEER_SKIP_DOWNLOAD=true
            for dir in . server/engine server/webclient; do
                (cd "$dir" && bun install --frozen-lockfile)
            done
            (cd server/webclient && BUILD_MODE=standard bun run build:dev)
            touch .prepared
        )
        mv -T "$scratch" "$release"
        trap - EXIT
        ;;
    play)
        [[ -f "$release/.prepared" ]] || exit 10
        cd "$release"
        echo "Starting private arena at $revision"
        exec python3 control/bench/pvp/arena.py
        ;;
    *) exit 2 ;;
esac
