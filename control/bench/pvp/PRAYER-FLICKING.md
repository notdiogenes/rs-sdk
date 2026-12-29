# Prayer flicking for PvP training

**December 29 update.** The results below predate the [one-tick prayer drain](../../../server/PATCHES.md#L585-L592). The server now charges the activation tick and preserves accumulated drain when a prayer is deactivated. Remeasure prayer use and attack timing before using the earlier estimates. See the [drain regression](../../../server/engine/test/prayer-drain.test.ts).

## Prior experiment

**Start with the [post-whip rule](prayer-flicking/after-whip.mjs).** Keep the existing policy in charge of attack, movement and protection choice. Allow a flick only after a visible whip swing. In 512 paired starts, Adaptive spent 59.2% less Prayer and preserved all 8,400 outgoing attack ticks and styles. The remaining problem is getting through longer fights on a low reserve. [Paired fights](prayer-flicking/pairs.csv) · [Carryover test](prayer-flicking/series.csv)

## Why a queued attack disappears

Protect from Magic invoked `P_CLEARPENDINGACTION` (2071). The trace shows a pending player spell (93) becoming −1. The engine clears the interaction and closes the modal while keeping the walk queue. A later melee roll can conceal a lost spell. Score the intended style on its due tick, including misses. [Trace](prayer-flicking/evidence.json#L349) · [Trigger](../../../server/engine/src/engine/script/ServerTriggerType.ts#L87) · [Opcode](../../../server/engine/src/engine/script/handlers/PlayerOps.ts#L435-L438) · [Player](../../../server/engine/src/engine/entity/Player.ts#L1102-L1112) · [Roll audit](../../../server/engine/tools/lockstep/combat-audit.ts)

| Inputs around tick 5 | Whip due | Entangle due | Saradomin Strike due |
|---|---:|---:|---:|
| Leave queue alone | 160/160 | 160/160 | 160/160 |
| Toggle on tick 4 | 160/160 | 0/160 | 0/160 |
| Toggle alone on tick 5 | 0/160 | 0/160 | 0/160 |
| Toggle then resubmit attack on tick 5 | 160/160 | 160/160 | 160/160 |
| Resubmit then toggle on tick 5 | 0/160 | 0/160 | 0/160 |
| Toggle on tick 6 | 160/160 | 160/160 | 160/160 |

The [3,360 trials](prayer-flicking/timing.csv) used a whip opener on tick 0, a swing on tick 1, staff equip on tick 2 for Strike, then a request on tick 3. The other seat sent no commands. We tested both seats across 16 seeds from 1935700000, with [five toggle patterns and seven orders](prayer-flicking/evidence.json#L657). The seventh order, prayer before the original tick-3 request, preserved 480/480. After a tick-4 toggle, all 320 queued spells became melee rolls on tick 5. A separate six-input control pushed the last spell to tick 6. Budget **five successful user events** including gear and the primary action. [Overflow trace](prayer-flicking/evidence.json#L349) · [Decoder](../../../server/engine/src/engine/entity/NetworkPlayer.ts#L63-L72) · [Limits](../../../server/engine/src/network/game/client/ClientGameProtCategory.ts)

## First implementation

1. Collect the auxiliary actions from [arenaOpponent](../../../server/engine/tools/lockstep/adaptive-opponent.ts) before dispatch. Instantiate `afterWhip()` once per fighter per fight. Pass `(tick, view, extras, primary)` once before flushing extras, then send the primary last. The [direct loop](../../../server/engine/tools/lockstep/pvp.ts) normally buffers extras immediately. Match the [Lite ordering](fight.mjs#L101-L105) and avoid sending them twice. Keep all referee state out of inference. [Tested reference](prayer-flicking/after-whip.mjs)
2. Require a visible whip swing (4151), one tile of separation, both visible HP values ≥25, points remaining, exactly prayers 10 and 11 plus one protection active, no primary and at most one equip and one protection request. Unknown opponent HP means hold. These are prototype settings. [Rule](prayer-flicking/after-whip.mjs) · [View](../../../server/engine/tools/lockstep/duel-client.ts)
3. Toggle 10 off, 11 off, current protection off, then desired protection on. Keep the optional equip last. On the next observation restore missing boosts once, deduplicating planned clicks and respecting the five-event budget. The prototype skips an over-budget restore. Add telemetry for skipped restores, stale views and partial execution before deployment. [Reference](prayer-flicking/after-whip.mjs)
4. For the next experiment, let the model choose **hold or flick** only inside that eligibility check. Keep attack ordering deterministic. Test low reserves separately. Reject any extra cancellation, delayed or wrong-style roll, weaker boosted hit or loss of correct protection before rewarding lower spend. Compare actual rolls and incoming protection first, then wins, survival, outgoing and incoming DPS, zero-point ticks and doses. [Audit](../../../server/engine/tools/lockstep/combat-audit.ts) · [Prior Entangle study](QUEUE.md)

A protection-only off/on pair every five ticks spent 0 versus 15 points over 100 ticks with just Protect from Magic. With prayers 10 and 11 also active, both held and paired protection spent 45. A four-tick clock tested in combat changed attack timing or style in 12/256 development pairs. [Drain trials](prayer-flicking/evidence.json#L221) · [Development results](prayer-flicking/evidence.json#L592)

## Evidence and release gate

| Frozen policy | Paired starts | Prayer spent per fight, usual → flick | Savings | Wins in each arm | DPS in each arm | Evidence |
|---|---:|---:|---:|---:|---:|---|
| Released Adaptive | 512 | 31.50 → 12.86 | 59.2% | 377 | 4.566 | [Pairs](prayer-flicking/pairs.csv) |
| Combined pressure and interception | 128 | 32.83 → 12.55 | 61.8% | 117 | 4.753 | [Pairs](prayer-flicking/combined.csv) |

All pairs matched on roll tick, seat and style, delivered damage events, duration, HP and result. In one Adaptive pair, the control depleted Prayer while the prototype retained 42. The final melee maximum was 26 versus 29, with 11 damage in both arms. Four Adaptive Lite replays matched direct play over 383 frames and 60 attempted cycles. [Totals](prayer-flicking/evidence.json) · [Exception](prayer-flicking/evidence.json#L557) · [Replays](prayer-flicking/evidence.json#L152) · [Comparator](mobile_compare.py)

**Two three-fight series still ran out of Prayer.** The [fixture](seed.mjs) supplies [no prayer potions](../../../server/engine/tools/lockstep/gear.ts). Adaptive ran out in 1/512 control fights and 0/512 with flicking. Carrying only the tested fighter's remaining whole Prayer points across three otherwise fresh fights, depletion fell from 122/128 series to 2/128. Neither arm could drink. This tests reserves under a simulated carryover, with fresh timers, opponents, food and HP each fight. [Series](prayer-flicking/series.csv) · [Totals](prayer-flicking/evidence.json#L112)

Replay **1939000014** at level 22 with 21 points and **1939020005** at level 30 with 28. Both were Escape, seat 1 against the base plan without Adaptive. The fighter depleted on tick 96 of 107 and tick 125 of 127. Target zero depletions there, then repeat on untouched seeds, longer fights, runner matchups and delayed inputs. Verify potion consumption explicitly in a stocked fixture before claiming independence from potions. [Failure rows](prayer-flicking/evidence.json#L533)

### Reproduction notes

Use the [local direct bench](README.md#reproduce), Bun 1.3.14, [Adaptive setup](sara_replay.py), safety 50, matched Goondelf kits, two sharks, 70 initial Prayer and 400 ms ticks. No weights were trained. The reference is an offline experiment with no Fleet Desk wiring. [Released configuration](ADAPTIVE-SARA.md) · [Combined settings](interception/policies.json)

- [Adaptive source](https://github.com/notdiogenes/rs-sdk/tree/e1dd6e209720b0d253c5f1eec3c699c9790c64ba). Pair both seats against Adaptive and the same plan with `adaptive` removed. For Escape 22, Deathmatch 22, Escape 30 and Deathmatch 30 respectively add 0, 10000, 20000 and 30000 to seed 1938000000. Use 32 consecutive seeds each. For carryover use 1939000000 and eight consecutive triples per setting. [Pairs](prayer-flicking/pairs.csv) · [Series](prayer-flicking/series.csv)
- [Combined source](https://github.com/notdiogenes/rs-sdk/tree/4decd93f87755b8534298e1a3527c69661978bd3). Replace only the tested side's adaptive settings with `combined`. Use 1940000000, the same offsets, 16 seeds and both seats versus released Adaptive. [Pairs](prayer-flicking/combined.csv)
