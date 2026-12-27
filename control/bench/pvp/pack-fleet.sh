#!/usr/bin/env bash
# Run after the standard webclient and engine builds. No user data in this archive.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
dest=$PWD/control/bench/pvp
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
engine="$stage/server/engine"
mkdir -p "$engine/data/pack/server/maps" "$stage/server/webclient/out/standard"
(
    cd server/engine
    for name in src/server/{login/Login,logger/Logger,friend/Friend}Thread.ts src/engine/OnDemandThread.ts; do
        path="$engine/${name#src/}"
        bun build --target=bun "$name" --outfile "$path"
        cp src/3rdparty/bzip2-wasm/*/bzip2.wasm "$(dirname "$path")"
    done
    bun build tools/lockstep/manual.ts --target=bun --outfile "$engine/engine/manual.js"
    cp -r data/pack/{client,server,ondemand.zip,main_file_cache.dat,main_file_cache.idx{0,1,2,3,4}} "$engine/data/pack/"
    python3 - "$engine" <<'PY'
from pathlib import Path
import sys, zipfile
with zipfile.ZipFile('data/pack/.cache/maps-server.zip') as z:
    for name in ('m48_54', 'l48_54', 'm48_55', 'l48_55'):
        (Path(sys.argv[1])/'data/pack/server/maps'/name).write_bytes(z.read(name))
PY
)
bun build control/bench/pvp/{arena-bot,seed}.mjs --target=bun --outdir "$stage/control/bench/pvp"
cp server/webclient/out/standard/{client.js,ondemandworker.js,tinymidipcm.wasm} "$stage/server/webclient/out/standard/"
cd "$dest"
tar --sort=name --mtime=@0 --owner=0 --group=0 -czf fleet-runtime.tar.gz -C "$stage" server control
mkdir -p fleet-pack
rm -f fleet-pack/part-??
split -b 1400000 -d fleet-runtime.tar.gz fleet-pack/part-
sha256sum fleet-runtime.tar.gz > fleet-runtime.sha256
rm fleet-runtime.tar.gz
