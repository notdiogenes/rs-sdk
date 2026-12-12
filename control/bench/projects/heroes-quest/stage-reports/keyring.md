# Grip’s keyring

**Verified at 400 ms and 140 ms.** Both [standard](../evidence/keyring-retry-193.json) and [accelerated](../evidence/keyring-fast-193.json) replays saved Black Arm at J11 with one keyring (1588) and 55 QP. Campaign 193, fixture 248063626327690. Targeted diagnostics earn zero fresh passes.

## Search recovery

I stopped the [first 140 ms run](../evidence/keyring-route193.json) after 54 quick-look choices. Phoenix never saw Grip at the window. The [first 400 ms run](../evidence/keyring-disconnect-193.json) lost a client or engine during the exchange.

The [controller change and regression](https://github.com/notdiogenes/rs-sdk/commit/bbd1a30f583ae04018939cfd69eec8ee3d505725) allow more time after repeated searches when Grip stays west of the window. The first sighting still needs the [original window tiles](../../../../tasks/quests/heroes-quest/grip-window.ts). The late-arrival test failed before the change and passed afterward. All 328 Heroes controller tests and 256 project tests passed.

The local retries needed one cupboard choice at 400 ms and two at 140 ms. The delayed arrival is covered by the regression test. [Cupboard](../evidence/cupboard-post-193.json) and [Grip](../evidence/grip-post-193.json) also passed individually on the changed controller.
