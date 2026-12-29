# Tribrid v9 · Adaptive in Fleet Desk

**Qualified at safety 50, levels 22 and 30, in Escape and Deathmatch.**
Both fighters wear the observed Goondelf kit. Adaptive cleared the 3.5568 DPS target in all eight held-out blocks, beat Pursuit on safety score in every setting and had no timeouts. With rivals in their original equipment it reached 2.25–2.41 DPS. The qualification is specific to the matched equipment. [Decision criteria](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8191327104) · [Block results](adaptive-sara/spells.csv) · [Scores](adaptive-sara/scores.csv)

Select **Tribrid v9 · Adaptive** under **Next opponent** in [Fleet Desk](ARENA.md). Both sides have two sharks. Adaptive is unrated because the [existing ladder](arena_ratings.py) also requires level 1 and safety 0 and 100. [Tribrid v8 · Pursuit](PURSUIT-V8.md) remains available with its original equipment and settings. [Selector](arena.html) · [Release routing](arena.py)

## Matched equipment

Each row contains 576 starts per policy. The first two DPS columns use Pursuit and the [previous v9 policy](adaptive_v9_final.py) with the same gear as the release. Wins require a surviving KO. Deaths include mutual KOs. Direct DPS is total delivered damage divided by total time across all starts, with poison separate. Escape score is win fraction plus 0.8 times survival fraction. Deathmatch score is win fraction. [Scoring](encounter_report.py) · [Results](adaptive-sara/scores.csv)

| Setting | Pursuit DPS | Prior v9 DPS | Adaptive DPS | Incoming DPS | Wins | Deaths | Draws | Adaptive score | Score gain over Pursuit, 95% interval |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape 30 | 2.418 | 2.483 | **4.537** | 1.819 | 568 | 6 | 2 | 1.778 | +0.680 [0.626, 0.735] |
| Deathmatch 30 | 2.821 | 3.175 | **5.302** | 2.308 | 574 | 2 | 0 | 0.997 | +0.429 [0.394, 0.462] |
| Escape 22 | 2.318 | 2.332 | **3.976** | 1.820 | 551 | 19 | 6 | 1.730 | +0.627 [0.535, 0.709] |
| Deathmatch 22 | 2.860 | 3.214 | **4.998** | 2.374 | 558 | 18 | 0 | 0.969 | +0.415 [0.361, 0.460] |

The 95% intervals use 5,000 paired bootstrap draws of whole seeds within each block, retaining both seats and every rival. They measure uncertainty in the simulated score differences only. The tolerance was a score loss of at most 0.02. Incoming DPS increased relative to prior v9 in all four settings, while deaths fell in each. [Paired results](adaptive-sara/paired.csv) · [Resampling](counterplay_report.py) · [Scorecards](adaptive-sara/scores.csv)

The weakest of 36 opponent-by-setting averages was 3.833 DPS against Depth in Escape 22. Against Pursuit directly, Adaptive won 64/64 in each level 30 setting and 60/64 and 62/64 in Escape and Deathmatch at level 22. [Rivals](adaptive-sara/rivals.csv)

## What the observations support

The two spectator archives contain 16 contiguous windows with exactly one nearby player and at least one directed whip or casting animation. At 0.4 seconds per tick, 1,294 ticks give 517.6 seconds. The larger estimate counts all type-1 hitmarks on that opponent. The timing check keeps at most the largest mark on the tick of a directed whip animation or three to five ticks after a directed casting animation in the same window. Spectator data cannot establish the source of every hit. The target is an external estimate, with different opponents from the simulation. [Capture calculation](goondelf_observed.py) · [Target recorded before testing](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8191327104)

| Capture | Windows | Seconds | Timing-matched damage | All direct damage |
|---|---:|---:|---:|---:|
| First | 3 | 156.4 | 553 | 565 |
| Second | 13 | 361.2 | 1,223 | 1,276 |
| Combined | 16 | 517.6 | 1,776 (3.4312 DPS) | 1,841 (3.5568 DPS) |

The whip outfit uses a mystic hat, Saradomin cape, glory, black dragonhide body and chaps, Zamorak book, steel gauntlets and climbing boots. The magic switch uses a Saradomin staff, splitbark body and mystic bottoms. The first sample shows glory (4), the second glory (2). The release uses the second. Private inventory and stats are Arena assumptions. Both players get two sharks, spell supplies, level 99 combat skills and 70 Prayer. There are no darts, dagger or spear in this kit. [Equipment](loadouts.py) · [Inventory](../../../server/engine/tools/lockstep/gear.ts) · [Stats](seed.mjs) · [Capture check](goondelf_observed.py)

