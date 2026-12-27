# Death Plateau north-door diagnostic

[Issue #228](https://github.com/notdiogenes/rs-sdk/issues/228) · [N01 and N02](../../../../../docs/agents/fleet-desk-bench-suite.md#mandatory-scenarios) · [Path applicability](../stage-reports/applicability.md) · [Manifest](suite.json)

The [earlier path and equipment handoff](../evidence/path--equipment/228-stocked-start/ordered-events.json) records Tenzing’s map, 3450 coins, ale and the special. The [fixture](adapter.py) places that kit at (2821,3555,0) inside the hut, with quest variables 314/315/316 at 10/7/51200. At this point [the north door permits passage](../../../../../server/content/scripts/quests/quest_death/scripts/quest_death.rs2), and [the ordinary controller](../../../../../control/tasks/quests/tenzing-path.ts) must cross the door and stile before scouting.

- The clean case observes normal OPLOC1 handling and the scouting boundary.
- The north-miss case requires the native [canTravel check](../../../../../server/engine/src/engine/GameMap.ts) to reject the direct north step from (2820,3557,0) to (2820,3558,0) while the door is present. The [private preload](engine.mjs) lets [OpLocHandler](../../../../../server/engine/src/network/game/client/handler/OpLocHandler.ts) validate the exact interaction and return its actual result. It withholds scheduling that one 3746 interaction, then immediately restores the scheduler. The same actor must make one fresh accepted retry from inside the hut. The controller receives no fixture instructions.
- Native observations require the ground-floor north exit, the stile landing at (2817,3564,0) and path 7 until the scouting zone. A recross after the first confirmed landing stays in the trace and must resolve before the stile. The SDK must independently show fresh revisions, ordered dispatches and a single map handoff at (2866,3609,0). The [private task observer](../boundary.mjs) stops at this handoff. The reload must preserve 10/8/51200, all inventory, zero points and empty bank and equipment.

## Verification

The [handler tests](test_navigation.mjs) and [runner contract tests](test_navigation.py) use local stubs. No gameplay result is claimed from these tests. Run each [targeted case](suite.json) separately in a clean prepared pinned checkout. The unfiltered path and adjacent pairs remain outside this diagnostic.

```sh
project=control/bench/projects/death-plateau/navigation
node --test "$project/test_navigation.mjs"
python3 -B "$project/test_navigation.py" -v
for case_id in clean north-miss
do
  python3 -B control/bench/script-project/main.py run "$project/suite.json" path \
    "/path/to/new/private/output/$case_id" --candidate "$PWD" --engine "$PWD" \
    --lockstep --case "$case_id" --seed 228 || break
done
```

The two targeted lockstep runs completed through reload. Both the [clean route](../test-reports/clean.md#north-door) and the [missed interaction](../test-reports/N02.md) crossed back into the hut once before the stile. [N01 side and plane checks](../test-reports/N01.md)

The [approach repair](../test-reports/N02.md#diagnosis-and-replays) eliminated the extra crossing on the same [clean](evidence/228-final-clean/001-clean.json) and [missed](evidence/228-final-north-miss/001-north-miss.json) fixtures. Both verified path 8 through reload. The observed difference concerns the north door. The east-door route is separate.
