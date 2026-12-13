# clean · Clean controls

## Normal route checks

The first pass through 40 stages produced 39 verified saves. The [keyring replays](../stage-reports/keyring.md) then passed on [bbd1a30](https://github.com/notdiogenes/rs-sdk/commit/bbd1a30f583ae04018939cfd69eec8ee3d505725) at both 140 and 400 ms. See the [gloves recovery](../stage-reports/ice-gloves.md) for the retreat and successful return.

Campaign 193 on [47828f8](https://github.com/notdiogenes/rs-sdk/commit/47828f8f3ad1a3ccc12c1363bd8f389f32add91b) used the packed f15d628 engine. Each row links to a separate clean replay. A pass includes a fresh login and a verified checkpoint. These targeted runs earn zero fresh qualification credit. The arrows show the next stage reported by the controller. Formal pairs require both qualified stages. [Reproduction](../README.md#fast-diagnostics-for-193)

| Stage receipt | Fixture seed | Tick (ms) | Pass / fail | Reload tile | Saved progress | Item IDs and handoff |
| --- | ---: | ---: | ---: | --- | --- | --- |
| [ice-gloves](../evidence/ice-gloves-route193.json) | 146472704908631 | 400 | 1 / 0 | (2837, 3518, 0) | J1 · in-progress · 55 QP | 1580 ×0→1 · → entrana |
| [entrana](../evidence/entrana-route193.json) | 141009404381965 | 400 | 1 / 0 | (2834, 3335, 0) | J1 · in-progress · 55 QP | 1580 ×1 worn · → fire-feather |
| [fire-feather](../evidence/fire-feather-route193.json) | 214902736819431 | 140 | 1 / 0 | (2854, 3378, 0) | J1 · in-progress · 55 QP | 1583 ×0→1, 1580 ×1 worn · → sarim-return |
| [sarim-return](../evidence/sarim-return-route193.json) | 153908022364517 | 140 | 1 / 0 | (3048, 3234, 0) | J1 · in-progress · 55 QP | 1583 ×1 · → eel-kit |
| [eel-kit](../evidence/eel-kit-route193.json) | 223667756044701 | 140 | 1 / 0 | (3016, 3223, 0) | J1 · in-progress · 55 QP | 1581 ×0→1 · → eel-oil |
| [eel-oil](../evidence/eel-oil-route193.json) | 45606386121609 | 140 | 1 / 0 | (3092, 3245, 0) | J1 · in-progress · 55 QP | 1582 ×0→1 · → eel-rod |
| [eel-rod](../evidence/eel-rod-route193.json) | 227667711776973 | 140 | 1 / 0 | (3092, 3245, 0) | J1 · in-progress · 55 QP | 1585 ×0→1, 313 ×1 · → eel-entry |
| [eel-entry](../evidence/eel-entry-route193.json) | 153908022364517 | 140 | 1 / 0 | (2889, 9831, 0) | J1 · in-progress · 55 QP | 1585 ×1, 313 ×1 · → eel-jail |
| [eel-jail](../evidence/eel-jail-route193.json) | 146472704908631 | 140 | 1 / 0 | (2931, 9689, 0) | J1 · in-progress · 55 QP | 1591 ×0→1, 1585 ×1 · → eel-key |
| [eel-key](../evidence/eel-key-route193.json) | 153908022364517 | 140 | 1 / 0 | (2931, 9690, 0) | J1 · in-progress · 55 QP | 1590 ×0→1 · → eel-gate |
| [eel-gate](../evidence/eel-gate-route193.json) | 214902736819431 | 140 | 1 / 0 | (2923, 9803, 0) | J1 · in-progress · 55 QP | 1590 ×1, 1585 ×1 · → eel-fish |
| [eel-fish](../evidence/eel-fish-route193.json) | 172855916574386 | 140 | 1 / 0 | (2887, 9767, 0) | J1 · in-progress · 55 QP | 2148 ×0→1, 313 ×1→0 · → eel-cook |
| [eel-cook](../evidence/eel-cook-route193.json) | 146472704908631 | 140 | 1 / 0 | (2817, 3443, 0) | J1 · in-progress · 55 QP | 2149 ×0→1 · → phoenix |
| [phoenix](../evidence/phoenix-route193.json) | 55097760064937 | 140 | 1 / 0 | (3247, 9781, 0) | J2 · in-progress · 55 QP | 556 ×55, 558 ×55 · → phoenix-outbound |
| [phoenix-outbound](../evidence/phoenix-outbound-route193.json) | 207718373237089 | 140 | 1 / 0 | (2793, 3188, 0) | J2 · in-progress · 55 QP | 995 ×60→30 · → alfonse |
| [alfonse](../evidence/alfonse-route193.json) | 280468518914361 | 140 | 1 / 0 | (2791, 3188, 0) | J3 · in-progress · 55 QP | 995 ×30 · → charlie |
| [charlie](../evidence/charlie-route193.json) | 280468518914361 | 140 | 1 / 0 | (2788, 3190, 0) | J4 · in-progress · 55 QP | 995 ×30 · → side-key |
| [side-key](../evidence/side-key-route193.json) | 248063626327690 | 140 | 1 / 0 | (2793, 3188, 0) | J4 · in-progress · 55 QP | 1586 ×0→1, partner 1586 ×0 · → side-room |
| [side-room](../evidence/side-room-route193.json) | 280468518914361 | 140 | 1 / 0 | (2780, 3198, 0) | J4 · in-progress · 55 QP | 1586 ×1 · → grip |
| [grip](../evidence/grip-route193.json) | 248063626327690 | 140 | 1 / 0 | (2780, 3198, 0) | J5 · in-progress · 55 QP | 556 ×55→18, 558 ×55→18, partner 1588 ×1 · → receive-candle |
| [receive-candle](../evidence/receive-candle-route193.json) | 248063626327690 | 140 | 1 / 0 | (2785, 3185, 0) | J5 · in-progress · 55 QP | 1577 ×0→1, partner 1577 ×1 · → phoenix-return |
| [phoenix-return](../evidence/phoenix-return-route193.json) | 141009404381965 | 140 | 1 / 0 | (3246, 9781, 0) | J5 · in-progress · 55 QP | 1577 ×1 · → straven |
| [straven](../evidence/straven-route193.json) | 248063626327690 | 140 | 1 / 0 | (3246, 9781, 0) | J6 · in-progress · 55 QP | 1579 ×0→1 · → reward |
| [black-arm](../evidence/black-arm-route193.json) | 280468518914361 | 140 | 1 / 0 | (3188, 3385, 0) | J7 · in-progress · 55 QP | 995 ×120 · → disguise |
| [disguise](../evidence/disguise-route193.json) | 241783030717843 | 140 | 1 / 0 | (3186, 3385, 0) | J7 · in-progress · 55 QP | 1165 ×1 worn, 1125 ×1 worn, 1077 ×1 worn · → black-arm-outbound |
| [black-arm-outbound](../evidence/black-arm-outbound-route193.json) | 79384331944436 | 140 | 1 / 0 | (2810, 3170, 0) | J7 · in-progress · 55 QP | 995 ×120→90 · → grubor |
| [grubor](../evidence/grubor-route193.json) | 280468518914361 | 140 | 1 / 0 | (2811, 3170, 0) | J8 · in-progress · 55 QP | 995 ×120 · → papers |
| [papers](../evidence/papers-route193.json) | 248063626327690 | 140 | 1 / 0 | (2808, 3170, 0) | J9 · in-progress · 55 QP | 1584 ×0→1 · → garv |
| [garv](../evidence/garv-route193.json) | 280468518914361 | 140 | 1 / 0 | (2774, 3188, 0) | J10 · in-progress · 55 QP | 1584 ×1 · → present-papers |
| [present-papers](../evidence/present-papers-route193.json) | 280468518914361 | 140 | 1 / 0 | (2774, 3193, 0) | J11 · in-progress · 55 QP | 1584 ×1→0 · → misc-key |
| [misc-key](../evidence/misc-key-route193.json) | 248063626327690 | 140 | 1 / 0 | (2775, 3192, 0) | J11 · in-progress · 55 QP | 1586 ×0→1 · → give-key |
| [give-key](../evidence/give-key-route193.json) | 280468518914361 | 140 | 1 / 0 | (2784, 3185, 0) | J11 · in-progress · 55 QP | 1586 ×1→0, partner 1586 ×1 · → cupboard |
| [cupboard](../evidence/cupboard-route193.json) | 248063626327690 | 140 | 1 / 0 | (2775, 3197, 0) | J11 · in-progress · 55 QP | → keyring |
| [keyring](../evidence/keyring-route193.json) | 248063626327690 | 140 | 0 / 1 | — | — | Stopped after repeated searches. [Both retries passed](../stage-reports/keyring.md). |
| [treasure](../evidence/treasure-route193.json) | 280468518914361 | 140 | 1 / 0 | (2764, 3197, 0) | J11 · in-progress · 55 QP | 1588 ×1 · → chest |
| [chest](../evidence/chest-route193.json) | 248063626327690 | 140 | 1 / 0 | (2766, 3198, 0) | J12 · in-progress · 55 QP | 1577 ×0→2 · → share-candle |
| [share-candle](../evidence/share-candle-route193.json) | 280468518914361 | 140 | 1 / 0 | (2784, 3185, 0) | J12 · in-progress · 55 QP | 1577 ×2→1, partner 1577 ×1 · → black-arm-return |
| [black-arm-return](../evidence/black-arm-return-route193.json) | 223667756044701 | 140 | 1 / 0 | (3188, 3386, 0) | J12 · in-progress · 55 QP | 1577 ×1 · → katrine |
| [katrine](../evidence/katrine-route193.json) | 153908022364517 | 140 | 1 / 0 | (3185, 3385, 0) | J13 · in-progress · 55 QP | 1579 ×0→1 · → reward |
| [reward](../evidence/reward-route193.json) | 223667756044701 | 140 | 1 / 0 | (2903, 3510, 0) | J15 · complete · 56 QP | 1583 ×1→0, 2149 ×1→0, 1579 ×1→0 · → complete |

## Completed accounts · 1/1 passed

The [400 ms rerun campaign](../stage-reports/rerun.md) verified `clean`. Each reloaded at J15 and 56 QP. [Receipts](../evidence/rerun-fresh1.json)

[Ice-kit](../stage-reports/ice-kit.md), [rockslide](../stage-reports/rockslide.md) and [ice lair](../stage-reports/ice-lair.md) each passed one separate 400 ms replay at J1. All three earned zero fresh credit.

## Joint completion from J0

[Full4](../stage-reports/end-to-end.md#mvp-passed--full4) passed on both accounts, including both trades, saved J15 and unchanged reruns. [Full3](../stage-reports/end-to-end.md#paired-completion--full3) disconnected after both glove pickups. [Brimhaven to J15](../evidence/brimhaven-j15.json) passed at 400 ms from J2 and J7. These are diagnostics with zero fresh gate credit.

<!-- campaign preflight--accept-pa11 -->
## Preflight through acceptance · PA11

Start at the guild with an empty backpack. Apply to Achietties and read all three objectives, including the hint for the applicant’s own gang.

[PA11 receipts](../evidence/preflight--accept-pa11.json) · [controller and engine `cea7495d`](https://github.com/notdiogenes/rs-sdk/commit/cea7495d8c9d946b9b40d667688979291b66f3cf) · campaign `18224187589136` · Bun 1.3.14 · 400 ms ticks.

**2/2 fresh passes** for this test in the [13/13 campaign](../stage-reports/preflight--accept.md#preflight-through-acceptance--pa11). [Application checks](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/adapter.py#L192-L312)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| clean · Black Arm | [128104355081716](../evidence/preflight--accept-pa11.json#L80) | 25.713 | 8 → 34 | Spoke to Achietties at tick 8. Both choices and the gang hint matched. | J1, 55 QP, (2904,3509) |
| clean · Phoenix | [217301657370026](../evidence/preflight--accept-pa11.json#L1244) | 24.885 | 8 → 34 | Spoke to Achietties at tick 8. Both choices and the gang hint matched. | J1, 55 QP, (2904,3510) |
<!-- end preflight--accept-pa11 -->

<!-- campaign accept-a11 -->
## Apply to Achietties · A11

Start at the guild with an empty backpack. Apply to Achietties and read all three objectives, including the hint for the applicant’s own gang.

[A11 receipts](../evidence/accept-a11.json) · [controller and engine `cea7495d`](https://github.com/notdiogenes/rs-sdk/commit/cea7495d8c9d946b9b40d667688979291b66f3cf) · campaign `104797516470182` · Bun 1.3.14 · 400 ms ticks.

**2/2 fresh passes** for this test in the [14/14 campaign](../stage-reports/accept.md#apply-to-achietties--a11). [Application checks](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/adapter.py#L192-L312)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| clean · Black Arm | [81748483635522](../evidence/accept-a11.json#L525) | 26.685 | 9 → 35 | Spoke to Achietties at tick 9. Both choices and the gang hint matched. | J1, 55 QP, (2904,3510) |
| clean · Phoenix | [126808777508496](../evidence/accept-a11.json#L1674) | 26.500 | 9 → 35 | Spoke to Achietties at tick 9. Both choices and the gang hint matched. | J1, 55 QP, (2904,3510) |
<!-- end accept-a11 -->

<!-- campaign preflight-p17 -->
## Preflight · p17

Start with all four prerequisite quests complete and exactly 55 points. Confirm both gangs can apply without changing the journal or inventory.

[P17 receipts](../evidence/preflight-p17.json) · [controller and bench `cea7495d`](https://github.com/notdiogenes/rs-sdk/commit/cea7495d8c9d946b9b40d667688979291b66f3cf) · campaign `213396724841553` · Bun 1.3.14 · 400 ms ticks.

**2 eligible accounts** in this test. The [campaign](../stage-reports/preflight.md#preflight--p17) recorded ten fresh passes and five expected refusals. All 15 saves reloaded at J0.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| clean · black-arm | [6972097727005](../evidence/preflight-p17.json#L112) | 14.916 | Eligible at tick 8. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · phoenix | [49478052412076](../evidence/preflight-p17.json#L371) | 16.883 | Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p17 -->

<!-- campaign end-to-end-full1 -->
## Paired completion · full1

**Failed.** [J0 clean pair · campaign 193 · seed `262190084633637`](../evidence/end-to-end-full1.json#L1-L9) · [stage report and next check](../stage-reports/end-to-end.md).

Both earned gloves and a feather, then coated a rod. Their last confirmed handoff was `eel-entry` → `eel-jail`. Both stalled north of the double doors at (2907, 9720).

| Role | Gloves | Feather | Rod | Dungeon entry | Stop |
| --- | ---: | ---: | ---: | ---: | --- |
| Phoenix | [689](../evidence/end-to-end-full1.json#L501) | [1333](../evidence/end-to-end-full1.json#L1237) | [1563](../evidence/end-to-end-full1.json#L1518) | [1795](../evidence/end-to-end-full1.json#L1700) | [SIGTERM at tick 2552](../evidence/end-to-end-full1.json#L5108-L5113) |
| Black Arm | [1202](../evidence/end-to-end-full1.json#L5598) | [1841](../evidence/end-to-end-full1.json#L6332) | [2069](../evidence/end-to-end-full1.json#L6609) | [2305](../evidence/end-to-end-full1.json#L6788) | [Protect from Melee unconfirmed at tick 2536](../evidence/end-to-end-full1.json#L7494-L7501) |

Replay the seed to check both door crossings, Prayer depletion and [the jail key handoff](https://github.com/notdiogenes/rs-sdk/blob/e87f077c2ef4d10dc4217eebcaa23266c017df2f/control/tasks/quests/heroes-quest/eel-jail.ts#L70-L92).
<!-- end end-to-end-full1 -->

<!-- campaign preflight-p16 -->
## Preflight · p16

Start with all four prerequisite quests complete and exactly 55 points. Confirm both gangs can apply without changing the journal or inventory.

[P16 receipts](../evidence/preflight-p16.json) · [controller and bench `dcf0a65d`](https://github.com/notdiogenes/rs-sdk/commit/dcf0a65d6321bfe019f678d99469b027dd5c7935) · campaign `2875991903761` · Bun 1.3.14 · 400 ms ticks.

[Stage report](../stage-reports/preflight.md) · Fresh gate passed. 10 fresh passes for the campaign.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| clean · black-arm | [196018115392362](../evidence/preflight-p16.json#L34) | 15.537 | Eligible at tick 10. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · phoenix | [185596145945259](../evidence/preflight-p16.json#L136) | 16.286 | Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p16 -->

<!-- campaign preflight-p15 -->
## Preflight · p15

Start with all four prerequisite quests complete and exactly 55 points. Confirm both gangs can apply without changing the journal or inventory.

[P15 receipts](../evidence/preflight-p15.json) · [controller and bench `e87f077c`](https://github.com/notdiogenes/rs-sdk/commit/e87f077c2ef4d10dc4217eebcaa23266c017df2f) · campaign `248166677637124` · Bun 1.3.14 · 400 ms ticks.

[Stage report](../stage-reports/preflight.md) · Fresh gate failed. 0 fresh passes for the campaign.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| clean · phoenix | [89023474383196](../evidence/preflight-p15.json#L165) | 16.785 | Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · black-arm | [64445478896497](../evidence/preflight-p15.json#L324) | 18.453 | Eligible at tick 8. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p15 -->

<!-- campaign preflight--accept-pa9 -->
## Preflight through acceptance · pa9

**Fresh pair passed.** 13 verified, 0 expected refusals, 0 failed, 0 incomplete.

[PA9 receipts](../evidence/preflight--accept-pa9.json) · [controller and bench `c211d1f`](https://github.com/notdiogenes/rs-sdk/commit/c211d1f0979ad9785db799b2525c1710f37c790e) · campaign `48894799489845` · Bun 1.3.14 · 400 ms ticks.

[Pair report](../stage-reports/preflight--accept.md) · [Bench checks](../adapter.py)

Start both gangs at 55 points. Eligibility must precede the first action, and the journal must name the correct gang after the application.

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Recovery and saved state |
| --- | --- | ---: | --- | --- |
| clean · phoenix | 183375629427332 | 25.471 | 8 → 34 | The journal named the Phoenix Gang and listed all three objectives. Reloaded at (2904,3510) with J1 and 55 points. |
| clean · black-arm | 274977689708849 | 24.726 | 9 → 35 | The journal named the Black Arm Gang and listed all three objectives. Reloaded at (2904,3510) with J1 and 55 points. |
<!-- end preflight--accept-pa9 -->

<!-- campaign accept-a9 -->
## Apply to Achietties · a9

Speak to Achietties from the guild entrance with an empty pack. Each applicant should see the correct gang in the journal and the same three objectives.

[A9 receipts](../evidence/accept-a9.json) · [controller and bench `77a34e3`](https://github.com/notdiogenes/rs-sdk/commit/77a34e3a910be37539cbfcd95befc6c3e54e927e) · campaign `134872294101030` · Bun 1.3.14 · 400 ms ticks.

| Case and gang | Fixture seed | Seconds | Recovery and saved state |
| --- | --- | ---: | --- |
| clean · phoenix | 110785076345405 | 24.728 | Both application choices and the gang-specific objectives matched. Verified the objectives at tick 34. Reloaded at J1 with 55 points. |
| clean · black-arm | 59156363370501 | 24.674 | Both application choices and the gang-specific objectives matched. Verified the objectives at tick 34. Reloaded at J1 with 55 points. |
<!-- end accept-a9 -->

<!-- campaign preflight-p14 -->
## Preflight · p14

Start with 55 points and every prerequisite complete. Confirm eligibility without changing the journal or inventory.

[P14 receipts](../evidence/preflight-p14.json) · [controller and bench](https://github.com/notdiogenes/rs-sdk/commit/36003467391ed620b543221658b4d7743c09f91c) · campaign `267253109633677` · Bun 1.3.14 · 400 ms ticks.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| clean · black-arm | 128381053413027 | 15.052 | Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · phoenix | 245487161582566 | 14.476 | Eligible at tick 8. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p14 -->

## Ice lair

The [clean route](../stage-reports/ice-lair.md#clean-traversal) starts east of the slide at (2840,3516) on plane 0. The [Phoenix control](../ice_lair_cases.py) injects no movement failure. Verify all five ladder landings, Protect from Melee, and the saved cavern tile at (2866,9954). Each diagnostic uses campaign seed `193` and fixture `clean` seed `61623132357633`. [Verifier](../ice_lair.py)

| Run | Candidate | Seconds | Result |
| --- | --- | ---: | --- |
| [lair01](../evidence/ice-lair-lair01.json) | `3905916` | 14.349 | Failed to load `rsmod-pathfinder`. The controller exited 1 before the first ladder. |
| [lair02](../evidence/ice-lair-lair02.json) | `3905916` | 133.708 | All five landings verified. Reached the cavern on tick 223 with 14 Prayer. Combat continued and the logout helper timed out. No verified reload. |
| [lair03](../evidence/ice-lair-lair03.json) | `7dbbaad` | 141.314 | All five landings verified. Reached the cavern on tick 225 with 8 Prayer. The logout helper again timed out in combat. No verified reload. |
| [lair04](../evidence/ice-lair-lair04.json) | `4991e13` | 208.091 | Passed after the [world restart fix](../world.py#L59-L78). Reached the cavern on tick 250 with 9 Prayer. Reloaded there with 8 Prayer, 70/70 HP, J1, 55 quest points and all 11 items. |

<!-- campaign rockslide-rs1 -->
## Rockslide · rs1

[Receipts and checksums](../evidence/rockslide-rs1.json) · candidate `541ae11d389762d11cb4ff9f60a2c080ffb72217` · seed `75911718789007` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · phoenix | 73746489025529 | 19.33 | Sent Mine on 2634 from (2837,3517) at tick 13. Confirmed the east tile at tick 21. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-rs1 -->

<!-- campaign rockslide-slideclean -->
## Rockslide · slideclean

[Receipts and checksums](../evidence/rockslide-slideclean.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · phoenix | 146472704908631 | 20.21 | Sent Mine on 2634 from (2837,3517) at tick 14. Confirmed the east tile at tick 22. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slideclean -->

<!-- campaign preflight--accept-pa8 -->
## Preflight through acceptance · pa8

[Receipts and checksums](../evidence/preflight--accept-pa8.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `199097133885749` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 4490895064561 | 26.02 | Applied from a fresh journal. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| clean · phoenix | 9525195331623 | 24.87 | Applied from a fresh journal. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-pa8 -->

<!-- campaign preflight--accept-rp8277472082445944 -->
## Preflight through acceptance · rp8277472082445944

[Receipts and checksums](../evidence/preflight--accept-rp8277472082445944.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 277472082445944 | 25.25 | Applied from a fresh journal. Confirmed at tick 8 → 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-rp8277472082445944 -->

<!-- campaign accept-a8 -->
## Apply to Achietties · a8

[Receipts and checksums](../evidence/accept-a8.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `69413635007103` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 85727653915051 | 28.12 | Applied from a fresh journal. Confirmed at tick 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| clean · phoenix | 98724435192417 | 27.01 | Applied from a fresh journal. Confirmed at tick 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end accept-a8 -->

<!-- campaign preflight-p12 -->
## Preflight · p12

[Receipts and checksums](../evidence/preflight-p12.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `159662795222871` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 215497943997262 | 14.99 | Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · phoenix | 17859112554192 | 15.07 | Eligible at tick 8. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p12 -->

<!-- campaign preflight--accept-pa7 -->
## Preflight through acceptance · pa7

[Receipts and checksums](../evidence/preflight--accept-pa7.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `40322611248505` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · phoenix | 262163137643119 | 27.05 | Applied from a fresh journal. Confirmed at tick 10 → 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| clean · black-arm | 253136808162536 | 26.31 | Applied from a fresh journal. Confirmed at tick 8 → 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-pa7 -->

<!-- campaign preflight--accept-r7277472082445944 -->
## Preflight through acceptance · r7277472082445944

[Receipts and checksums](../evidence/preflight--accept-r7277472082445944.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 277472082445944 | 25.99 | Applied from a fresh journal. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-r7277472082445944 -->

<!-- campaign accept-a7 -->
## Apply to Achietties · a7

[Receipts and checksums](../evidence/accept-a7.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `221449615879511` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · phoenix | 246466857698156 | 26.28 | Applied from a fresh journal. Confirmed at tick 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| clean · black-arm | 79792841227420 | 26.59 | Applied from a fresh journal. Confirmed at tick 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end accept-a7 -->

<!-- campaign preflight-p11 -->
## Preflight · p11

[Receipts and checksums](../evidence/preflight-p11.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `75128878244938` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · phoenix | 111510449769254 | 14.97 | Eligible at tick 8. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · black-arm | 186751837448814 | 13.86 | Eligible at tick 7. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p11 -->

<!-- campaign preflight-p10 -->
## Preflight · p10

[Receipts and checksums](../evidence/preflight-p10.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `63375245918904` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 125702572238509 | 22.14 | Eligible at tick 8. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · phoenix | 252332693292484 | 21.61 | Eligible at tick 13. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p10 -->

<!-- campaign preflight-r974177953260155 -->
## Preflight · r974177953260155

[Receipts and checksums](../evidence/preflight-r974177953260155.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `260913981217417` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 74177953260155 | 19.56 | Eligible at tick 11. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-r974177953260155 -->

<!-- campaign preflight-p9 -->
## Preflight · p9

[Receipts and checksums](../evidence/preflight-p9.json) · candidate `d564a86b0d651857997de030a8254b6f4d62d56a` · seed `260913981217417` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · phoenix | 163177284820691 | 21.34 | Eligible at tick 15. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · black-arm | 74177953260155 | 23.17 | The checkpoint was byte-identical to the original version 6 seed. Reload showed 55 points, but version 10 was never captured. No credit. |
<!-- end preflight-p9 -->

<!-- campaign preflight--accept-pa4 -->
## Preflight through acceptance · pa4

[Receipts and checksums](../evidence/preflight--accept-pa4.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `194877394333019` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 266928335465300 | 27.34 | Applied from a fresh journal. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| clean · phoenix | 212092773003023 | 26.87 | Applied from a fresh journal. Confirmed at tick 8 → 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-pa4 -->

<!-- campaign preflight--accept-rp277472082445944 -->
## Preflight through acceptance · rp277472082445944

[Receipts and checksums](../evidence/preflight--accept-rp277472082445944.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 277472082445944 | 24.46 | Applied from a fresh journal. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-rp277472082445944 -->

<!-- campaign accept-a4 -->
## Apply to Achietties · a4

[Receipts and checksums](../evidence/accept-a4.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `2407564110997` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 257420884114178 | 27.47 | Applied from a fresh journal. Confirmed at tick 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| clean · phoenix | 18603137343337 | 27.18 | Applied from a fresh journal. Confirmed at tick 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end accept-a4 -->

<!-- campaign preflight-p8 -->
## Preflight · p8

[Receipts and checksums](../evidence/preflight-p8.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `89696702193458` · Bun 1.3.14 · 400 ms ticks.

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 176505632513208 | 18.03 | Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · phoenix | 82513191757110 | 17.71 | Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p8 -->

## Preflight

Could a fresh, eligible account enter? Each [synthetic save](../heroes_seeds.py) completed one Shield branch and the three other prerequisites. At exactly 55 points the entry check returned eligible for both without dispatch. The untouched journal, points and empty pack survived reload.

Candidate `8a9561bae710c6bb936b149bef8c78ab20db45e1` · [receipts and SHA-256 checksums](../evidence/preflight.json) · campaign seed `270751007775666` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

| Fixture | Seed | Gang profile | Seconds | Stale tick | Decision tick | Result | Saved points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 166065658027715 | black-arm | 16.22 | — | 9 | Fresh pass | 55 / 0 |
| clean | 219733179706320 | phoenix | 14.57 | — | 9 | Fresh pass | 55 / 0 |

<!-- campaign preflight-p2 -->
## [Preflight · p2](../stage-reports/preflight.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`.

Candidate `e07b39b0252f86658b890d343379799c9c7d5912` · [Run evidence and SHA-256 checksums](../evidence/preflight-p2.json) · campaign seed `70556078469751` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**10/10 fresh passes.** 10 verified, 5 expected blocks, 0 failures, 0 missing receipts.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 236297477610894 | black-arm | 2904, 3510, 0 | 23.72 | eligible at 13 | Fresh pass | not-started (0) / 55 / 0 |
| clean | 121896980059106 | phoenix | 2904, 3510, 0 | 16.65 | eligible at 9 | Fresh pass | not-started (0) / 55 / 0 |
<!-- end preflight-p2 -->

<!-- campaign preflight-p3 -->
## [Preflight · p3](../stage-reports/preflight.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`.

Candidate `702b22a567b6456a6473fbbc7aaf62d73596121a` · [Run evidence and SHA-256 checksums](../evidence/preflight-p3.json) · campaign seed `13948883638472` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**10/10 fresh passes.** 10 verified, 5 expected blocks, 0 failures, 0 missing receipts.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 268106209111836 | phoenix | 2904, 3510, 0 | 21.27 | eligible at 12 | Fresh pass | not-started (0) / 55 / 0 |
| clean | 78075266140746 | black-arm | 2904, 3510, 0 | 19.88 | eligible at 9 | Fresh pass | not-started (0) / 55 / 0 |
<!-- end preflight-p3 -->

<!-- campaign accept-a1 -->
## [Accept the quest · a1](../stage-reports/accept.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

Candidate `702b22a567b6456a6473fbbc7aaf62d73596121a` · [Run evidence and SHA-256 checksums](../evidence/accept-a1.json) · campaign seed `256169851352944` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**10/10 fresh passes.** 12 verified, 0 expected blocks, 0 failures, 0 missing receipts.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 223615840093964 | black-arm | 2904, 3510, 0 | 27.58 | eligible at 8, accepted at 34 | Fresh pass | in-progress (1) / 55 / 0 |
| clean | 261227419455616 | phoenix | 2904, 3510, 0 | 27.03 | eligible at 8, accepted at 34 | Fresh pass | in-progress (1) / 55 / 0 |
<!-- end accept-a1 -->

<!-- campaign preflight--accept-pa1 -->
## [Preflight → acceptance · pa1](../stage-reports/preflight--accept.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`. Fixture `clean` (seed 277472082445944) failed. SDK tick wait expired after 30111 ms at tick 27. No reload verified. Underlying cause [information not in sources].

Candidate `702b22a567b6456a6473fbbc7aaf62d73596121a` · [Run evidence and SHA-256 checksums](../evidence/preflight--accept-pa1.json) · campaign seed `155616524585165` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**Gate reset to 0/10.** 9 verified, 0 expected blocks, 2 failures, 0 missing receipts.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 129006293719934 | phoenix | 2904, 3510, 0 | 44.27 | eligible at 9, accepted at 35 | Verified · reset | in-progress (1) / 55 / 0 |
| clean | 277472082445944 | black-arm | 2904, 3510, 0 | 59.39 | eligible at 10 | SDK tick wait expired after 30111 ms at tick 27. No reload verified | Unverified |
<!-- end preflight--accept-pa1 -->

<!-- campaign preflight-p4 -->
## [Preflight · p4](../stage-reports/preflight.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`.

Candidate `3cfbd5b08a7d09a226a9484dcca328093a66ed66` · [Run evidence and SHA-256 checksums](../evidence/preflight-p4.json) · campaign seed `125359155928925` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**10/10 fresh passes.** 10 verified, 5 expected blocks, 0 failures, 0 missing receipts.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 182531512917375 | black-arm | 2904, 3510, 0 | 18.04 | eligible at 10 | Fresh pass | not-started (0) / 55 / 0 |
| clean | 281384317481387 | phoenix | 2904, 3510, 0 | 18.32 | eligible at 10 | Fresh pass | not-started (0) / 55 / 0 |
<!-- end preflight-p4 -->

<!-- campaign accept-a2 -->
## [Accept the quest · a2](../stage-reports/accept.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

Candidate `3cfbd5b08a7d09a226a9484dcca328093a66ed66` · [Run evidence and SHA-256 checksums](../evidence/accept-a2.json) · campaign seed `19267710610715` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**10/10 fresh passes.** 14 verified, 0 expected blocks, 0 failures, 0 missing receipts.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 273927275142177 | phoenix | 2904, 3510, 0 | 26.88 | eligible at 8, accepted at 34 | Fresh pass | in-progress (1) / 55 / 0 |
| clean | 198602468313350 | black-arm | 2904, 3510, 0 | 26.86 | eligible at 10, accepted at 36 | Fresh pass | in-progress (1) / 55 / 0 |
<!-- end accept-a2 -->

<!-- campaign preflight--accept-retry-clean -->
## [Preflight → acceptance · retry-clean](../stage-reports/preflight--accept.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

Candidate `3cfbd5b08a7d09a226a9484dcca328093a66ed66` · [Run evidence and SHA-256 checksums](../evidence/preflight--accept-retry-clean.json) · campaign seed `155616524585165` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 277472082445944 | black-arm | 2904, 3510, 0 | 37.12 | eligible at 9, accepted at 36 | Diagnostic pass | in-progress (1) / 55 / 0 |
<!-- end preflight--accept-retry-clean -->

<!-- campaign preflight--accept-pa2 -->
## [Preflight → acceptance · pa2](../stage-reports/preflight--accept.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

Candidate `3cfbd5b08a7d09a226a9484dcca328093a66ed66` · [Run evidence and SHA-256 checksums](../evidence/preflight--accept-pa2.json) · campaign seed `191852362211680` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**10/10 fresh passes.** 13 verified, 0 expected blocks, 0 failures, 0 missing receipts.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 190133514532512 | black-arm | 2904, 3510, 0 | 25.41 | eligible at 9, accepted at 35 | Fresh pass | in-progress (1) / 55 / 0 |
| clean | 231075961471118 | phoenix | 2904, 3510, 0 | 25.87 | eligible at 9, accepted at 35 | Fresh pass | in-progress (1) / 55 / 0 |
<!-- end preflight--accept-pa2 -->

<!-- campaign ice-kit-ice-t1 -->
## [Ice kit · ice-t1](../stage-reports/ice-kit.md)

Check the selected route on an active quest with the planned supplies.

2 reached the Entrana route with ice gloves. 1 reached eel preparation with a fire feather.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `225445259120671` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t1.json)

**Diagnostic replay, no fresh credit.** 4 verified, 2 expected blocks, 0 failures, 0 missing receipts.

[Fixtures 1](ice-kit-ice-t1/001.md)
<!-- end ice-kit-ice-t1 -->

<!-- campaign ice-kit-ice-t2 -->
## [Ice kit · ice-t2](../stage-reports/ice-kit.md)

Check the selected route on an active quest with the planned supplies.

1 reached eel preparation with a fire feather.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `160673853399110` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t2.json)

**Diagnostic replay, no fresh credit.** 8 verified, 0 expected blocks, 0 failures, 0 missing receipts.

[Fixtures 1](ice-kit-ice-t2/001.md)
<!-- end ice-kit-ice-t2 -->

<!-- campaign ice-kit-ice-t4 -->
## [Ice kit · ice-t4](../stage-reports/ice-kit.md)

Check the selected route on an active quest with the planned supplies.

2 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 reached the Entrana route with ice gloves.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `87045814292326` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t4.json)

**Diagnostic replay, no fresh credit.** 6 verified, 0 expected blocks, 0 failures, 0 missing receipts.

[Fixtures 1](ice-kit-ice-t4/001.md)
<!-- end ice-kit-ice-t4 -->

<!-- campaign preflight-p5 -->
## [Preflight · p5](../stage-reports/preflight.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · [Run evidence and SHA-256 checksums](../evidence/preflight-p5.json) · campaign seed `261580820526611` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**Provisional receipts, no fresh credit.** 9 verified, 5 expected blocks, 0 failures, 1 missing receipt.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 231431650408252 | phoenix | 2904, 3510, 0 | 18.09 | eligible at 8 | Provisional | not-started (0) / 55 / 0 |
| clean | 82652575214759 | black-arm | 2904, 3510, 0 | 13.53 | eligible at 7 | Provisional | not-started (0) / 55 / 0 |
<!-- end preflight-p5 -->

<!-- campaign preflight-p6 -->
## [Preflight · p6](../stage-reports/preflight.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · [Run evidence and SHA-256 checksums](../evidence/preflight-p6.json) · campaign seed `211157695110275` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**10/10 fresh passes.** 10 verified, 5 expected blocks, 0 failures, 0 missing receipts.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 120270852654599 | phoenix | 2904, 3510, 0 | 14.29 | eligible at 8 | Fresh pass | not-started (0) / 55 / 0 |
| clean | 147135072899977 | black-arm | 2904, 3510, 0 | 15.62 | eligible at 8 | Fresh pass | not-started (0) / 55 / 0 |
<!-- end preflight-p6 -->

<!-- campaign accept-a3 -->
## [Accept the quest · a3](../stage-reports/accept.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · [Run evidence and SHA-256 checksums](../evidence/accept-a3.json) · campaign seed `162541199989851` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**10/10 fresh passes.** 14 verified, 0 expected blocks, 0 failures, 0 missing receipts.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 202840079935139 | black-arm | 2904, 3510, 0 | 24.28 | eligible at 8, accepted at 34 | Fresh pass | in-progress (1) / 55 / 0 |
| clean | 216212128628527 | phoenix | 2904, 3510, 0 | 24.67 | eligible at 8, accepted at 34 | Fresh pass | in-progress (1) / 55 / 0 |
<!-- end accept-a3 -->

<!-- campaign preflight--accept-r3clean -->
## [Preflight → acceptance · r3clean](../stage-reports/preflight--accept.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · [Run evidence and SHA-256 checksums](../evidence/preflight--accept-r3clean.json) · campaign seed `155616524585165` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 277472082445944 | black-arm | 2904, 3510, 0 | 27.29 | eligible at 9, accepted at 35 | Diagnostic pass | in-progress (1) / 55 / 0 |
<!-- end preflight--accept-r3clean -->

<!-- campaign preflight--accept-pa3 -->
## [Preflight → acceptance · pa3](../stage-reports/preflight--accept.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · [Run evidence and SHA-256 checksums](../evidence/preflight--accept-pa3.json) · campaign seed `41384389290112` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**10/10 fresh passes.** 13 verified, 0 expected blocks, 0 failures, 0 missing receipts.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 187634307383883 | black-arm | 2904, 3510, 0 | 23.96 | eligible at 9, accepted at 35 | Fresh pass | in-progress (1) / 55 / 0 |
| clean | 7577759578627 | phoenix | 2904, 3510, 0 | 25.54 | eligible at 8, accepted at 34 | Fresh pass | in-progress (1) / 55 / 0 |
<!-- end preflight--accept-pa3 -->

<!-- campaign preflight-p7 -->
## [Preflight · p7](../stage-reports/preflight.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`.

Candidate `ab810da0651df0a19acaf48ab7371a5893822bcc` · [Run evidence and SHA-256 checksums](../evidence/preflight-p7.json) · campaign seed `132364182464834` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

**Gate reset to 0/10.** 10 verified, 4 expected blocks, 1 failure, 0 missing receipts.

| Fixture | Seed | Gang | Start (x, z, plane) | Seconds | Observed ticks | Result | Saved journal / points / slots |
| --- | --- | --- | --- | --- | --- | --- | --- |
| clean | 60564234692684 | phoenix | 2904, 3510, 0 | 15.14 | eligible at 8 | Verified · reset | not-started (0) / 55 / 0 |
| clean | 237529004309600 | black-arm | 2904, 3510, 0 | 14.83 | eligible at 9 | Verified · reset | not-started (0) / 55 / 0 |
<!-- end preflight-p7 -->

## Ice gloves

**Diagnostic replay passed.** [glove02](../evidence/ice-gloves-glove02.json) · [ce4ecbe](https://github.com/notdiogenes/rs-sdk/commit/ce4ecbed53f3bfe8f2aa3555bbf69abb45b05045) · `clean` seed `146472704908631` · campaign `193` · 253.295 seconds · Bun 1.3.14 · 400 ms ticks · [Stage report](../stage-reports/ice-gloves.md#clean-encounter)

The [clean Phoenix fixture](../ice_gloves_cases.py) starts in the cavern with no injected fault. Verify personal kill credit, exact-tile pickup and retention through the west return. [Checks](../ice_gloves.py)

On life 1, the player reached the cavern checkpoint with Protect from Melee active and 99 Prayer. The controller recorded attacks on Ice Queen 795, index 4123, at client ticks 18 and 367. Defeat followed at 387. The pickup at (2865, 9955, 0) was dispatched at 388. Item 1580 rose from zero to one at 392. [glove02](../evidence/ice-gloves-glove02.json)

The five return landings were observed at client ticks 421, 426, 545, 552, 584. The player mined the rockslide at 590, reached the west side at 598 and handed off to `entrana` at 602. [glove02](../evidence/ice-gloves-glove02.json)

After [reload](../ice_gloves.py#L345-L354) at (2837, 3518, 0), the player held one pair of gloves, pickaxe 1265 and 8 meals, with 55/70 HP, 0 Prayer, J1, 55 quest points and no feather. [glove02](../evidence/ice-gloves-glove02.json)

Fresh gate credit remains zero. [The 43 Prayer case](../ice_gloves_cases.py#L41) still needs its own run.

## Eel fishing, Black Arm and reward replays

[Build a0f53ff](https://github.com/notdiogenes/rs-sdk/commit/a0f53ffbe608fdcc44c686dbed2ed648c6d7d9cc) · Campaign seed 193 · Zero fresh passes

| Checkpoint | Fixture seed | Receipt |
| --- | --- | --- |
| Catch a lava eel | 172855916574386 | [Fishing](../evidence/eel-fish-fish1.json) |
| Start the Black Arm assignment | 280468518914361 | [Katrine](../evidence/black-arm-arm1.json) |
| Hand in all three items | 223667756044701 | [Reward](../evidence/reward-pay2.json) |
| Start at completion | 280468518914361 | [Rerun](../evidence/rerun-again2.json) |

[Reward followed by a new invocation](../evidence/reward-earned2.json) used the separate after-reload fixture 188159823548954. These checkpoints start with individual seeded saves. Continuous play from admission remains unverified.

## Black Arm candlestick transfer

[Share candle](../stage-reports/share-candle.md) · [gift1](../evidence/share-candle-gift1.json) · [dcf0a65](https://github.com/notdiogenes/rs-sdk/commit/dcf0a65d6321bfe019f678d99469b027dd5c7935) · campaign 193 · `clean` seed `280468518914361` · 68.662 seconds · revision 289 · **Diagnostic pass, zero fresh credit.**

Black Arm started at the chest with both candles. The [treasure and mansion exits](../evidence/share-candle-gift1.json#L43-L76) landed at ticks 37 and 60, including an extra return inside the mansion before the final exit. Black Arm [offered one candle](../evidence/share-candle-gift1.json#L88-L99) at tick 114. Both clients confirmed the trade. Black Arm’s count fell from two to one at its tick 122 and Phoenix’s rose from zero to one at its tick 108. [Both accounts reloaded](../evidence/share-candle-gift1.json#L10-L20) with one candle and 30 coins each, at J12 and J5 respectively.


<!-- campaign preflight--accept-pa10 -->
## Preflight through acceptance · PA10

Start at the guild with an empty backpack. Apply to Achietties and read all three objectives, including the hint for the applicant’s own gang.

[PA10 receipts](../evidence/preflight--accept-pa10.json) · [controller and engine `dcf0a65d`](https://github.com/notdiogenes/rs-sdk/commit/dcf0a65d6321bfe019f678d99469b027dd5c7935) · campaign `93576369974381` · Bun 1.3.14 · 400 ms ticks.

**2/2 fresh passes** for this test in the [13/13 campaign](../stage-reports/preflight--accept.md). [Application checks](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/adapter.py#L192-L312)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| clean · Black Arm | [190878264593570](../evidence/preflight--accept-pa10.json#L832) | 29.625 | 10 → 36 | Spoke to Achietties at tick 10. Both choices and the gang hint matched. | J1, 55 QP, (2904,3510) |
| clean · Phoenix | [25433658375311](../evidence/preflight--accept-pa10.json#L1114) | 24.502 | 8 → 34 | Spoke to Achietties at tick 8. Both choices and the gang hint matched. | J1, 55 QP, (2903,3510) |
<!-- end preflight--accept-pa10 -->

<!-- campaign accept-a10 -->
## Apply to Achietties · A10

Start at the guild with an empty backpack. Apply to Achietties and read all three objectives, including the hint for the applicant’s own gang.

[A10 receipts](../evidence/accept-a10.json) · [controller and engine `dcf0a65d`](https://github.com/notdiogenes/rs-sdk/commit/dcf0a65d6321bfe019f678d99469b027dd5c7935) · campaign `234259464690482` · Bun 1.3.14 · 400 ms ticks.

**2/2 fresh passes** for this test in the [14/14 campaign](../stage-reports/accept.md). [Application checks](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/adapter.py#L192-L312)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| clean · Black Arm | [250083982177086](../evidence/accept-a10.json#L286) | 25.441 | 9 → 35 | Spoke to Achietties at tick 9. Both choices and the gang hint matched. | J1, 55 QP, (2904,3510) |
| clean · Phoenix | [144897291873027](../evidence/accept-a10.json#L1552) | 26.681 | 8 → 34 | Spoke to Achietties at tick 8. Both choices and the gang hint matched. | J1, 55 QP, (2903,3510) |
<!-- end accept-a10 -->

## Grip and the keyring

[The first two attempts](../stage-reports/grip.md#interrupted-clean-attempts) stopped before a qualifying lure could be verified. The [third attempt](../stage-reports/grip.md#same-seed-replay-after-the-fix) confirmed the defeat, the matching drop, Phoenix credit and both reloads. Campaign 193, fixture 280468518914361, zero fresh passes across the three runs.

## Joint run through the jail

[Full2](../stage-reports/end-to-end.md#paired-completion--full2) started both roles at J0. They crossed the jail doors in both directions, cooked their eels and landed at Brimhaven. [Black Arm stopped outside Grubor’s door](../evidence/end-to-end-full2.json#L6629-L6652) while [Phoenix waited for the key](../evidence/end-to-end-full2.json#L3362-L3377). Campaign 193, fixture 262190084633637, failed before either trade. Zero fresh passes.

## Black Arm arrival, Grubor and Trobert

Three separate [campaign 193 replays](../evidence/black-arm-outbound-arrive1.json#L1-L10) passed on [39057ca](https://github.com/notdiogenes/rs-sdk/commit/39057ca3da7dbd44565272a9da137ad5eff7e3fa). [Grubor](../evidence/grubor-grubor1.json#L1-L10) and [papers](../evidence/papers-papers1.json#L1-L10) used clean starting saves. The shore restart was a Q01 case. **Zero fresh credit.**

| Stage | Case seed | Seconds | Verified result |
| --- | ---: | ---: | --- |
| [Black Arm outbound](../stage-reports/black-arm-outbound.md) | 228487030045813 | [38.94](../evidence/black-arm-outbound-arrive1.json#L297-L300) | [J7 at tick 66](../evidence/black-arm-outbound-arrive1.json#L362-L374) outside door 2626 at (2810, 3170), with all 90 coins. |
| [Grubor](../stage-reports/grubor.md) | 280468518914361 | [29.138](../evidence/grubor-grubor1.json#L218-L221) | [Option 2 at tick 21](../evidence/grubor-grubor1.json#L243-L251), then [entry at tick 37](../evidence/grubor-grubor1.json#L265-L275) and J8 inside at (2811, 3170). |
| [Papers](../stage-reports/papers.md) | 248063626327690 | [32.309](../evidence/papers-papers1.json#L118-L121) | [Trobert at tick 22](../evidence/papers-papers1.json#L142-L153), then [J9 at tick 48](../evidence/papers-papers1.json#L185-L187) and one set of papers after reload. |

<!-- campaign fire-feather-fresh-219570054184939 -->
## Fire feather campaign 219570054184939

Follow the normal controller from the declared starting checkpoint. Recorded 1 successful case and 0 expected refusals, with 0 failures. Handoff numbers use controller ticks.

[Receipts and checksums](../evidence/fire-feather-fresh-219570054184939.json) · [Candidate `af0bb25`](https://github.com/notdiogenes/rs-sdk/commit/af0bb25d27e02531ea9624b6b61424f5d4dbbe59) · [Engine checkout `af0bb25`](https://github.com/notdiogenes/rs-sdk/commit/af0bb25d27e02531ea9624b6b61424f5d4dbbe59) · Campaign `219570054184939` · Bun 1.3.14 · Python 3.12.16 · 400 ms ticks

[Campaign report](../stage-reports/fire-feather.md#fresh-campaign-219570054184939) · [Handoff and reload checks](../heroes_feather.py)

| Case and gang | Fixture seed | Start tile | Seconds | Observed effect | Reload |
| --- | --- | --- | ---: | --- | --- |
| `clean` · phoenix | [32060374659358](../evidence/fire-feather-fresh-219570054184939.json#L13826) | (2846, 3386, 0) | 26.405 | Fire Bird credited at 25, feather gained at 28, journal verified at 32 | J1, 55 QP, (2851, 3387, 0), 1 feather, 1 pair of gloves |
<!-- end fire-feather-fresh-219570054184939 -->

## Campaign 239622659381195

[`2d7d4ac`](https://github.com/notdiogenes/rs-sdk/commit/2d7d4acc87e6ff9231744af584403407fad41aed) ran the 37-case plan at 400 ms. 33 passes, 0 expected refusals, 4 failures, 0 incomplete. Fresh qualification credit is 0. Gate `fail`. [Campaign receipt](../evidence/eel-oil-201-campaign-239622659381195.json)

| Fixture | Fixture seed | Result | Observation | Seconds |
| --- | ---: | --- | --- | ---: |
| `clean` | `94052437915055` | Pass | Observed 1 of item 1582 at tick 94. Reloaded at [3092, 3245, 0] with 55 quest points. | 54.049 |
