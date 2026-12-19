# Falador · cast--deposit

Verify the declared observable checkpoint or handoff in the normal controller and the reloaded save.

## [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · fail

[Run 190659992110668-replay-100571257711990](../evidence/cast--deposit-190659992110668-replay-100571257711990.json) recorded 0 passes, 0 expected blocks, 1 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `3e9d1e05bfdd2e18aefe33b9de4ee8bc18568548e48cafe5e3cf45d525e29206`.

Parent digests `cast` `ae72b27565ca668a8eabe36b3b7091aa816f60c5fd25a633aef9da4a001b572f`, `deposit` `faa6c07165ab019ceb7bc89712521a303347f1c489ddebe3b27b0088390b7977`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/tasks/falador-steel-cannonballs.ts)

### navigation-climb-after-conversion · Failed case

[N01](../test-reports/N01.md) · [Run 190659992110668-replay-100571257711990](../evidence/cast--deposit-190659992110668-replay-100571257711990.json) · Seed `100571257711990` · 18.47 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `navigation`. No verified handoff; checks none. First failure Navigation run failed, see task.log.

## [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · fail

[Run 190659992110668](../evidence/cast--deposit-190659992110668.json) recorded 6 passes, 0 expected blocks, 1 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `3e9d1e05bfdd2e18aefe33b9de4ee8bc18568548e48cafe5e3cf45d525e29206`.

Parent digests `cast` `ae72b27565ca668a8eabe36b3b7091aa816f60c5fd25a633aef9da4a001b572f`, `deposit` `faa6c07165ab019ceb7bc89712521a303347f1c489ddebe3b27b0088390b7977`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/tasks/falador-steel-cannonballs.ts)

### navigation-climb-after-conversion · Failed case

[N01](../test-reports/N01.md) · [Run 190659992110668](../evidence/cast--deposit-190659992110668.json) · Seed `100571257711990` · 15.82 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `navigation`. No verified handoff; checks none. First failure Navigation run failed, see task.log.

### full-inventory-across-bank · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 190659992110668](../evidence/cast--deposit-190659992110668.json) · Seed `20686550869876` · 35.67 s

Start furnace for cannonballs, target untargeted. Bag 96 × item 2, 1 × item 2353, 1 × item 4, 25 × item 1265. Bank empty. Fixture group/mode `stock`. cast at tick 20, deposit at tick 57; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag empty, bank 100 × item 2, 1 × item 4, 25 × item 1265. Fault proof `{"I01":{"freeSlots":0,"start":{"2":96,"2353":1,"4":1,"1265":25},"initialBank":{},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":11784,"ticks":[20,57]},"S01":{"freeSlots":0,"start":{"2":96,"2353":1,"4":1,"1265":25},"initialBank":{},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":11784,"ticks":[20,57]}}`.

### action-retry-deposit · Diagnostic pass

[A01](../test-reports/A01.md) · [Run 190659992110668](../evidence/cast--deposit-190659992110668.json) · Seed `270779137093568` · 46.76 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `action`. cast at tick 22, deposit at tick 83; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"deposit","occurrence":1},"observations":[{"event":"no-effect","tick":53,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"type":"bankDeposit"},{"event":"rejection","tick":66,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"type":"bankDeposit"},{"event":"forward","tick":79,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"type":"bankDeposit","age":7},{"event":"forward","tick":81,"life":1,"tile":[3011,3355,0],"bag":{"4":1},"bank":{"2":4},"xp":11784,"type":"bankDeposit","age":2}]}}`.

### clean · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 190659992110668](../evidence/cast--deposit-190659992110668.json) · Seed `74463927801769` · 38.35 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `clean`. cast at tick 20, deposit at tick 58; checks handoff-1, handoff-2. Reloaded bag empty, bank 4 × item 2, 1 × item 4.

### death-between-steps · Diagnostic pass

[C01](../test-reports/C01.md) · [Run 190659992110668](../evidence/cast--deposit-190659992110668.json) · Seed `97832515485956` · 130.67 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `pair-loss`. cast at tick 26, deposit at tick 294; checks native-death, handoff-1, handoff-2. Reloaded bag empty, bank 3 × item 2. Fault proof `{"C01":{"engine":{"tick":64,"attempt":1,"item":"bank-deposit","skull":false,"tile":[3011,3355,0],"modal":5292,"slot":0,"objectId":2},"sent":{"tick":58,"life":1,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"worn":{},"bank":{},"action":"bankDeposit"},"dead":{"tick":60,"life":1,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"worn":{}},"respawn":{"tick":66,"life":2,"dead":false,"hp":10,"tile":[3219,3218,0],"bag":{"2":3},"worn":{}},"lost":{"2":1,"4":1},"retry":{"tick":292,"life":2,"dead":false,"hp":9,"tile":[3011,3355,0],"bag":{"2":3},"worn":{},"bank":{},"action":"bankDeposit"}}}`.

### navigation-blocked-walk · Diagnostic pass

[N02](../test-reports/N02.md) · [Run 190659992110668](../evidence/cast--deposit-190659992110668.json) · Seed `265092025949502` · 40.8 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `navigation`. cast at tick 21, deposit at tick 65; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"N02":{"engineStimulus":{"tick":32,"tile":[2974,3368,0],"target":[2974,3373],"result":"interrupted"},"engineRelease":{"tick":39,"tile":[2974,3368,0],"target":[2974,3373],"result":"open"},"observations":[{"tick":24,"x":2974,"z":3368},{"tick":25,"x":2974,"z":3368},{"tick":26,"x":2974,"z":3368},{"tick":27,"x":2974,"z":3368}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2974,"z":3368,"level":0},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":57}}}`.

