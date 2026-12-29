# Interceptor against an opponent who turns back

**Ending pursuit on a stationary counterattack was the strongest change against the new opponent.** It won 328 of 576 Escape starts, up from 132. **Walking under was the strongest change against committed runners.** It reduced boundary escapes from 165 to 140, with two additional deaths at level 30. Every challenger split its direct fights with released Interceptor. These are individual trials. No combined policy or Arena release was tested. [Scores](refinements/scores.csv) · [Exits](refinements/exits.csv) · [Configurations](refinements/models.json)

## Surviving KOs

Each cell has 288 starts per policy, except direct fights at 256. A mutual KO counts as a death. Both seats share a seed across all six policies. The four pursuit changes matched every recorded v10 field except the policy name in all 6,656 paired Deathmatch comparisons. The prayer change can act in both modes. [Scores](refinements/scores.csv) · [Per-start records](refinements/starts.csv.gz) · [Validation](refinements.py)

| Opponent | Mode and level | v10 | End pursuit | Strike | Walk under | Delay refreeze | Anticipate melee |
|---|---|---:|---:|---:|---:|---:|---:|
| Turns back | Escape 22 | 63 | **165** | 63 | 64 | 131 | 63 |
| Turns back | Escape 30 | 69 | **163** | 73 | 63 | 133 | 68 |
| Turns back | Deathmatch 22 | 169 | 169 | 169 | 169 | 169 | 153 |
| Turns back | Deathmatch 30 | 161 | 161 | 161 | 161 | 161 | 151 |
| Runs south | Escape 22 | 176 | 170 | 166 | **184** | 176 | 178 |
| Runs south | Escape 30 | 234 | 235 | 238 | **249** | 234 | 237 |
| Nine-rival field | Escape 22 | 273 | 271 | 273 | 270 | 269 | **277** |
| Nine-rival field | Escape 30 | 287 | 285 | 287 | 287 | 287 | 287 |
| Nine-rival field | Deathmatch 22 | 281 | 281 | 281 | 281 | 281 | 281 |
| Nine-rival field | Deathmatch 30 | 280 | 280 | 280 | 280 | 280 | 280 |
| Interceptor | Each of the four settings | 128 | 128 | 128 | 128 | 128 | 128 |

## What changed

- **End pursuit** resets retreat history after five stationary observations at contact with a hitmark received in the last four ticks, including zero damage. A fresh retreat can trigger pursuit again. The [released trigger](../../../server/engine/tools/lockstep/retreat.ts) requires a return near the original latitude. At level 30 against the new opponent, returns to dueling rose from 0 to 308, chase ticks fell from 29,768 to 3,481 and Strike rolls rose from 954 to 4,815. Outgoing DPS rose from 2.026 to 2.676 while incoming DPS fell from 2.835 to 2.736. The paired KO gain was **32.64 percentage points** at 30 (95% interval 26.39 to 39.58) and **35.42** at 22 (26.74 to 43.75). At 22, committed runners escaped 118 times versus 112. [Pressure logic](../../../server/engine/tools/lockstep/saradomin.ts) · [Totals](refinements/scores.csv) · [Intervals](refinements/paired.csv) · [Exits](refinements/exits.csv)
- **Strike** allows Saradomin Strike in pursuit after five consecutive observations of Protect from Melee. Entangle keeps priority. Against returning fighters at 30, Strike rolls rose to 3,695 but net DPS fell from −0.809 to −0.877. Runner wins changed by −10 at 22 and +4 at 30. [Pursuit logic](../../../server/engine/tools/lockstep/sara-chase.ts) · [Differences](refinements/differences.csv)
- **Walk under** checks local collision and a cardinal exit during a confirmed hold. It leaves the last four ticks for pursuit. Against runners, time under the opponent rose from 652 to 6,301 ticks at 22 and 3,862 to 8,899 at 30. Exit rates fell **2.78 points** at 22 (−4.86 to −0.69, with no change in block two) and **5.90** at 30 (−9.38 to −2.78). Against returning opponents at 30, incoming DPS fell to 2.604, outgoing DPS fell to 1.973 and wins fell by six. [Pursuit logic](../../../server/engine/tools/lockstep/sara-chase.ts) · [Scores](refinements/scores.csv) · [Intervals](refinements/paired.csv)
- **Delay refreeze** suppresses Entangle while the opponent is adjacent and stationary for four ticks. The bot stays in pursuit. Against returning opponents at 30, Entangle casts fell from 2,083 to 482, with **+22.22 points** in wins (17.01 to 27.43). At 22 the gain was **23.61** (15.63 to 31.25). Runner KOs and exits were unchanged. The level 22 field lost four wins. [Pursuit logic](../../../server/engine/tools/lockstep/sara-chase.ts) · [Scores](refinements/scores.csv) · [Intervals](refinements/paired.csv)
- **Anticipate melee** extends melee protection to a visible whip within three tiles when closing or just after contact. Against the new opponent in Deathmatch, protected incoming melee rolls fell from 99.43% to 95.85% at 22 and 99.60% to 95.97% at 30. Wins fell 5.56 points (−9.03 to −2.08) and 3.47 points (−7.29 to +0.01) respectively. [Pressure logic](../../../server/engine/tools/lockstep/saradomin.ts) · [Scores](refinements/scores.csv) · [Intervals](refinements/paired.csv)

