"""Synthetic Achietties entry saves for sdk/test/utils/save-generator.ts."""

# server/content/pack/varp.pack and scripts/general/configs/quest.constant.
# login_logout/login.rs2 calls update_questlist. general/scripts/quests.rs2
# recounts points from quest progress, including only one point for either gang.
# Never set qp (101) directly. Always verify the observed total after login.
_OTHER_QUESTS = {
    144: 100, 62: 6, 150: 160,       # Romeo and Juliet, Goblin Diplomacy, Grand Tree (15)
    80: 4, 32: 3, 60: 3,             # Druidic Ritual, Ernest, Sheep Herder (12)
    178: 3, 192: 2, 130: 4, 222: 30, # Vampire, Murder Mystery, Black Knights, Demon (12)
    17: 14, 31: 100, 29: 2,          # Fight Arena, Doric, Cook (4)
}
_GANG = {"phoenix": 146, "black-arm": 145}


def make_seed(gang, missing=None):
    """Start at 55 QP (54 for 'points'), journal 0, with no items or money."""
    if gang not in _GANG:
        raise ValueError(f"Unknown gang {gang!r}")
    varps = {**_OTHER_QUESTS, 188: 0, 147: 6, 14: 7, 176: 10, _GANG[gang]: 10 if gang == "phoenix" else 4}
    # 43 other + Lost City 3 + Merlin 6 + Dragon 2 + Shield 1 = 55.
    # Replace missing QP with Witch's Potion (1), Pirate's Treasure (2)
    # and Prince Ali Rescue (3) to isolate each prerequisite failure.
    if missing == "points":
        del varps[29]  # Cook's Assistant
    elif missing is not None:
        replacements = {
            "shield": (_GANG[gang], {67: 3}),
            "lost-city": (147, {273: 110}),
            "merlin": (14, {67: 3, 71: 4, 273: 110}),
            "dragon": (176, {71: 4}),
        }
        if missing not in replacements:
            raise ValueError(f"Unknown prerequisite {missing!r}")
        excluded, replacement = replacements[missing]
        del varps[excluded]
        varps.update(replacement)
    return {
        "position": {"x": 2904, "z": 3510, "level": 0},  # m45_54, east of NPC 796
        "varps": varps,
        "skills": {"Attack": 70, "Defence": 70, "Strength": 70, "Hitpoints": 70,
                   "Magic": 70, "Prayer": 43, "Mining": 50, "Fishing": 53, "Cooking": 53,
                   "Herblore": 25, "Crafting": 31, "Woodcutting": 36, "Agility": 25},
        "bank": [], "inventory": [], "equipment": [], "coins": 0,
    }
