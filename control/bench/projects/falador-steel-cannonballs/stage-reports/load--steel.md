# Falador · load--steel

Verify the declared observable checkpoint or handoff in the normal controller and the reloaded save.

## [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · fail

[Run 77721772580250](../evidence/load--steel-77721772580250.json) recorded 9 passes, 0 expected blocks, 1 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `b1513a12c13abce78aec31659f66c9ee89fc8c97728abf669472ac99048af692`.

Parent digests `load` `d37143b23b852250b1f85421587fcd71d7cd0e3b444d6ae8410209e1ce49d835`, `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/tasks/falador-steel-cannonballs.ts)

### transition-h01 · Diagnostic pass

[H01](../test-reports/H01.md) · [Run 77721772580250](../evidence/load--steel-77721772580250.json) · Seed `82686531742699` · 47.21 s

Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. Fixture group/mode `transition`. load at tick 40, steel at tick 76; checks handoff-1, handoff-2, production-pack. Reloaded bag 1 × item 2353, bank 1 × item 946, 26 × item 1511. Fault proof `{"H01":{"prior":[{"kind":"check","name":"prior-held","scenario":"H01","tick":16,"pack":28,"options":["Make X","Make 10","Make 5","\\n\\n\\n\\n15 Arrow Shafts","Make X","Make 10","Make 5","\\n\\n\\n\\nShort Bow","Make X","Make 10","Make 5","\\n\\n\\n\\nLong Bow"],"state":{"tick":16,"revision":17,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-stopped","tick":20,"plan":"paused","task":"train-fletching","state":{"tick":20,"revision":21,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}}],"priorDispatched":["useItemOnItem"],"exit":0,"replacementFirstAction":"closeModal","replacementTick":26}}`.

### navigation-blocked-walk · Failed case

[N02](../test-reports/N02.md) · [Run 77721772580250](../evidence/load--steel-77721772580250.json) · Seed `231571662309311` · 33.7 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `navigation`. No verified handoff; checks none. First failure Controller did not observe the stalled movement.

### action-retry-steel · Diagnostic pass

[A01](../test-reports/A01.md) · [Run 77721772580250](../evidence/load--steel-77721772580250.json) · Seed `55536727385514` · 87.22 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `runtime`. load at tick 18, steel at tick 186; checks handoff-1, handoff-2, action-recovery. Reloaded bag 1 × item 2353, bank empty. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"steel","occurrence":1},"observations":[{"event":"no-effect","tick":41,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"type":"useItemOnLoc"},{"event":"rejection","tick":122,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"type":"useItemOnLoc"},{"event":"forward","tick":172,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"type":"useItemOnLoc","age":24}],"loadRechecks":[{"step":"load","tick":100,"evidence":{"tile":[3011,3355,0],"lifeId":1,"bag":{"440":1,"453":2},"bank":{}}},{"step":"load","tick":150,"evidence":{"tile":[3011,3355,0],"lifeId":1,"bag":{"440":1,"453":2},"bank":{}}}]}}`.

### transition-fresh · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 77721772580250](../evidence/load--steel-77721772580250.json) · Seed `214164303217577` · 33.56 s

Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. Fixture group/mode `transition`. load at tick 22, steel at tick 58; checks handoff-1, handoff-2, production-pack. Reloaded bag 1 × item 2353, bank 1 × item 946, 26 × item 1511.

### clean · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 77721772580250](../evidence/load--steel-77721772580250.json) · Seed `187429447944383` · 34.03 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `clean`. load at tick 18, steel at tick 55; checks handoff-1, handoff-2. Reloaded bag 1 × item 2353, bank empty.

### navigation-upstairs · Diagnostic pass

[N01](../test-reports/N01.md) · [Run 77721772580250](../evidence/load--steel-77721772580250.json) · Seed `23007985985292` · 44.23 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `navigation`. load at tick 43, steel at tick 79; checks handoff-1, handoff-2, travel-proof. Reloaded bag 1 × item 2353, bank empty. Fault proof `{"N01":{"origin":[3021,3344,1],"startTick":3,"stairs":[3019,3343],"descentTick":9,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":3021,"z":3344,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":33}}}`.

### full-inventory-to-first-conversion · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 77721772580250](../evidence/load--steel-77721772580250.json) · Seed `118385764169785` · 35.95 s

Start bank for steel, target 9. Bag 28 × item 1265. Bank 9 × item 440, 18 × item 453. Fixture group/mode `stock`. load at tick 22, steel at tick 58; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag 1 × item 2353, 8 × item 440, 16 × item 453, bank 28 × item 1265. Fault proof `{"I01":{"freeSlots":0,"start":{"1265":28},"initialBank":{"440":9,"453":18},"final":{"2353":1,"440":8,"453":16},"endSlots":3,"xpBefore":7345,"xpAfter":7782,"ticks":[22,58]},"S01":{"freeSlots":0,"start":{"1265":28},"initialBank":{"440":9,"453":18},"final":{"2353":1,"440":8,"453":16},"endSlots":3,"xpBefore":7345,"xpAfter":7782,"ticks":[22,58]}}`.

### death-between-steps · Diagnostic pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 77721772580250](../evidence/load--steel-77721772580250.json) · Seed `221813606986023` · 142.49 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 440, 4 × item 453. Fixture group/mode `pair-loss`. load at tick 20, steel at tick 320; checks native-death, handoff-1, handoff-2, source-bank, required-items. Reloaded bag 1 × item 2353, bank empty. Fault proof `{"C01":{"engine":{"tick":55,"attempt":1,"item":453,"skull":true,"tile":[2975,3367,0],"modal":-1,"furnace":2781,"slot":1},"sent":{"tick":43,"life":1,"dead":false,"hp":10,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"worn":{},"action":"useItemOnLoc"},"dead":{"tick":45,"life":1,"dead":true,"hp":0,"tile":[2977,3367,0],"bag":{"440":1,"453":2},"worn":{}},"respawn":{"tick":51,"life":2,"dead":false,"hp":10,"tile":[3222,3217,0],"bag":{},"worn":{}},"lost":{"440":1,"453":2},"retry":{"tick":306,"life":2,"dead":false,"hp":10,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"worn":{},"action":"useItemOnLoc"}},"I02":{"respawn":{"tick":51,"life":2,"dead":false,"hp":10,"tile":[3222,3217,0],"bag":{},"worn":{}},"source":{"kind":"milestone","name":"falador-source","tick":278,"lifeId":2,"id":440,"itemId":440,"source":"bank","held":0,"withdrawn":1,"count":1,"bankBefore":1,"bankAfter":0}}}`.

### transition-h02 · Diagnostic pass

[H02](../test-reports/H02.md) · [Run 77721772580250](../evidence/load--steel-77721772580250.json) · Seed `168085826597571` · 44.61 s

Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. Fixture group/mode `transition`. load at tick 43, steel at tick 79; checks handoff-1, handoff-2, production-pack. Reloaded bag 1 × item 2353, bank 1 × item 946, 26 × item 1511. Fault proof `{"H02":{"prior":[{"kind":"check","name":"prior-held","scenario":"H02","tick":19,"pack":28,"options":["Make X","Make 10","Make 5","\\n\\n\\n\\n15 Arrow Shafts","Make X","Make 10","Make 5","\\n\\n\\n\\nShort Bow","Make X","Make 10","Make 5","\\n\\n\\n\\nLong Bow"],"state":{"tick":19,"revision":20,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-stopped","tick":23,"plan":"paused","task":"train-fletching","state":{"tick":23,"revision":24,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-delivered","releaseTick":34,"aborted":true,"connected":false,"success":true}],"priorDispatched":["useItemOnItem"],"exit":0,"replacementFirstAction":"closeModal","replacementTick":29}}`.

### action-stale-steel · Diagnostic pass

[R02](../test-reports/R02.md) · [Run 77721772580250](../evidence/load--steel-77721772580250.json) · Seed `188157653013760` · 73.57 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `runtime`. load at tick 24, steel at tick 149; checks handoff-1, handoff-2, action-recovery. Reloaded bag 1 × item 2353, bank empty. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"steel","occurrence":1},"observations":[{"event":"freeze","tick":47,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"phase":"before"},{"event":"stale","tick":47,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"age":10365,"frames":27},{"event":"fresh","tick":74,"life":1,"tile":[2975,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"age":7,"frames":28},{"event":"forward","tick":123,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"type":"useItemOnLoc","age":30},{"event":"freeze","tick":123,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"phase":"during"},{"event":"stale","tick":123,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"age":10050,"frames":26},{"event":"fresh","tick":149,"life":1,"tile":[2974,3370,0],"bag":{"2353":1},"bank":null,"xp":7782,"age":7,"frames":27}],"loadRechecks":[{"step":"load","tick":101,"evidence":{"tile":[3011,3355,0],"lifeId":1,"bag":{"440":1,"453":2},"bank":{}}}]}}`.

## [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · fail

[Run 77721772580250-replay-231571662309311-95f624d](../evidence/load--steel-77721772580250-replay-231571662309311-95f624d.json) recorded 0 passes, 0 expected blocks, 1 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `b1513a12c13abce78aec31659f66c9ee89fc8c97728abf669472ac99048af692`.

Parent digests `load` `d37143b23b852250b1f85421587fcd71d7cd0e3b444d6ae8410209e1ce49d835`, `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/tasks/falador-steel-cannonballs.ts)

### navigation-blocked-walk · Failed case

[N02](../test-reports/N02.md) · [Run 77721772580250-replay-231571662309311-95f624d](../evidence/load--steel-77721772580250-replay-231571662309311-95f624d.json) · Seed `231571662309311` · 30.04 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `navigation`. No verified handoff; checks none. First failure Expected stationary player until the next accepted movement.

## [b147e7ea](https://github.com/notdiogenes/rs-sdk/commit/b147e7ea8460e508debe1f22a9fa1f40ea7f3fcf) · replay

[Run 77721772580250-replay-231571662309311-b147e7e](../evidence/load--steel-77721772580250-replay-231571662309311-b147e7e.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `00e41124dc90d4829b03d1e0246548de0a4ea98411518e3aacc5205820201f81`.

Parent digests `load` `d37143b23b852250b1f85421587fcd71d7cd0e3b444d6ae8410209e1ce49d835`, `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/b147e7ea8460e508debe1f22a9fa1f40ea7f3fcf/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/b147e7ea8460e508debe1f22a9fa1f40ea7f3fcf/control/tasks/falador-steel-cannonballs.ts)

### navigation-blocked-walk · Diagnostic pass

[N02](../test-reports/N02.md) · [Run 77721772580250-replay-231571662309311-b147e7e](../evidence/load--steel-77721772580250-replay-231571662309311-b147e7e.json) · Seed `231571662309311` · 38.01 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `navigation`. load at tick 32, steel at tick 68; checks handoff-1, handoff-2, travel-proof. Reloaded bag 1 × item 2353, bank empty. Fault proof `{"N02":{"engineStimulus":{"tick":16,"tile":[3012,3362,0],"target":[3012,3355],"result":"interrupted"},"engineRelease":{"tick":23,"tile":[3012,3362,0],"target":[3012,3355],"result":"open"},"observations":[{"tick":11,"x":3012,"z":3362},{"tick":12,"x":3012,"z":3362},{"tick":13,"x":3012,"z":3362},{"tick":14,"x":3012,"z":3362}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":3011,"z":3355,"level":0},"destination":{"x":2975,"z":3368,"level":0},"end":{"x":2976,"z":3367,"level":0},"tick":54}}}`.

## [b147e7ea](https://github.com/notdiogenes/rs-sdk/commit/b147e7ea8460e508debe1f22a9fa1f40ea7f3fcf) · pass

[Run 3613532290027-fresh-b147e7e](../evidence/load--steel-3613532290027-fresh-b147e7e.json) recorded 10 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 10.

Scope digest `00e41124dc90d4829b03d1e0246548de0a4ea98411518e3aacc5205820201f81`.

Parent digests `load` `d37143b23b852250b1f85421587fcd71d7cd0e3b444d6ae8410209e1ce49d835`, `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/b147e7ea8460e508debe1f22a9fa1f40ea7f3fcf/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/b147e7ea8460e508debe1f22a9fa1f40ea7f3fcf/control/tasks/falador-steel-cannonballs.ts)

### death-between-steps · Fresh pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 3613532290027-fresh-b147e7e](../evidence/load--steel-3613532290027-fresh-b147e7e.json) · Seed `169622922326618` · 146.42 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 440, 4 × item 453. Fixture group/mode `pair-loss`. load at tick 23, steel at tick 321; checks native-death, handoff-1, handoff-2, source-bank, required-items. Reloaded bag 1 × item 2353, bank empty. Fault proof `{"C01":{"engine":{"tick":53,"attempt":1,"item":453,"skull":true,"tile":[2975,3367,0],"modal":-1,"furnace":2781,"slot":1},"sent":{"tick":45,"life":1,"dead":false,"hp":10,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"worn":{},"action":"useItemOnLoc"},"dead":{"tick":47,"life":1,"dead":true,"hp":0,"tile":[2977,3367,0],"bag":{"440":1,"453":2},"worn":{}},"respawn":{"tick":53,"life":2,"dead":false,"hp":10,"tile":[3221,3219,0],"bag":{},"worn":{}},"lost":{"440":1,"453":2},"retry":{"tick":307,"life":2,"dead":false,"hp":10,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"worn":{},"action":"useItemOnLoc"}},"I02":{"respawn":{"tick":53,"life":2,"dead":false,"hp":10,"tile":[3221,3219,0],"bag":{},"worn":{}},"source":{"kind":"milestone","name":"falador-source","tick":280,"lifeId":2,"id":440,"itemId":440,"source":"bank","held":0,"withdrawn":1,"count":1,"bankBefore":1,"bankAfter":0}}}`.

### navigation-blocked-walk · Fresh pass

[N02](../test-reports/N02.md) · [Run 3613532290027-fresh-b147e7e](../evidence/load--steel-3613532290027-fresh-b147e7e.json) · Seed `238756437919208` · 43.94 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `navigation`. load at tick 34, steel at tick 70; checks handoff-1, handoff-2, travel-proof. Reloaded bag 1 × item 2353, bank empty. Fault proof `{"N02":{"engineStimulus":{"tick":24,"tile":[3012,3362,0],"target":[3012,3355],"result":"interrupted"},"engineRelease":{"tick":31,"tile":[3012,3362,0],"target":[3012,3355],"result":"open"},"observations":[{"tick":13,"x":3012,"z":3362},{"tick":13,"x":3012,"z":3362},{"tick":14,"x":3012,"z":3362},{"tick":15,"x":3012,"z":3362},{"tick":16,"x":3012,"z":3362}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":3011,"z":3355,"level":0},"destination":{"x":2975,"z":3368,"level":0},"end":{"x":2976,"z":3367,"level":0},"tick":56}}}`.

### action-stale-steel · Fresh pass

[R02](../test-reports/R02.md) · [Run 3613532290027-fresh-b147e7e](../evidence/load--steel-3613532290027-fresh-b147e7e.json) · Seed `126525385254533` · 71.23 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `runtime`. load at tick 20, steel at tick 146; checks handoff-1, handoff-2, action-recovery. Reloaded bag 1 × item 2353, bank empty. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"steel","occurrence":1},"observations":[{"event":"freeze","tick":42,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"phase":"before"},{"event":"stale","tick":42,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"age":10354,"frames":27},{"event":"fresh","tick":69,"life":1,"tile":[2975,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"age":10,"frames":28},{"event":"forward","tick":119,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"type":"useItemOnLoc","age":25},{"event":"freeze","tick":119,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"phase":"during"},{"event":"stale","tick":119,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"age":10394,"frames":27},{"event":"fresh","tick":146,"life":1,"tile":[2974,3370,0],"bag":{"2353":1},"bank":null,"xp":7782,"age":8,"frames":28}],"loadRechecks":[{"step":"load","tick":96,"evidence":{"tile":[3011,3355,0],"lifeId":1,"bag":{"440":1,"453":2},"bank":{}}}]}}`.

### transition-h02 · Fresh pass

[H02](../test-reports/H02.md) · [Run 3613532290027-fresh-b147e7e](../evidence/load--steel-3613532290027-fresh-b147e7e.json) · Seed `22381261797384` · 43.37 s

Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. Fixture group/mode `transition`. load at tick 41, steel at tick 78; checks handoff-1, handoff-2, production-pack. Reloaded bag 1 × item 2353, bank 1 × item 946, 26 × item 1511. Fault proof `{"H02":{"prior":[{"kind":"check","name":"prior-held","scenario":"H02","tick":19,"pack":28,"options":["Make X","Make 10","Make 5","\\n\\n\\n\\n15 Arrow Shafts","Make X","Make 10","Make 5","\\n\\n\\n\\nShort Bow","Make X","Make 10","Make 5","\\n\\n\\n\\nLong Bow"],"state":{"tick":19,"revision":20,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-stopped","tick":23,"plan":"paused","task":"train-fletching","state":{"tick":23,"revision":24,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-delivered","releaseTick":32,"aborted":true,"connected":false,"success":true}],"priorDispatched":["useItemOnItem"],"exit":0,"replacementFirstAction":"closeModal","replacementTick":27}}`.

### full-inventory-to-first-conversion · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 3613532290027-fresh-b147e7e](../evidence/load--steel-3613532290027-fresh-b147e7e.json) · Seed `129293106941614` · 34.85 s

Start bank for steel, target 9. Bag 28 × item 1265. Bank 9 × item 440, 18 × item 453. Fixture group/mode `stock`. load at tick 22, steel at tick 58; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag 1 × item 2353, 8 × item 440, 16 × item 453, bank 28 × item 1265. Fault proof `{"I01":{"freeSlots":0,"start":{"1265":28},"initialBank":{"440":9,"453":18},"final":{"2353":1,"440":8,"453":16},"endSlots":3,"xpBefore":7345,"xpAfter":7782,"ticks":[22,58]},"S01":{"freeSlots":0,"start":{"1265":28},"initialBank":{"440":9,"453":18},"final":{"2353":1,"440":8,"453":16},"endSlots":3,"xpBefore":7345,"xpAfter":7782,"ticks":[22,58]}}`.

### transition-h01 · Fresh pass

[H01](../test-reports/H01.md) · [Run 3613532290027-fresh-b147e7e](../evidence/load--steel-3613532290027-fresh-b147e7e.json) · Seed `114447479279499` · 41.15 s

Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. Fixture group/mode `transition`. load at tick 40, steel at tick 76; checks handoff-1, handoff-2, production-pack. Reloaded bag 1 × item 2353, bank 1 × item 946, 26 × item 1511. Fault proof `{"H01":{"prior":[{"kind":"check","name":"prior-held","scenario":"H01","tick":17,"pack":28,"options":["Make X","Make 10","Make 5","\\n\\n\\n\\n15 Arrow Shafts","Make X","Make 10","Make 5","\\n\\n\\n\\nShort Bow","Make X","Make 10","Make 5","\\n\\n\\n\\nLong Bow"],"state":{"tick":17,"revision":18,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-stopped","tick":21,"plan":"paused","task":"train-fletching","state":{"tick":21,"revision":22,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}}],"priorDispatched":["useItemOnItem"],"exit":0,"replacementFirstAction":"closeModal","replacementTick":26}}`.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 3613532290027-fresh-b147e7e](../evidence/load--steel-3613532290027-fresh-b147e7e.json) · Seed `242102466253780` · 33.58 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `clean`. load at tick 18, steel at tick 55; checks handoff-1, handoff-2. Reloaded bag 1 × item 2353, bank empty.

### navigation-upstairs · Fresh pass

[N01](../test-reports/N01.md) · [Run 3613532290027-fresh-b147e7e](../evidence/load--steel-3613532290027-fresh-b147e7e.json) · Seed `166704243998805` · 46.4 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `navigation`. load at tick 43, steel at tick 80; checks handoff-1, handoff-2, travel-proof. Reloaded bag 1 × item 2353, bank empty. Fault proof `{"N01":{"origin":[3021,3344,1],"startTick":3,"stairs":[3019,3343],"descentTick":9,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":3021,"z":3344,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":32}}}`.

### transition-fresh · Fresh pass

[clean](../test-reports/clean.md) · [Run 3613532290027-fresh-b147e7e](../evidence/load--steel-3613532290027-fresh-b147e7e.json) · Seed `234661285040174` · 42.42 s

Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. Fixture group/mode `transition`. load at tick 20, steel at tick 57; checks handoff-1, handoff-2, production-pack. Reloaded bag 1 × item 2353, bank 1 × item 946, 26 × item 1511.

### action-retry-steel · Fresh pass

[A01](../test-reports/A01.md) · [Run 3613532290027-fresh-b147e7e](../evidence/load--steel-3613532290027-fresh-b147e7e.json) · Seed `55289643768432` · 101.81 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `runtime`. load at tick 20, steel at tick 197; checks handoff-1, handoff-2, action-recovery. Reloaded bag 1 × item 2353, bank empty. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"steel","occurrence":1},"observations":[{"event":"no-effect","tick":47,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"type":"useItemOnLoc"},{"event":"rejection","tick":128,"life":1,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"type":"useItemOnLoc"},{"event":"forward","tick":181,"life":1,"tile":[2977,3367,0],"bag":{"440":1,"453":2},"bank":null,"xp":7345,"type":"useItemOnLoc","age":53}],"loadRechecks":[{"step":"load","tick":106,"evidence":{"tile":[3011,3355,0],"lifeId":1,"bag":{"440":1,"453":2},"bank":{}}},{"step":"load","tick":156,"evidence":{"tile":[3011,3355,0],"lifeId":1,"bag":{"440":1,"453":2},"bank":{}}}]}}`.
