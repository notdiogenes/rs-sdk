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
    mkdir -p "$engine/engine"
    cp src/3rdparty/bzip2-wasm/*/bzip2.wasm "$engine/engine/"
    bun build tools/lockstep/manual.ts --target=bun --define FLEET_PVP_BUILD=true --outfile "$engine/engine/manual.js"
    cp -r data/pack/{client,server,ondemand.zip,main_file_cache.dat,main_file_cache.idx{0,1,2,3,4}} "$engine/data/pack/"
    DELAYS="$engine/data/pack/server/frame-delays.dat" bun -e "
        import AnimFrame from './src/cache/graphics/AnimFrame.ts';
        AnimFrame.load();
        const delays = new Uint8Array(AnimFrame.instances.length);
        AnimFrame.instances.forEach((f,i) => delays[i] = f.delay);
        await Bun.write(process.env.DELAYS, delays);
        process.exit(0);"
    python3 - "$engine" <<'PY'
from pathlib import Path
import sys, zipfile
with zipfile.ZipFile('data/pack/.cache/maps-server.zip') as z:
    for row in range(54, 59):
        for name in (f'm48_{row}', f'l48_{row}'):
            (Path(sys.argv[1])/'data/pack/server/maps'/name).write_bytes(z.read(name))
PY
)
bun build control/bench/pvp/{arena-bot,seed}.mjs --target=bun --outdir "$stage/control/bench/pvp"
cp server/webclient/out/standard/{client.js,ondemandworker.js,tinymidipcm.wasm} "$stage/server/webclient/out/standard/"
cd "$dest"
tar --sort=name --mtime=@0 --owner=0 --group=0 -czf fleet-runtime.tar.gz -C "$stage" server control
mkdir -p fleet-pack
rm -f fleet-pack/part-??
split -n 15 -d fleet-runtime.tar.gz fleet-pack/part-
sha256sum fleet-runtime.tar.gz > fleet-runtime.sha256
rm fleet-runtime.tar.gz
