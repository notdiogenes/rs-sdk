# Falador · load--cast

Verify the declared observable checkpoint or handoff in the normal controller and the reloaded save.

## [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · fail

[Run 141220861256746](../evidence/load--cast-141220861256746.json) recorded 9 passes, 0 expected blocks, 1 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `526abeff791d3eb0eb19216319796c8d4dcde9a891f975a41ad006bdc3daf37a`.

Parent digests `load` `d37143b23b852250b1f85421587fcd71d7cd0e3b444d6ae8410209e1ce49d835`, `cast` `ae72b27565ca668a8eabe36b3b7091aa816f60c5fd25a633aef9da4a001b572f`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/tasks/falador-steel-cannonballs.ts)

### full-inventory-to-first-conversion · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 141220861256746](../evidence/load--cast-141220861256746.json) · Seed `167861114651619` · 42.93 s

Start bank for cannonballs, target 108. Bag 28 × item 1265. Bank 27 × item 2353, 1 × item 4. Fixture group/mode `stock`. load at tick 30, cast at tick 72; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag 1 × item 4, 4 × item 2, 26 × item 2353, bank 28 × item 1265. Fault proof `{"I01":{"freeSlots":0,"start":{"1265":28},"initialBank":{"2353":27,"4":1},"final":{"4":1,"2":4,"2353":26},"endSlots":0,"xpBefore":10847,"xpAfter":11784,"ticks":[30,72]},"S01":{"freeSlots":0,"start":{"1265":28},"initialBank":{"2353":27,"4":1},"final":{"4":1,"2":4,"2353":26},"endSlots":0,"xpBefore":10847,"xpAfter":11784,"ticks":[30,72]}}`.

### transition-h01 · Diagnostic pass

[H01](../test-reports/H01.md) · [Run 141220861256746](../evidence/load--cast-141220861256746.json) · Seed `138222602004261` · 48.24 s

Start bank for cannonballs, target 4. Bag 1 × item 4, 1 × item 946, 26 × item 1511. Bank 1 × item 2353. Fixture group/mode `transition`. load at tick 42, cast at tick 84; checks handoff-1, handoff-2, production-pack. Reloaded bag 1 × item 4, 4 × item 2, bank 1 × item 946, 26 × item 1511. Fault proof `{"H01":{"prior":[{"kind":"check","name":"prior-held","scenario":"H01","tick":20,"pack":28,"options":["Make X","Make 10","Make 5","\\n\\n\\n\\n15 Arrow Shafts","Make X","Make 10","Make 5","\\n\\n\\n\\nShort Bow","Make X","Make 10","Make 5","\\n\\n\\n\\nLong Bow"],"state":{"tick":20,"revision":21,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-stopped","tick":24,"plan":"paused","task":"train-fletching","state":{"tick":24,"revision":25,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}}],"priorDispatched":["useItemOnItem"],"exit":0,"replacementFirstAction":"closeModal","replacementTick":29}}`.

### transition-h02 · Diagnostic pass

[H02](../test-reports/H02.md) · [Run 141220861256746](../evidence/load--cast-141220861256746.json) · Seed `24138134128722` · 44.24 s

Start bank for cannonballs, target 4. Bag 1 × item 4, 1 × item 946, 26 × item 1511. Bank 1 × item 2353. Fixture group/mode `transition`. load at tick 42, cast at tick 84; checks handoff-1, handoff-2, production-pack. Reloaded bag 1 × item 4, 4 × item 2, bank 1 × item 946, 26 × item 1511. Fault proof `{"H02":{"prior":[{"kind":"check","name":"prior-held","scenario":"H02","tick":17,"pack":28,"options":["Make X","Make 10","Make 5","\\n\\n\\n\\n15 Arrow Shafts","Make X","Make 10","Make 5","\\n\\n\\n\\nShort Bow","Make X","Make 10","Make 5","\\n\\n\\n\\nLong Bow"],"state":{"tick":17,"revision":18,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-stopped","tick":21,"plan":"paused","task":"train-fletching","state":{"tick":21,"revision":22,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-delivered","releaseTick":34,"aborted":true,"connected":false,"success":true}],"priorDispatched":["useItemOnItem"],"exit":0,"replacementFirstAction":"closeModal","replacementTick":29}}`.

### navigation-blocked-walk · Failed case

