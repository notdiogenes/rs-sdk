"""Restore verified gameplay saves for the four synthetic replay characters."""

import argparse
import base64
import hashlib
import json
from pathlib import Path
import zlib


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("record", type=Path)
    parser.add_argument("offline_save_directory", type=Path)
    args = parser.parse_args()

    accounts = json.loads(args.record.read_text())["accounts"]
    names = set(accounts)
    if not any(names == {f"{prefix}{index:02}" for index in range(1, 5)} for prefix in ("bxreplay", "bxcont")):
        raise ValueError("Expected a complete Biohazard replay or continuous cohort.")

    profiles = {}
    for name in sorted(names):
        checkpoint = accounts[name]["lastSavedProfile"]
        data = base64.b64decode(checkpoint["base64"], validate=True)
        if (data[:2] != bytes.fromhex("2004")
                or hashlib.sha256(data).hexdigest() != checkpoint["sha256"]
                or zlib.crc32(data[:-4]) != int.from_bytes(data[-4:], "big")):
            raise ValueError(f"Invalid persisted profile for {name}.")
        path = args.offline_save_directory / f"{name}.sav"
        if path.exists():
            raise FileExistsError(f"Refusing to overwrite {path}")
        profiles[path] = data

    args.offline_save_directory.mkdir(parents=True, exist_ok=True)
    for path, data in profiles.items():
        with path.open("xb") as output:
            output.write(data)
        print(path)


if __name__ == "__main__":
    main()