## Can damage and food predict a win?

Both fighters started with 99 HP and two sharks worth up to 20 HP each, a nominal 139 HP per fighter. At each observation the reserve lead is own HP minus opponent HP plus 20 times the difference in remaining sharks. Eating a whole shark transfers 20 HP from inventory to current HP. Subtracting the meal again would count the same loss twice. On these held-out observations the reserve lead equaled net delivered damage every time. No deaths with unused food occurred in these runs. [Food accounting](../../../server/engine/tools/lockstep/combat-audit.ts) · [Resource checks](test_refinements.py) · [Forecasts](refinements/forecasts.csv) · [Scores](refinements/scores.csv)

Only Interceptor starts enter the predictions. Separate logistic models per mode and tick fit the first seed block and predict the second. Each includes only fights still active at that tick. The target is a surviving KO. An escape, draw or death scores zero. Context adds current HP, both food counts, both prayer pools, distance, remaining freeze, visible protection and depth to the reserve lead. These are referee measurements recorded after decisions. No terminal state, seed, rival name or future event enters the features. The [forecast table](refinements/forecasts.csv) gives accuracy at a 0.5 threshold, Brier loss and AUC by mode, opponent panel and tick, plus a retrospective KO-only subset. [Recorder](../../../server/engine/tools/lockstep/pvp.ts) · [Fitting and split](refinements.py)

| Held-out mode | Tick | Active starts | Constant | Current HP | Net damage or reserve | Reserve with context |
|---|---:|---:|---:|---:|---:|---:|
| Escape | 20 | 1,120 | 59.8% | 67.8% | 67.9% | 78.2% |
| Escape | 40 | 1,108 | 59.4% | 72.2% | 72.7% | 80.1% |
| Escape | 80 | 884 | 53.7% | 75.9% | 79.4% | 81.6% |
| Deathmatch | 20 | 832 | 70.8% | 71.5% | 71.5% | 74.9% |
| Deathmatch | 40 | 832 | 70.8% | 78.1% | 78.8% | 82.2% |
| Deathmatch | 80 | 546 | 65.0% | 75.8% | 77.5% | 78.2% |

At tick 40, a lead of at least 20 HP went with **390/425 wins in Deathmatch** and **376/448 in Escape**. When behind by at least 20, Interceptor won 35/149 and 42/208 respectively. The Escape lead still left 20 runner exits and 51 deaths. Against returning opponents in Escape, only 16/41 leads of this size converted. [Held-out lead groups](refinements/leads.csv)

## What an Entangle bought

