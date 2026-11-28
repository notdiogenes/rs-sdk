#!/usr/bin/env bash
# Install a source-matched Lite worker for the checked-out Fleet Desk release.
set -euo pipefail
umask 077
repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
config=${RS_CONTROL_CONFIG_DIR:-"$HOME/.config/rs-sdk-control"}
if [[ $# == 2 && $1 == --binary ]]; then
    binary=$(realpath -- "$2")
elif [[ $# != 0 ]]; then
    echo "Usage: bash control/install-native-lite.sh [--binary /path/to/lite-client-rust]" >&2
    exit 2
fi
tree=$(git -C "$repo" rev-parse --verify HEAD:server/lite-rust)
directory="$config/lite-releases/$tree"
file="$directory/lite-client-rust"
if [[ -x "$file" && $("$file" --source-tree) == "$tree" ]]; then
    echo "Native Lite release $tree is installed."
    exit 0
fi
mkdir -p -- "$directory"
stage=$(mktemp -d "$directory/.install-XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
if [[ -z ${binary:-} ]]; then
    cargo_bin=$(command -v cargo || true)
    cargo_bin=${cargo_bin:-"$HOME/.cargo/bin/cargo"}
    if [[ ! -x "$cargo_bin" ]]; then
        echo "Install Cargo, a C compiler and a linker, or supply a matching binary with --binary." >&2
        exit 1
    fi
    mkdir "$stage/source"
    git -C "$repo" archive "$tree" | tar -x -C "$stage/source"
    RS_LITE_SOURCE_TREE="$tree" "$cargo_bin" build --locked --release --manifest-path "$stage/source/Cargo.toml" --target-dir "$stage/target"
    binary="$stage/target/release/lite-client-rust"
fi
if [[ ! -x "$binary" || $("$binary" --source-tree) != "$tree" ]]; then
    echo "The executable does not match the native Lite source at $tree." >&2
    exit 1
fi
install -m 0755 -- "$binary" "$stage/lite-client-rust"
mv -fT -- "$stage/lite-client-rust" "$file"
echo "Installed $file"