[N02](../test-reports/N02.md) · [Run 141220861256746](../evidence/load--cast-141220861256746.json) · Seed `90095043308670` · 29.57 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `navigation`. No verified handoff; checks none. First failure Expected stationary player until the next accepted movement.

### clean · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 141220861256746](../evidence/load--cast-141220861256746.json) · Seed `65324926491908` · 36.06 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `clean`. load at tick 18, cast at tick 59; checks handoff-1, handoff-2. Reloaded bag 1 × item 4, 4 × item 2, bank empty.

### transition-fresh · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 141220861256746](../evidence/load--cast-141220861256746.json) · Seed `261604352376741` · 38.49 s

Start bank for cannonballs, target 4. Bag 1 × item 4, 1 × item 946, 26 × item 1511. Bank 1 × item 2353. Fixture group/mode `transition`. load at tick 20, cast at tick 62; checks handoff-1, handoff-2, production-pack. Reloaded bag 1 × item 4, 4 × item 2, bank 1 × item 946, 26 × item 1511.

### action-stale-cast · Diagnostic pass

[R02](../test-reports/R02.md) · [Run 141220861256746](../evidence/load--cast-141220861256746.json) · Seed `152408828741100` · 70.34 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `runtime`. load at tick 18, cast at tick 144; checks handoff-1, handoff-2, action-recovery. Reloaded bag 1 × item 4, 4 × item 2, bank empty. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"cast","occurrence":1},"observations":[{"event":"freeze","tick":40,"life":1,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"phase":"before"},{"event":"stale","tick":40,"life":1,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"age":10321,"frames":27},{"event":"fresh","tick":67,"life":1,"tile":[2975,3367,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"age":7,"frames":28},{"event":"forward","tick":117,"life":1,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"type":"useItemOnLoc","age":32},{"event":"freeze","tick":117,"life":1,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"phase":"during"},{"event":"stale","tick":117,"life":1,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"age":10224,"frames":27},{"event":"fresh","tick":144,"life":1,"tile":[2974,3370,0],"bag":{"2":4,"4":1},"bank":null,"xp":11784,"age":10,"frames":28}],"loadRechecks":[{"step":"load","tick":94,"evidence":{"tile":[3011,3355,0],"lifeId":1,"bag":{"4":1,"2353":1},"bank":{}}}]}}`.

### death-between-steps · Diagnostic pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 141220861256746](../evidence/load--cast-141220861256746.json) · Seed `257667942932857` · 141.94 s

Start bank for cannonballs, target 4. Bag empty. Bank 2 × item 2353, 2 × item 4. Fixture group/mode `pair-loss`. load at tick 18, cast at tick 320; checks native-death, handoff-1, handoff-2, source-bank, required-items. Reloaded bag 1 × item 4, 4 × item 2, bank empty. Fault proof `{"C01":{"engine":{"tick":49,"attempt":1,"item":2353,"skull":true,"tile":[2975,3367,0],"modal":-1,"furnace":2781,"slot":1},"sent":{"tick":40,"life":1,"dead":false,"hp":10,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"worn":{},"action":"useItemOnLoc"},"dead":{"tick":42,"life":1,"dead":true,"hp":0,"tile":[2977,3367,0],"bag":{"4":1,"2353":1},"worn":{}},"respawn":{"tick":48,"life":2,"dead":false,"hp":10,"tile":[3221,3218,0],"bag":{},"worn":{}},"lost":{"4":1,"2353":1},"retry":{"tick":301,"life":2,"dead":false,"hp":10,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"worn":{},"action":"useItemOnLoc"}},"I02":{"respawn":{"tick":48,"life":2,"dead":false,"hp":10,"tile":[3221,3218,0],"bag":{},"worn":{}},"source":{"kind":"milestone","name":"falador-source","tick":277,"lifeId":2,"id":2353,"itemId":2353,"source":"bank","held":0,"withdrawn":1,"count":1,"bankBefore":1,"bankAfter":0}}}`.

### navigation-upstairs · Diagnostic pass

[N01](../test-reports/N01.md) · [Run 141220861256746](../evidence/load--cast-141220861256746.json) · Seed `214286268955558` · 43.76 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `navigation`. load at tick 41, cast at tick 83; checks handoff-1, handoff-2, travel-proof. Reloaded bag 1 × item 4, 4 × item 2, bank empty. Fault proof `{"N01":{"origin":[3021,3344,1],"startTick":3,"stairs":[3019,3343],"descentTick":9,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":3021,"z":3344,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":32}}}`.

### action-retry-cast · Diagnostic pass

[A01](../test-reports/A01.md) · [Run 141220861256746](../evidence/load--cast-141220861256746.json) · Seed `173452172256086` · 92.62 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `runtime`. load at tick 19, cast at tick 196; checks handoff-1, handoff-2, action-recovery. Reloaded bag 1 × item 4, 4 × item 2, bank empty. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"cast","occurrence":1},"observations":[{"event":"no-effect","tick":41,"life":1,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"type":"useItemOnLoc"},{"event":"rejection","tick":126,"life":1,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"type":"useItemOnLoc"},{"event":"forward","tick":177,"life":1,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"type":"useItemOnLoc","age":34}],"loadRechecks":[{"step":"load","tick":100,"evidence":{"tile":[3011,3355,0],"lifeId":1,"bag":{"4":1,"2353":1},"bank":{}}},{"step":"load","tick":154,"evidence":{"tile":[3011,3355,0],"lifeId":1,"bag":{"4":1,"2353":1},"bank":{}}}]}}`.

