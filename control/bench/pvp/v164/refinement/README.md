# v16.4 pursuit recovery

Retain the [routing-only checkpoint](routing/model.json) for local v16.4 research. The [search](selection.json) selected a two-tick wait before trying a path around an obstruction during repeated blocked attacks. The hunter keeps the [previous weights](../continued/model.json). The [evaluation fixture](../../v164_recheck.py) applies the same western map guard to both arms. Live controllers are unchanged.

## Routing-only comparison

The [Referee](routing/comparison.json) recorded **406 KOs in 640 starts (63.4%)**, up from 383 (59.8%). The paired gain was 3.59 percentage points (97.5% interval +1.88 to +5.47). Hunter timeouts fell from 15 to zero (−2.34 points, interval −4.06 to −0.94). Both hunters died 39 times.

| Outcome | Previous | Routing only | Starts each |
| --- | ---: | ---: | ---: |
| PvP Arena pursuit KOs | 163 | 165 | 320 |
| Wilderness pursuit KOs | 220 | 241 | 320 |
| PvP Arena escapes | 44 | 44 | 64 |
| Wilderness escapes | 50 | 50 | 64 |
| PvP Arena deathmatch wins | 27 | 27 | 64 |
| Wilderness deathmatch wins | 35 | 35 | 64 |
| Duel Arena wins | 33 | 33 | 64 |

The [frozen roles](routing/comparison.json) still had two Wilderness escape timeouts and one Wilderness deathmatch timeout per arm. The improvement was concentrated in Wilderness pursuit. The [stall replay](stall.json) reproduced two 3,000-tick timeouts from training. Routing restored combat and the fights ended at 224 and 152 ticks, with one hunter win.

## Loadouts and Snare

On [unseen equipment](routing/comparison.json), KOs rose from 203 to 220 in 320 starts. Walk-under requests occurred in 513 of 640 pursuit starts, up from 512. Neither hunter requested Snare in the main pursuit sample.

In the [separate water-staff probe](routing/comparison.json), both models requested Snare in all 32 starts each for PvP Arena pursuit, Wilderness pursuit and Duel Arena. Walk-under requests occurred in 10, 4 and 12 of those starts respectively. The Wilderness runner requested no Snares in 32 starts. The [observer](../../freeze_parity_referee.py) counts requests. The probe establishes that Snare can be requested with that kit. It does not establish an improvement in spell selection or a successful cast on every request.

## Why the new weights stay experimental

The [combined finalist](referee/comparison.json) scored 476 KOs versus 450 in 768 starts each, with 0 versus 16 timeouts. Wilderness improved from 243 to 274, but PvP Arena declined from 207 to 202. The overall KO interval also crossed zero (−0.52 to +7.42 points). This candidate failed the retention checks.

The [two comparisons](methods.md) cover 5,376 local fights on 544 distinct seeds. No version change or live promotion.
