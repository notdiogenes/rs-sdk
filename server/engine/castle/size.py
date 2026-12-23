"""Compare runtime data on disk. Exclude editors, map viewer and build caches."""

import json
import sys
from pathlib import Path


def measure(engine, web):
    pack = engine / "data/pack"
    maps = pack / ".cache/maps-server.zip"
    main = list(pack.glob("main_file_cache.*"))
    config = [pack / "client" / name for name in ("title", "interface", "config")]
    scripts = [pack / "server" / ("script." + ext) for ext in ("dat", "idx")]
    runtime = (
        main + config + [maps] + [p for p in (pack / "server").glob("*") if p.is_file()]
    )

    def size(paths):
        return sum(p.stat().st_size for p in paths)

    return {
        "main_cache": size(main),
        "maps": maps.stat().st_size,
        "scripts": size(scripts),
        "pack": size(runtime),
        "client_js": (web / "client.js").stat().st_size,
        "worker_js": (web / "ondemandworker.js").stat().st_size,
    }


base = Path(sys.argv[1])
out = Path("castle/out")
small = out / "engine"
print(
    json.dumps(
        {
            "original": measure(base, base.parent / "webclient/out/standard"),
            "castle": measure(small, small / "client"),
            "clean_package": sum(
                p.stat().st_size for p in out.rglob("*") if p.is_file()
            ),
        },
        indent=2,
    )
)
