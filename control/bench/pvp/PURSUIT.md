# Level 30 pursuit after Entangle

**Keep the arena default.** The general challenger tied the previous selective policy on eventual wins and took fewer KOs within 30 ticks of impact. A separate specialist improved distant conversions against early retreat. It still needs an independent test with normal casting and retreat behavior. [Standard test](pursuit-results.json) · [Retreat test](runner-results.json)

## Standard fights

Each cell shows win rate / survival rate over 384 fights. Everyone faces the same panel from both seats. A win requires a living fighter and a dead opponent. Survival also counts boundary exits and separation draws. Deathmatches ended in KOs. [Scoring](mobile.py) · [Results and paired intervals](pursuit-results.json)

| Rules | Safety | Pursuit | Original selective | Pressure only | Arena |
| --- | ---: | ---: | ---: | ---: | ---: |
| Escape | 0 | 31.0% / 74.2% | 30.5% / 74.0% | 31.0% / 75.0% | 26.6% / 66.1% |
| Escape | 50 | 21.9% / 86.5% | 21.9% / 85.7% | 20.8% / 86.2% | 19.0% / 86.7% |
| Escape | 100 | 12.5% / 95.6% | 13.3% / 95.8% | 14.1% / 96.4% | 15.4% / 97.1% |
| Deathmatch | 0 | 59.9% / 59.9% | 59.4% / 59.4% | 61.7% / 61.7% | 53.6% / 53.6% |
| Deathmatch | 50 | 56.0% / 56.0% | 56.0% / 56.0% | 58.3% / 58.3% | 52.6% / 52.6% |
| Deathmatch | 100 | 60.9% / 60.9% | 61.2% / 61.2% | 63.5% / 63.5% | 52.6% / 52.6% |

The [9,216-fight evaluation](pursuit-results.json) includes 2,304 fights per policy. Pursuit and selective each won 930 and converted 135 of 225 visible impacts. Pursuit won 80 within 30 ticks, down from 98. In open fights, 51 impacts ended in separation draws versus 46. Of 225 impacts, 213 landed one tile away. Every per-setting 95% paired win interval against the original follow-up includes zero. The evaluator resampled 192 whole seeds with both seats 10,000 times per setting. [Evaluation code](pursuit_rl.py)

## Separate early-retreat experiment

The [retreat curriculum](pursuit_runners.py) changes two conditions for **all** tested policies. After food runs out, opponents retreat at 38, 50 or 62 HP. The candidate requests Entangle when visible opponent HP is at most 65 and distance is 2–9 tiles. Distance at impact can differ from distance at cast. These escape-only scenarios use separate training and test seeds. [Freeze features](../../../server/engine/tools/lockstep/freeze.ts)

The [specialist](runner-model.json) trained on 274 distant impacts from 1,728 control fights and 828 probes. A fresh 3,456-fight test yielded 157 shared impacts beyond one tile per policy. Each cell shows eventual wins / survivors **conditional on a distant impact**. [All counts](runner-results.json)

| Safety | Distant impacts | Original follow-up | General pursuit | Specialist |
| --- | ---: | ---: | ---: | ---: |
| 0 | 56 | 13 / 51 | 22 / 52 | 25 / 52 |
| 50 | 61 | 20 / 61 | 18 / 60 | 23 / 61 |
| 100 | 40 | 12 / 40 | 10 / 40 | 13 / 40 |
| Total | 157 | 45 / 152 | 50 / 152 | 61 / 153 |

The specialist converted 38.9% versus 28.7% for the original follow-up, a gain of 10.19 percentage points (95% paired interval +4.05 to +16.44). Within 30 ticks it won 47 versus 38, a gain of 5.73 points (0.00 to +11.61). The bootstrap keeps all six safety and seat combinations per seed together and recomputes the denominator in each draw. Across **all** 1,152 fights per policy in this experiment the specialist won 74 versus 58. These figures apply to this early-retreat setup only. [Results](runner-results.json) · [Estimator](pursuit_runners.py)

## What was trained

The [controller](../../../server/engine/tools/lockstep/pursuit.ts) observes the first visible Entangle impact. A contextual bandit estimates the terminal reward change for closing with dagger or whip, darts and Flames relative to resuming the original Q policy. Outside five tiles it uses a normal melee attack to request pursuit. It can select options for an estimated 12 or 24 ticks of freeze plus six chase ticks. [Combat priorities](../../../server/engine/tools/lockstep/tactics.ts) preserve retreat, eating, prayer, charge and equipment constraints. The existing [freeze timing](freeze-selective-model.json), [Q network](tri-rl-model.json) and [arena bot](tri-model.json) stayed frozen.

The [training run](pursuit-training.json) used 5,316 fights. Exploration requested Entangle at 45 HP or lower. The league restored safety-specific timing and used first-pass opponents in self-play. Each block of eight seeds paired the same policy candidates against the arena, two self-play slots, darts, robes, rush, exit and the earlier tactical policy. Safety rotated for peers. The [trainer](pursuit_rl.py) used 427 actionable impact states, replaying all three actions on identical seeds and seats. Ridge regression fits the change in [win plus safety-weighted survival](mobile.py). The checkpoint with zero margin had the smallest loss on validation. All four margins lost utility. Selection finished before evaluating on new seeds with held-out scripted variants. [General checkpoint](pursuit-model.json)

## Reproduce locally

Use the [benchmark prerequisites](TRI-RL.md) and fresh output directories. The runner experiment loads the checked-in general model. [General trainer](pursuit_rl.py) · [Runner trainer](pursuit_runners.py)

```sh
python3 control/bench/pvp/pursuit_rl.py /tmp/pursuit --jobs 4
python3 control/bench/pvp/pursuit_runners.py /tmp/runners --jobs 4
python3 control/bench/pvp/pursuit_rl.py /tmp/chase --replay chase
python3 control/bench/pvp/pursuit_rl.py /tmp/self --replay self
python3 control/bench/pvp/pursuit_runners.py /tmp/runner-replay --replay
```

[Two-client checks](mobile_compare.py) matched the private arena against direct simulation for 437 frames. The chase seed 79400035 ended at tick 130, self-play seed 79400017 at tick 136 and the eight-tile runner seed 79600045 at tick 168. The [local login barrier](fight.mjs) acknowledges just one solo tick before requiring both clients. The [referee](../../../server/engine/tools/lockstep/pvp.ts) checks blocked walks on the processing frame and keeps timers outside both players’ observations.

Local checks passed 57 Python tests, 30 engine and dashboard tests and the Lite collision comparison using local assets. The [map check](check-map.mjs) covered 81,920 tile and plane combinations. Engine type checking retained the two existing [WebSocket benchmark](../../../server/engine/tools/bench/websocket-compression.ts) diagnostics TS2558 and TS2353. The [Fleet package](ARENA.md) was rebuilt. No checkpoint was promoted or deployed to the VPS.
