"""Validate the follow decoder against December 29-format capture ZIPs."""
import argparse
import json
import zipfile
from recorder import Follow


def replay(path):
    follow = Follow("Goondelf", 384, 64)
    ticks = visible = discontinuities = 0
    with zipfile.ZipFile(path) as archive:
        expected = json.loads(archive.read("summary.json"))
        for line in archive.open("stream.jsonl"):
            _, _, direction, msg = json.loads(line)
            if direction != "recv":
                continue
            if msg["t"] == "roster":
                follow.apply_roster(msg)
            elif msg["t"] == "tick" and follow.center is not None:
                _, gap, _ = follow.apply_tick(msg)
                ticks += 1
                visible += int(follow.visible)
                discontinuities += int(gap is not None)
    assert ticks == expected["ticks"], (ticks, expected["ticks"])
    assert visible == expected["subject_visible_ticks"], (visible, expected["subject_visible_ticks"])
    assert discontinuities == 0, discontinuities
    print(f"{path}: ticks={ticks}, visible={visible}, discontinuities={discontinuities}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", nargs="+")
    for path in parser.parse_args().archives:
        replay(path)