Against committed runners, Interceptor won **165/187 (88.2%)** after a first cast that immobilized the target and **245/389 (63.0%)** otherwise. The same split against fighters who turned back was **51/221 (23.1%)** and **81/355 (22.8%)**. On the first long hold against returning opponents, Interceptor averaged 17.35 follow-up damage and took 24.07. [First casts and first holds](refinements/holds.csv)

For a closer comparison, take the first confirmed hold, require 20 full ticks with combat still active afterward and start within 20 reserve HP either way. Count positive **follow-up** hits rolled and delivered inside the window. Exclude the Entangle itself. Unanswered means zero incoming direct damage during that window. The reserve change includes all damage delivered, including the spell and projectiles already in flight. Short protected freezes are tabulated separately. [Window definition](refinements.py) · [Delivery test](test_refinements.py)

| Interceptor against committed runners | Starts | Follow-up damage | Mean reserve swing | Rival ate | KOs | Exits |
|---|---:|---:|---:|---:|---:|---:|
| 0–1 unanswered hits | 47 | 3.49 | +6.06 | 2 | 37 (78.7%) | 9 |
| 2+ unanswered hits | 68 | 26.15 | +28.76 | 32 | 50 (73.5%) | 18 |
| 2+ and rival ate | 32 | 30.81 | +33.53 | 32 | 25 (78.1%) | 7 |
| 2+ and rival did not eat | 36 | 22.00 | +24.53 | 0 | 25 (69.4%) | 11 |

Two free hits went with a substantial reserve gain. The runner still escaped in 18 of those 68 fights. Only seven returning-opponent fights met the same two-hit criteria, with three wins. These groups are selected by what happened after casting. They cannot isolate the causal effect of extra hits or forcing a meal. The first-cast comparison includes subsequent retries. [Window outcomes](refinements/holds.csv)

## Design and audit

The local engine ran 23,424 starts on 800 fresh seeds over 2,483,506 ticks. Each level and mode used two independent seed blocks, both seats, safety 50 and matched Goondelf equipment. The direct opponent used the [Fleet Desk v10 configuration](interceptor-model.json). The [new scripted opponent](../../../server/engine/tools/lockstep/turn-fighter.ts) starts moving at tick 8, 12 or 20, aims for ten tiles south in Escape or four in Deathmatch, reverses two tiles and resumes melee. All 6,912 starts recorded a retreat of at least three tiles, a reversal of at least two and a subsequent melee roll. No human recordings entered these trials. The nine committed-runner profiles apply only to Escape. The field uses nine matched-kit rivals. [Schedule and seed audit](refinements.py) · [Fixture checks](test_refinements.py) · [Results by rival](refinements/rivals.csv)

The [full scorecard](refinements/scores.csv) and [changes versus v10](refinements/differences.csv) cover survival, score, outgoing and incoming damage, timing, equipment, protection, spells, freeze conversion, underfoot ticks, recasts, movement, pursuit, remaining resources, exits and other terminal outcomes. Use [terminal exits](refinements/exits.csv) to distinguish escapes from crossings during a KO. Escape score equals surviving KO rate plus 0.8 times survival rate. Deathmatch scores only surviving KOs. [Outcome scoring](encounter_report.py)

[Paired intervals](refinements/paired.csv) use 5,000 whole-seed resamples within the [two blocks](refinements/blocks.csv), preserving seats and rivals. Intervals are pointwise, with no adjustment for multiple comparisons. The runner and field panels each have 16 independent seeds per setting. Blank values indicate unavailable denominators or insufficient valid resamples. [Bootstrap code](counterplay_report.py)

From this directory, verify the [archived starts](refinements/starts.csv.gz) or repeat the engine run in a new scratch directory using the [benchmark driver](refinements.py).

```sh
OPENBLAS_NUM_THREADS=1 python3 refinements.py verify
python3 -m unittest test_refinements
work=$(mktemp -d)
OPENBLAS_NUM_THREADS=1 python3 refinements.py run --raw "$work" --jobs 5
```
