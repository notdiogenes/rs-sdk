"""Shared local-world connections for the Issue #182 replays."""

import json
import os
from pathlib import Path
import re
import subprocess
import urllib.request

repo = Path(__file__).resolve().parents[3]
candidate = Path(os.environ.get("REGICIDE_BENCH_CANDIDATE", repo)).resolve()
engine = Path(os.environ.get("REGICIDE_BENCH_ENGINE", candidate)).resolve()
output = Path(os.environ["REGICIDE_BENCH_OUTPUT"]).resolve()
bun = os.environ.get("REGICIDE_BENCH_BUN", "bun")
quest_dialogue = re.compile(r"messenger|King Lathas|north west of the forest|well of voyage", re.I)
local_http = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def profile_name(world):
    return f"{os.environ['REGICIDE_BENCH_PROFILE_PREFIX']}w{world}"


def get_state(row):
    url = f"http://127.0.0.1:{7800 + row['world']}/state/{row['account']}"
    try:
        with local_http.open(url, timeout=2) as response:
            return json.load(response).get("state")
    except (OSError, ValueError):
        return None


def snapshot(state):
    player = state.get("player") or {}
    journal = state.get("questJournal") or {}
    return {
        "tick": state["tick"], "inGame": state.get("inGame"),
        "tile": [player.get("worldX"), player.get("worldZ"), player.get("level")],
        "hp": player.get("hp"), "maxHp": player.get("maxHp"), "lifeId": player.get("lifeId"),
        "regicide": journal.get("8576"), "undergroundPass": journal.get("9927"),
        "questPoints": state.get("questPoints"), "dialogOpen": (state.get("dialog") or {}).get("isOpen"),
        "modal": state.get("modalInterface"),
        "skills": {skill["name"]: skill.get("baseLevel") for skill in state.get("skills", [])},
        "inventory": [[item["id"], item["count"]] for item in state.get("inventory", [])],
        "equipment": [[item["slot"], item["id"], item["count"]] for item in state.get("equipment", [])],
        "dialogues": [entry for entry in state.get("recentDialogs", [])
                      if quest_dialogue.search(" ".join(entry.get("text", [])))],
        "journalText": (state.get("openQuestJournal") or {}).get("text"),
    }


def stop(process):
    if process is None or process.poll() is not None:
        return
    process.terminate()
    try:
        process.wait(timeout=8)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait()