### action-stale-deposit · Diagnostic pass

[R02](../test-reports/R02.md) · [Run 190659992110668](../evidence/cast--deposit-190659992110668.json) · Seed `1010001976470` · 54.08 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `action`. cast at tick 19, deposit at tick 104; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"deposit","occurrence":1},"observations":[{"event":"freeze","tick":50,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"phase":"before"},{"event":"stale","tick":50,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"age":10059,"frames":25},{"event":"fresh","tick":76,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"age":22,"frames":26},{"event":"forward","tick":76,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"type":"bankDeposit","age":26},{"event":"freeze","tick":76,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"phase":"during"},{"event":"stale","tick":76,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"age":10002,"frames":25},{"event":"fresh","tick":102,"life":1,"tile":[3011,3355,0],"bag":{"4":1},"bank":{"2":4},"xp":11784,"age":12,"frames":26},{"event":"forward","tick":102,"life":1,"tile":[3011,3355,0],"bag":{"4":1},"bank":{"2":4},"xp":11784,"type":"bankDeposit","age":16}]}}`.

## [e110c85b](https://github.com/notdiogenes/rs-sdk/commit/e110c85bf00c90b373a1ec2483c08896044a2500) · replay

[Run 190659992110668-replay-100571257711990-e110c85](../evidence/cast--deposit-190659992110668-replay-100571257711990-e110c85.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `6eadf8c49d7ff0004f9a5cdacee68442f05ffe762b8422ae883e8b42d0880cb2`.

Parent digests `cast` `ae72b27565ca668a8eabe36b3b7091aa816f60c5fd25a633aef9da4a001b572f`, `deposit` `34364659f8b5d5f26fff863904dd2c58e7bec5c30deec3887e1a510c933fb19e`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/tasks/falador-steel-cannonballs.ts)

### navigation-climb-after-conversion · Diagnostic pass

[N01](../test-reports/N01.md) · [Run 190659992110668-replay-100571257711990-e110c85](../evidence/cast--deposit-190659992110668-replay-100571257711990-e110c85.json) · Seed `100571257711990` · 42.18 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `navigation`. cast at tick 18, deposit at tick 74; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"N01":{"origin":[2971,3373,1],"startTick":25,"stairs":[2971,3371],"descentTick":40,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2971,"z":3373,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":67}}}`.

## [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · replay

[Run 190659992110668-replay-100571257711990-95f624d](../evidence/cast--deposit-190659992110668-replay-100571257711990-95f624d.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `33be7b13b6a6e412a09cf4de8907a43131872ade807eec5a87ff59a4fc768da8`.

Parent digests `cast` `ae72b27565ca668a8eabe36b3b7091aa816f60c5fd25a633aef9da4a001b572f`, `deposit` `ac07d52347f7c45762bf884b80cd2f89d1038fe387d7f4657cd4e412385bfc5c`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/tasks/falador-steel-cannonballs.ts)

### navigation-climb-after-conversion · Diagnostic pass

[N01](../test-reports/N01.md) · [Run 190659992110668-replay-100571257711990-95f624d](../evidence/cast--deposit-190659992110668-replay-100571257711990-95f624d.json) · Seed `100571257711990` · 46.09 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `navigation`. cast at tick 24, deposit at tick 83; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"N01":{"origin":[2971,3373,1],"startTick":34,"stairs":[2971,3371],"descentTick":49,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2971,"z":3373,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":76}}}`.

## [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · pass

[Run 219296379133534](../evidence/cast--deposit-219296379133534.json) recorded 7 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 7.

Scope digest `33be7b13b6a6e412a09cf4de8907a43131872ade807eec5a87ff59a4fc768da8`.

Parent digests `cast` `ae72b27565ca668a8eabe36b3b7091aa816f60c5fd25a633aef9da4a001b572f`, `deposit` `ac07d52347f7c45762bf884b80cd2f89d1038fe387d7f4657cd4e412385bfc5c`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/tasks/falador-steel-cannonballs.ts)

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 219296379133534](../evidence/cast--deposit-219296379133534.json) · Seed `201244447425157` · 38.23 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `clean`. cast at tick 21, deposit at tick 56; checks handoff-1, handoff-2. Reloaded bag empty, bank 4 × item 2, 1 × item 4.