## [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · fail

[Run 141220861256746-replay-90095043308670-95f624d](../evidence/load--cast-141220861256746-replay-90095043308670-95f624d.json) recorded 0 passes, 0 expected blocks, 1 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `526abeff791d3eb0eb19216319796c8d4dcde9a891f975a41ad006bdc3daf37a`.

Parent digests `load` `d37143b23b852250b1f85421587fcd71d7cd0e3b444d6ae8410209e1ce49d835`, `cast` `ae72b27565ca668a8eabe36b3b7091aa816f60c5fd25a633aef9da4a001b572f`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/tasks/falador-steel-cannonballs.ts)

### navigation-blocked-walk · Failed case

[N02](../test-reports/N02.md) · [Run 141220861256746-replay-90095043308670-95f624d](../evidence/load--cast-141220861256746-replay-90095043308670-95f624d.json) · Seed `90095043308670` · 33.38 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `navigation`. No verified handoff; checks none. First failure Controller did not observe the stalled movement.

## [b147e7ea](https://github.com/notdiogenes/rs-sdk/commit/b147e7ea8460e508debe1f22a9fa1f40ea7f3fcf) · replay

[Run 141220861256746-replay-90095043308670-b147e7e](../evidence/load--cast-141220861256746-replay-90095043308670-b147e7e.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `7bbf90bc2f6c4d733c882734c36a8e917e1ed0f7afd5fe13519390bc107d0ebf`.

Parent digests `load` `d37143b23b852250b1f85421587fcd71d7cd0e3b444d6ae8410209e1ce49d835`, `cast` `ae72b27565ca668a8eabe36b3b7091aa816f60c5fd25a633aef9da4a001b572f`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/b147e7ea8460e508debe1f22a9fa1f40ea7f3fcf/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/b147e7ea8460e508debe1f22a9fa1f40ea7f3fcf/control/tasks/falador-steel-cannonballs.ts)

### navigation-blocked-walk · Diagnostic pass

[N02](../test-reports/N02.md) · [Run 141220861256746-replay-90095043308670-b147e7e](../evidence/load--cast-141220861256746-replay-90095043308670-b147e7e.json) · Seed `90095043308670` · 39.47 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `navigation`. load at tick 32, cast at tick 73; checks handoff-1, handoff-2, travel-proof. Reloaded bag 1 × item 4, 4 × item 2, bank empty. Fault proof `{"N02":{"engineStimulus":{"tick":17,"tile":[3012,3362,0],"target":[3012,3355],"result":"interrupted"},"engineRelease":{"tick":24,"tile":[3012,3362,0],"target":[3012,3355],"result":"open"},"observations":[{"tick":12,"x":3012,"z":3362},{"tick":13,"x":3012,"z":3362},{"tick":14,"x":3012,"z":3362},{"tick":15,"x":3012,"z":3362}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":3011,"z":3355,"level":0},"destination":{"x":2975,"z":3368,"level":0},"end":{"x":2976,"z":3367,"level":0},"tick":54}}}`.
