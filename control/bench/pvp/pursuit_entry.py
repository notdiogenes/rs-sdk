"""Load the pinned pursuit engine, selecting the schedule at cycle boundaries."""

import sys
from pathlib import Path
from unittest.mock import patch

if __name__ == "__main__":
    sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path.cwd())]
import pursuit_search as engine
import search_protocol as protocol

original = engine.cycle


def cycle(root, n, champion, workers, stop, *, benchmark=False):
    if benchmark:
        return original(root, n, champion, workers, stop, benchmark=True)
    protocol.running(root)
    if not protocol.begin(root / f"cycle-{n:06d}", protocol.PURSUIT):
        return original(root, n, champion, workers, stop)
    design = protocol.pursuit_schedule(engine, n, engine.schedule)
    with patch.multiple(
        engine, ROUNDS=len(design[0]), schedule=lambda *args, **kwargs: design
    ):
        return original(root, n, champion, workers, stop)


if __name__ == "__main__":
    with patch.object(engine, "cycle", cycle):
        engine.main()