### action-retry-deposit · Fresh pass

[A01](../test-reports/A01.md) · [Run 219296379133534](../evidence/cast--deposit-219296379133534.json) · Seed `172952024684484` · 49.02 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `action`. cast at tick 22, deposit at tick 83; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"deposit","occurrence":1},"observations":[{"event":"no-effect","tick":53,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"type":"bankDeposit"},{"event":"rejection","tick":65,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"type":"bankDeposit"},{"event":"forward","tick":79,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"type":"bankDeposit","age":2},{"event":"forward","tick":81,"life":1,"tile":[3011,3355,0],"bag":{"4":1},"bank":{"2":4},"xp":11784,"type":"bankDeposit","age":4}]}}`.

### death-between-steps · Fresh pass

[C01](../test-reports/C01.md) · [Run 219296379133534](../evidence/cast--deposit-219296379133534.json) · Seed `115482977039072` · 128.36 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `pair-loss`. cast at tick 21, deposit at tick 289; checks native-death, handoff-1, handoff-2. Reloaded bag empty, bank 3 × item 2. Fault proof `{"C01":{"engine":{"tick":59,"attempt":1,"item":"bank-deposit","skull":false,"tile":[3011,3355,0],"modal":5292,"slot":0,"objectId":2},"sent":{"tick":52,"life":1,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"worn":{},"bank":{},"action":"bankDeposit"},"dead":{"tick":54,"life":1,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"worn":{}},"respawn":{"tick":60,"life":2,"dead":false,"hp":10,"tile":[3219,3219,0],"bag":{"2":3},"worn":{}},"lost":{"2":1,"4":1},"retry":{"tick":287,"life":2,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2":3},"worn":{},"bank":{},"action":"bankDeposit"}}}`.

### full-inventory-across-bank · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 219296379133534](../evidence/cast--deposit-219296379133534.json) · Seed `157210012513190` · 34.77 s

Start furnace for cannonballs, target untargeted. Bag 96 × item 2, 1 × item 2353, 1 × item 4, 25 × item 1265. Bank empty. Fixture group/mode `stock`. cast at tick 21, deposit at tick 58; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag empty, bank 100 × item 2, 1 × item 4, 25 × item 1265. Fault proof `{"I01":{"freeSlots":0,"start":{"2":96,"2353":1,"4":1,"1265":25},"initialBank":{},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":11784,"ticks":[21,58]},"S01":{"freeSlots":0,"start":{"2":96,"2353":1,"4":1,"1265":25},"initialBank":{},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":11784,"ticks":[21,58]}}`.

### action-stale-deposit · Fresh pass

[R02](../test-reports/R02.md) · [Run 219296379133534](../evidence/cast--deposit-219296379133534.json) · Seed `271511946970100` · 54.64 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `action`. cast at tick 22, deposit at tick 108; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"deposit","occurrence":1},"observations":[{"event":"freeze","tick":53,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"phase":"before"},{"event":"stale","tick":53,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"age":10392,"frames":26},{"event":"fresh","tick":80,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"age":5,"frames":27},{"event":"forward","tick":80,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"type":"bankDeposit","age":7},{"event":"freeze","tick":80,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"phase":"during"},{"event":"stale","tick":80,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":11784,"age":10022,"frames":26},{"event":"fresh","tick":106,"life":1,"tile":[3011,3355,0],"bag":{"4":1},"bank":{"2":4},"xp":11784,"age":6,"frames":27},{"event":"forward","tick":106,"life":1,"tile":[3011,3355,0],"bag":{"4":1},"bank":{"2":4},"xp":11784,"type":"bankDeposit","age":7}]}}`.

### navigation-climb-after-conversion · Fresh pass

[N01](../test-reports/N01.md) · [Run 219296379133534](../evidence/cast--deposit-219296379133534.json) · Seed `181798468691416` · 44.46 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `navigation`. cast at tick 20, deposit at tick 79; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"N01":{"origin":[2971,3373,1],"startTick":30,"stairs":[2971,3371],"descentTick":45,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2971,"z":3373,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":72}}}`.

### navigation-blocked-walk · Fresh pass

[N02](../test-reports/N02.md) · [Run 219296379133534](../evidence/cast--deposit-219296379133534.json) · Seed `10067012394494` · 40.44 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `navigation`. cast at tick 21, deposit at tick 65; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"N02":{"engineStimulus":{"tick":32,"tile":[2974,3368,0],"target":[2974,3373],"result":"interrupted"},"engineRelease":{"tick":39,"tile":[2974,3368,0],"target":[2974,3373],"result":"open"},"observations":[{"tick":23,"x":2974,"z":3368},{"tick":24,"x":2974,"z":3368},{"tick":25,"x":2974,"z":3368},{"tick":26,"x":2974,"z":3368}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2974,"z":3368,"level":0},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":57}}}`.
