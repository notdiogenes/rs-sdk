# PvP scheduler benchmark

Local Linux test with Bun 1.3.14 and Python 3.12, pinned to logical CPUs 0–3 with `taskset`. The baseline used [the original trainer at c212ad6](https://github.com/notdiogenes/rs-sdk/blob/c212ad6b7dac236c50acefcc184aca46f3e6c2ef/control/bench/pvp/autonomous.py). The timed runs used fresh output directories, one generation per configuration. Timing covers scheduling, staging, simulator startup, fights, record publication and shutdown. Comparison and policy advancement are outside the timer. These are individual local observations. Run `rs-pvp tune` for the target host.

| Runner | Workers | Field jobs | Seeds per task | Tasks | Seconds | Fights/s |
|---|---:|---:|---:|---:|---:|---:|
| Stock | 3 | 2 | 16 | 6 | 106.18 | 16.27 |
| Warm | 3 | 2 | 8 | 12 | 99.57 | 17.36 |
| Warm | 4 | 1 | 8 | 12 | 80.02 | 21.60 |
| Warm | 4 | 1 | 4 | 24 | 102.75 | 16.82 |

The 4-worker, 1-job, 8-seed run took 24.6% less wall time and delivered 32.7% more fights per second than stock. That comparison changes concurrency as well as scheduling. Holding three workers and two field jobs fixed, the optimized runner delivered 6.6% more fights per second. No Oracle VPS timing was collected.

## Replay

Run from this directory on a prepared checkout. The following uses temporary folders, the original nine-policy generation and the same 96 seeds (4140049152–4140049247) in every test.

```sh
taskset -c 0-3 python - <<'PY'
from pathlib import Path
from tempfile import TemporaryDirectory
import speed as s

a = s.a
blocks = a.schedule(12, 8)[0][0]
history = [a.weights(a.initial())]
pool = a.population(history, blocks[0][2], 0, 8)
reference = None
for config in (None, (4, 1, 8), (4, 1, 4), (3, 2, 8)):
    with TemporaryDirectory() as tmp:
        result = s.timed(Path(tmp), config, blocks, pool, history, 3)
        print(result)
        reference = reference or result["digest"]
        assert result["digest"] == reference
PY
```

All 1,728 ordered self-play records per configuration are compared, including recorded actions, wins, deaths, timeouts and ticks. The reference digest is `daf33f0a400b6b7ce124fd420b73f668de5f8848d9c7fa005f4007deda4d0043`.

A separate replay of cycle 0, one round, used the three validation contenders from the saved stock generation. The 4-worker, 1-job, 8-seed replay matched all 1,152 validation records across the three venues. Both ordered panels have digest `0071e6ef0cd8af25d3d7e34f55697d669875c82a97fb7ab15154c4fa34cce7c4`.

## Recovery check

A local launcher upgrade used a paused one-round search, five saved self-play blocks and the earlier validation stage. With the measured [4, 1, 8] profile supplied as a test fixture, `rs-pvp run --auto --cycles 1` rebuilt the missing block. Checksums of all existing fight files stayed unchanged. A recursive comparison of the completed cycle against stock found no differences, including the selected weights and screened-out summary. The full VPS calibration sweep remains machine-specific.
