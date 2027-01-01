# Wilderness qualification for patched v16.5

**Frontier uses patched v16.5 for Deathmatch and Pursuit.** Escape remains the default and runs v15. In [Browser Full Combat](../../../../dashboard-browser-api.ts), select Deathmatch to keep fighting or Pursuit to chase a fleeing opponent. Both require a hit and matching native retaliation. A duel still uses the v16.5 Duel Arena policy.

The project owner accepted the loss of one native-kit win in exchange for 58 more matched wins overall. This [Deathmatch release](../../../../../server/webclient/src/bot/v165-candidate.ts) is a one-time override. The [Referee result](comparison.json) remains 5/6 with `passed: false`. The checks and original fight records are unchanged.

## Referee results

The [local Referee](../../v165_wilderness_referee.py) recorded [3,584 fights on 384 fresh seeds](comparison.json). Each role had 512 matched starts per policy against v15.3 and v16.3, with both seats at Wilderness levels 22 and 30. A win counts for Deathmatch, a living disengagement for Escape and a knockout for Pursuit. A timeout scores zero.

| Role | v15 | Patched v16.5 | Difference in percentage points (97.5% interval) | Timeouts, old → new | Checks passed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Deathmatch | 192 | 250 | +11.33 (+6.05 to +16.60) | 0 → 0 | 5/6 |
| Escape | 328 | 301 | −5.27 (−8.59 to −1.95) | 6 → 7 | 1/6 |
| Pursuit | 137 | 341 | +39.84 (+31.25 to +47.85) | 8 → 1 | 6/6 |

In 128 direct starts per policy and role, v15 and patched v16.5 respectively recorded 47 and 84 Deathmatch wins, 36 and 85 escapes, and 34 and 82 pursuit knockouts. Each direct chase contributes to both role scores and counts once toward the fight total.

The six checks apply separately within each role. Require a positive lower bound on the paired improvement, no decline at either level, no decline against either opponent, no decline in any kit category, a direct advantage and no additional matched timeouts. The [paired bootstrap](../../v164_recheck.py) resamples opening seeds within level, keeping seats and opponents together. Intervals are per role. The [existing multi-venue gates](../../v164_equipment_referee.py) are unchanged.

- Deathmatch lost one native-kit win (59 to 58 of 64). The only changed native outcome was [seed 4138110031](deathmatch30-4138110000.json.gz), side 1 against v16.3. The no-kit-loss check uses the observed count.
- Escape won the direct comparison but regressed at both levels, against both opponents and in every kit category. It also added one timeout.
- Pursuit improved from 99 to 144 knockouts at level 22 and from 38 to 197 at level 30. All four kit categories improved.

## Reproduction

From the [PvP benchmark directory](../..), use the [training setup](../../AUTONOMOUS.md) and run the following commands.

```sh
python3 v165_wilderness_referee.py
python3 v165_field_parity.py deathmatch
python3 v165_field_parity.py escape
python3 v165_pursuit_parity.py
```

The first command validates archived starts, outcomes and hashes and recalculates the report. Append `run` to regenerate the simulations. The [field replays](../../v165_field_parity.py) compare the registered Frontier Browser controller with [512 patched v16.5 Deathmatch starts](deathmatch-parity.json) and [512 v15 Escape starts](escape-parity.json). The final command replays the [shipping hunter](../../../../../server/webclient/src/bot/v165-candidate.ts) on all [512 matched pursuit starts](pursuit-parity.json), checking action digests, durations and outcomes. It exercises the policy in the simulator. [Browser packet tests](../../../../../server/webclient/src/bot/PvpAssistant.test.ts) cover contact, disarming and Duel restrictions separately.

In the raw records, `v16.4` is the inherited fixture slot loaded with the [v16.5 checkpoint](../model.json). The [retry fixture](../../v165_retry.py) applies the field schedule to Deathmatch only. The chase roles inherit the v16.3 runner and the hunter with movement and blocked-route recovery. Neither chase role uses the equipment selector or retry patch. No weights were trained on these fights.
