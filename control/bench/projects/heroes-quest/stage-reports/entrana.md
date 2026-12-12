# Passage to Entrana

[Mainland replay 141009404381965](../evidence/entrana-ferry1.json) on [d4f6b63](https://github.com/notdiogenes/rs-sdk/commit/d4f6b63910cad35555994dcbdcf6d1d62c96d7e3) reached Monk 657 and chose the affirmative reply. At tick 520 the controller reported a quest change while interface 3281 was open. The [sailing procedure](../../../../../server/content/scripts/interface_boat/scripts/sail.rs2) hides the tabs. The [client](../../../../../server/webclient/src/bot/StateCollector.ts) omits both the journal and points without the quest tab. The [voyage check](../../../../tasks/quests/heroes-quest/state.ts) waits for both fields to return and checks the life before continuing. Any observed change still fails the controller.

The [suite builder](../entrana_cases.py) also defines the guild shortcut through ice-kit for worn, packed and banked gloves. The [verifier](../heroes_entrana.py) requires both checkpoints in one invocation and a saved shore checkpoint after reload. The plan alone earns no gate credit.

## Deck and shore replays

Campaign 193 on [87e43ac](https://github.com/notdiogenes/rs-sdk/commit/87e43ac08182086c0ffb8f1e3860ef868e5a8879) exercised four saved starts. These seeded replays add no fresh gate credit.

| Starting state | Fixture seed | Result |
| --- | --- | --- |
| [Aboard](../evidence/entrana-deck2.json) | 163746007710984 | Ready on shore at tick 22, verified after reload |
| [Ashore](../evidence/entrana-shore2.json) | 43435912943780 | Ready at tick 19, verified after reload |
| [Restricted gear on deck](../evidence/entrana-restricted2.json) | 25386325891887 | Expected mainland bank requirement at tick 13 |
| [Full pack on shore](../evidence/entrana-full2.json) | 153908022364517 | Expected mainland bank requirement at tick 12 |

[Mainland seed 141009404381965](../evidence/entrana-ferry2.json) reached the bank, then failed at tick 296 when the route planner could not confirm the glider landing. The [dock approach](../../../../tasks/quests/heroes-quest/entrana.ts) now walks on the surface and checks the actual location before contacting the monk.

## Surface route replays

[Build e14d70e](https://github.com/notdiogenes/rs-sdk/commit/e14d70e1c20ba586507fcfd7fffe115fad9c8786) · Campaign seed 193 · Verified replays · Zero fresh passes

The same mainland seed 141009404381965 passed on the surface route. [Walk and reload](../evidence/entrana-walk5.json).
