#!/usr/bin/env bash
# Run after the standard webclient and engine builds. No user data in this archive.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
dest=$PWD/control/bench/pvp
# dashboard-pvp.ts rewrites this exact worker URL into the authenticated bridge.
if [[ ${1:-} != --engine-only ]] && ! grep -Fq 'new URL("./ondemandworker.js", import.meta.url)' server/webclient/out/standard/client.js; then
    echo 'Rebuild the standard client with BUILD_MODE=standard bun run build:dev in server/webclient.' >&2
    exit 1
fi
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
# A controller-only release keeps the exact published scripts, cache and client.
# The training cache is trimmed and cannot replace the playable cache.
if [[ ${1:-} == --engine-only ]]; then
    cat "$dest"/fleet-pack/part-?? > "$stage/fleet-runtime.tar.gz"
    (cd "$stage" && sha256sum --check "$dest/fleet-runtime.sha256")
    tar --no-same-owner -xzf "$stage/fleet-runtime.tar.gz" -C "$stage"
fi
engine="$stage/server/engine"
mkdir -p "$engine/data/pack/server/maps" "$stage/server/webclient/out/standard"
(
    cd server/engine
    mkdir -p "$engine/engine"
    cp src/3rdparty/bzip2-wasm/*/bzip2.wasm "$engine/engine/"
    bun build tools/lockstep/manual.ts --target=bun --define FLEET_PVP_BUILD=true --outfile "$engine/engine/manual.js"
    if [[ ${1:-} != --engine-only ]]; then
        cp -r data/pack/{client,server,ondemand.zip,main_file_cache.dat,main_file_cache.idx{0,1,2,3,4}} "$engine/data/pack/"
        DELAYS="$engine/data/pack/server/frame-delays.dat" bun -e "
            import AnimFrame from './src/cache/graphics/AnimFrame.ts';
            AnimFrame.load();
            const delays = new Uint8Array(AnimFrame.instances.length);
            AnimFrame.instances.forEach((f,i) => delays[i] = f.delay);
            await Bun.write(process.env.DELAYS, delays);
            process.exit(0);"
    fi
    python3 - "$engine" <<'PY'
from pathlib import Path
import sys, zipfile
with zipfile.ZipFile('data/pack/.cache/maps-server.zip') as z:
    for col, row in [(47, 58)] + [(c, r) for c in (48, 49) for r in range(54, 59)]:
        for name in (f'm{col}_{row}', f'l{col}_{row}'):
            (Path(sys.argv[1])/'data/pack/server/maps'/name).write_bytes(z.read(name))
PY
)
if [[ ${1:-} != --engine-only ]]; then
    bun build control/bench/pvp/seed.mjs --target=bun --outdir "$stage/control/bench/pvp"
    cp server/webclient/out/standard/{client.js,ondemandworker.js,tinymidipcm.wasm} "$stage/server/webclient/out/standard/"
fi
cd "$dest"
tar --sort=name --mtime=@0 --owner=0 --group=0 -czf fleet-runtime.tar.gz -C "$stage" server control
mkdir -p fleet-pack
# Keep chunk boundaries stable on controller updates so unchanged data stays unchanged in Git.
if [[ ${1:-} == --engine-only ]]; then
    python3 - <<'PYTHON'
from pathlib import Path
parts = sorted(Path('fleet-pack').glob('part-??'))
with open('fleet-runtime.tar.gz', 'rb') as src:
    for part in parts:
        part.write_bytes(src.read(part.stat().st_size if part != parts[-1] else -1))
PYTHON
else
    rm -f fleet-pack/part-??
    split -n 15 -d fleet-runtime.tar.gz fleet-pack/part-
fi
sha256sum fleet-runtime.tar.gz > fleet-runtime.sha256
rm fleet-runtime.tar.gz
