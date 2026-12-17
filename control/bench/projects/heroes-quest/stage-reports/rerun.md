# Completed-account rerun

## Requalified after the cupboard change

**10/10 fresh passes at 400 ms.** All ten [profiles](../evidence/rerun-fresh2.json) reloaded at J15 with 56 points. Zero blocks, failures or incomplete fixtures. The completed controller exited without another reward. Each account had a distinct checkpoint hash.

The [candidate](https://github.com/notdiogenes/rs-sdk/commit/bbd1a30f583ae04018939cfd69eec8ee3d505725) used engine f15d628, Bun 1.3.14 and Python 3.12.16. Campaign seed 203129638944836. The scoped verifier accepted `afc3adb87d707cdc39448179ad869b91d2bd420c5cee4ae62a69da0a472cade8`.

## Earlier campaign on 47828f8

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

## Issue 201 campaign 115723966555031

**Fresh gate passed.** 10 passes, 0 expected refusals, 0 failures, 0 incomplete. Tested [ed9be42](https://github.com/notdiogenes/rs-sdk/commit/ed9be42f142658c077431bae7d1c3ccee12c7528) at 400 ms. The completed-account cases verified J15, exact points and inventory, and exit without a duplicate reward. [Campaign receipts](../evidence/rerun-201-115723966555031.json)

| Case | Seed | Result | Verified handoff or reason |
| --- | ---: | --- | --- |
| retained · phoenix | 240765960421483 | pass | rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| room-0 · black-arm | 104918035292539 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| clean · phoenix | 8942705416546 | pass | rerun at tick 13. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| protected · phoenix | 117366639588473 | pass | rerun at tick 13. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| banked · phoenix | 270296136431397 | pass | rerun at tick 13. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| room-2 · black-arm | 116754803366601 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| room-1 · black-arm | 85194677735145 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| stale · phoenix | 260917672596904 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| away · black-arm | 149184856382051 | pass | rerun at tick 12. Reloaded at [3048, 3234, 0] with journal complete and 56 QP. |
| other-gang · black-arm | 176124910669428 | pass | rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |

## Issue 201 campaign 103469279545130

**Fresh gate passed.** 10 passes, 0 expected refusals, 0 failures, 0 incomplete. Tested [473978d](https://github.com/notdiogenes/rs-sdk/commit/473978d0f05a0a31f26fb9750be012f2c15470a6) at 400 ms. The completed-account cases verified J15, exact points and inventory, and exit without a duplicate reward. [Campaign receipts](../evidence/rerun-201-103469279545130.json)

| Case | Seed | Result | Verified handoff or reason |
| --- | ---: | --- | --- |
| protected · phoenix | 234418550401358 | pass | rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| room-0 · black-arm | 244627607337913 | pass | rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| banked · phoenix | 163279083804643 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| other-gang · black-arm | 45158302581497 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| away · black-arm | 28183288679665 | pass | rerun at tick 12. Reloaded at [3048, 3234, 0] with journal complete and 56 QP. |
| room-1 · black-arm | 253954795786329 | pass | rerun at tick 10. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| retained · phoenix | 170428722241167 | pass | rerun at tick 10. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| clean · phoenix | 482561772096 | pass | rerun at tick 10. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| stale · phoenix | 69957372185412 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| room-2 · black-arm | 147939885161719 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |

## Issue 201 campaign 229534307783974

**Fresh gate passed.** 10 passes, 0 expected refusals, 0 failures, 0 incomplete. Tested [8b00870](https://github.com/notdiogenes/rs-sdk/commit/8b008709f11edcb27f71b4fd1316d1acad7b61b9) at 400 ms. The completed-account cases verified J15, exact points and inventory, and exit without a duplicate reward. [Campaign receipts](../evidence/rerun-201-229534307783974.json)

| Case | Seed | Result | Verified handoff or reason |
| --- | ---: | --- | --- |
| room-1 · black-arm | 239974388920214 | pass | rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| protected · phoenix | 124323352378548 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| other-gang · black-arm | 19692869319249 | pass | rerun at tick 10. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| retained · phoenix | 92933257014432 | pass | rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| clean · phoenix | 234725096814722 | pass | rerun at tick 10. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| banked · phoenix | 252840241212311 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| stale · phoenix | 157043688356771 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| away · black-arm | 11144114692548 | pass | rerun at tick 10. Reloaded at [3048, 3234, 0] with journal complete and 56 QP. |
| room-2 · black-arm | 245219746144749 | pass | rerun at tick 10. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| room-0 · black-arm | 278446350997088 | pass | rerun at tick 10. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |

## Issue 201 campaign 204745098167234

**Fresh gate passed.** 10 passes, 0 expected refusals, 0 failures, 0 incomplete. Tested [e39900b](https://github.com/notdiogenes/rs-sdk/commit/d417bfe9ed36cbb96aeb9743151c4a8ea182c5dc) at 400 ms. The completed-account cases verified J15, exact points and inventory, and exit without a duplicate reward. [Campaign receipts](../evidence/rerun-201-204745098167234.json)

| Case | Seed | Result | Verified handoff or reason |
| --- | ---: | --- | --- |
| protected · phoenix | 35341648253363 | pass | rerun at tick 10. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| room-0 · black-arm | 27340858320778 | pass | rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| away · black-arm | 13778290823229 | pass | rerun at tick 11. Reloaded at [3048, 3234, 0] with journal complete and 56 QP. |
| stale · phoenix | 142657464605111 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| other-gang · black-arm | 235817691932170 | pass | rerun at tick 10. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| room-2 · black-arm | 132233211685926 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| retained · phoenix | 98006609311454 | pass | rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| clean · phoenix | 178952311644963 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| banked · phoenix | 160652317951383 | pass | rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| room-1 · black-arm | 13765910774644 | pass | rerun at tick 14. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |

## Issue 201 campaign 106539526092673

**Fresh gate passed.** 10 passes, 0 expected refusals, 0 failures, 0 incomplete. Tested [e62b384](https://github.com/notdiogenes/rs-sdk/commit/e62b384a7a0fea02c57b8cedbeacee3609341fb0) at 400 ms. Each completed account reloaded at J15 with 56 quest points, with inventory and XP preserved and no duplicate reward. [Campaign receipts](../evidence/rerun-201-106539526092673.json)

| Case | Seed | Result | Verified handoff or reason |
| --- | ---: | --- | --- |
| banked · phoenix | 152163376037959 | pass | Rerun at tick 9. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| away · black-arm | 152963610326199 | pass | Rerun at tick 12. Reloaded at [3048, 3234, 0] with journal complete and 56 QP. |
| stale · phoenix | 196328937653772 | pass | Rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| room-1 · black-arm | 225064279045643 | pass | Rerun at tick 9. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| protected · phoenix | 92206683754570 | pass | Rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| room-2 · black-arm | 177787308957346 | pass | Rerun at tick 10. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| other-gang · black-arm | 208465086160113 | pass | Rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| clean · phoenix | 208258071912924 | pass | Rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| retained · phoenix | 266672589203000 | pass | Rerun at tick 9. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |
| room-0 · black-arm | 110502217863824 | pass | Rerun at tick 11. Reloaded at [2904, 3510, 0] with journal complete and 56 QP. |

## Issue 201 campaign 52360546978179

**Fresh gate passed.** 10 passes, 0 expected refusals, 0 failures and 0 incomplete on [`60e683d`](https://github.com/notdiogenes/rs-sdk/commit/60e683d68c3adbc1233fdb2cf672b1abb4cdadb5) at 400 ms. [Campaign receipts](../evidence/rerun-201-52360546978179.json)

| Case | Fixture seed | Result | Live and saved outcome |
| --- | ---: | --- | --- |
| other-gang | 19826149323750 | pass | rerun at tick 13. Reloaded at [2904, 3510, 0] with 56 quest points. |
| stale | 213846308835438 | pass | rerun at tick 11. Reloaded at [2904, 3510, 0] with 56 quest points. |
| clean | 22618251332259 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with 56 quest points. |
| retained | 176619410010946 | pass | rerun at tick 11. Reloaded at [2904, 3510, 0] with 56 quest points. |
| room-2 | 217449132264522 | pass | rerun at tick 10. Reloaded at [2904, 3510, 0] with 56 quest points. |
| room-0 | 78085766369100 | pass | rerun at tick 10. Reloaded at [2904, 3510, 0] with 56 quest points. |
| room-1 | 176711959258043 | pass | rerun at tick 12. Reloaded at [2904, 3510, 0] with 56 quest points. |
| protected | 112089889571759 | pass | rerun at tick 11. Reloaded at [2904, 3510, 0] with 56 quest points. |
| banked | 105534930803425 | pass | rerun at tick 11. Reloaded at [2904, 3510, 0] with 56 quest points. |
| away | 109182726546600 | pass | rerun at tick 11. Reloaded at [3048, 3234, 0] with 56 quest points. |

## Issue 201 · Requalified after the stale approach fix

Campaign `34097221046192` passed all ten fixtures at 400 ms with Bun 1.3.14 and Python 3.12.16. All ten accounts reloaded at J15 with 56 quest points and no duplicate reward. The scoped verifier accepted `423f27e4767f86fd5218f8f09dcbd550a74c480812a0a871aa47a4042a8266ba` on local candidate `57b1315`. [Receipt](../evidence/rerun-201-34097221046192.json)
