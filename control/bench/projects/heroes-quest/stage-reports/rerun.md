# Completed-account rerun

**10/10 fresh passes at 400 ms.** All ten [profiles](../evidence/rerun-fresh1.json) reloaded at J15 with 56 points. Zero blocks, failures or incomplete fixtures. The completed controller exited without another reward. Each account had a distinct checkpoint hash.

The [candidate](https://github.com/notdiogenes/rs-sdk/commit/47828f8f3ad1a3ccc12c1363bd8f389f32add91b) used engine f15d628, Bun 1.3.14 and Python 3.12.16. Campaign seed 246602543490099. The scoped verifier accepted `b63d339513782f540a360602c068398700b0a4e19b5f13a01d0bf9c543d90f9a`.

| Fixture | Scenario | Seed | After reload |
| --- | --- | ---: | --- |
| retained | Q01 | 216187704968485 | J15 · 56 QP |
| protected | I01 | 270425488723866 | J15 · 56 QP |
| away | Q01 | 192968813698078 | J15 · 56 QP |
| banked | Q01 | 114841677326625 | J15 · 56 QP |
| stale | R02 | 37964199934241 | J15 · 56 QP |
| other-gang | Q01 | 201077762940295 | J15 · 56 QP |
| clean | Clean | 1359103999355 | J15 · 56 QP |
| room-1 | I01 | 113850858482631 | J15 · 56 QP |
| room-2 | I01 | 275255490701645 | J15 · 56 QP |
| room-0 | I01 | 37595974433917 | J15 · 56 QP |

## Reproduce

From the repository root with a [packed engine](../README.md#run-the-mvp-first), run the following to check a new campaign. Add `--seed 246602543490099` to the run command for a replay with zero fresh credit.

```sh
suite=control/bench/projects/heroes-quest/suite.json
out=$(mktemp -d ../heroes-rerun.XXXXXXXX)
python3 -B control/bench/script-project/main.py run "$suite" rerun "$out/rerun" --engine . --jobs 2 &&
python3 -B control/bench/script-project/impact.py "$suite" --cohort rerun --verify "$out/rerun" --engine .
```