## Training and held-out design

Seven timing policies ran over 4,032 training starts on 32 seeds. Selection maximizes the weakest cell's direct DPS minus twice its non-win fraction and twice its death fraction. The frozen winner uses Charge and Saradomin Strike at range, displays the staff for up to three cooldown ticks at close range, then attacks with the whip. In Escape, two net tiles south hand control back to the previous chase policy. Equipment and spell requests are translated for all three compared policies. The model can send auxiliary equipment and prayer requests in the same tick as its main action. [Training](adaptive-sara/train.csv) · [Policy](adaptive-sara/policy.json) · [Decision code](../../../server/engine/tools/lockstep/saradomin.ts) · [Chase](../../../server/engine/tools/lockstep/successor.ts)

The local test used 200 fresh seeds across 10,800 starts and 1,349,438 ticks. The primary panel uses nine opponents, both seats, two blocks of 16 seeds per setting and three policies for 6,912 starts. The original-equipment and southbound panels use two blocks of six seeds per setting for another 2,592 and 1,296 starts. Training and replay seeds are separate. The CSV arm names are `control` for Pursuit, `initial` for prior v9 and `adaptive` for the released policy. [Schedule and seed checks](goondelf.py) · [Per-start data](adaptive-sara/starts.csv.gz) · [Training data](adaptive-sara/train-starts.csv.gz)

## Where performance changes

Keeping Goondelf gear on the evaluated fighter and restoring each rival's original gear lowered DPS below the target in every setting. Adaptive still won more often than both controls. The panels use different seeds. [Original-equipment rows in scores](adaptive-sara/scores.csv)

| Setting | Pursuit wins | Prior v9 wins | Adaptive wins / 216 | Adaptive DPS |
|---|---:|---:|---:|---:|
| Escape 30 | 96 | 118 | 184 | 2.414 |
| Deathmatch 30 | 93 | 85 | 169 | 2.373 |
| Escape 22 | 77 | 128 | 179 | 2.250 |
| Deathmatch 22 | 88 | 57 | 179 | 2.390 |

Against scripted southbound runners with the same kit, Adaptive prevented more exits than Pursuit at both depths. It matched prior v9's wins at level 30 and added 16 at level 22. It still allowed 150 of 216 runners to exit at level 22. The runner panel is separate from the DPS qualification. [Runner profiles](pursuit_v8.py) · [Southbound scores](adaptive-sara/scores.csv) · [By profile and block](adaptive-sara/blocks.csv)

| Escape | Policy | KOs / 216 | Rival exits | Draws | Re-freeze | Direct DPS |
|---|---|---:|---:|---:|---:|---:|
| 30 | Pursuit | 83 | 132 | 1 | 13.04% | 1.130 |
| 30 | Adaptive | 120 | 96 | 0 | 30.23% | 1.496 |
| 22 | Pursuit | 35 | 181 | 0 | 12.31% | 1.090 |
| 22 | Adaptive | 66 | 150 | 0 | 33.81% | 1.661 |

## Reproduction

Run from `control/bench/pvp` with the [local benchmark prerequisites](README.md). The first check reads the committed training and evaluation rows and verifies the selected model, all scorecards, spell totals and DPS gates. The other commands use separate scratch directories. The capture check takes the two original private ZIPs in recording order. [Verifier](goondelf.py) · [Release tests](test_goondelf.py)

```sh
python3 goondelf.py verify
python3 goondelf_observed.py "$FIRST_CAPTURE" "$SECOND_CAPTURE"
python3 goondelf.py train --raw "$WORK/raw" --output "$WORK/results"
python3 goondelf.py benchmark --raw "$WORK/raw" --output "$WORK/results"
python3 sara_replay.py "$WORK/replay"
python3 fleet_smoke.py --adaptive-only
python3 fleet_smoke.py --pursuit-only
```

Six local Lite comparisons covered the four duels and two southbound escape attempts, matching 738 frames and 409 auxiliary actions from Adaptive. The packaged Fleet Desk browser check exercised both modes at both levels, a switch to Pursuit and a return to Adaptive in one world. Hosted availability was not tested. [Replay receipts](adaptive-sara/replay.json) · [Comparison](mobile_compare.py) · [Browser checks](fleet_smoke.py)
