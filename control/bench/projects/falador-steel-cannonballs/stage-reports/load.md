# Load checkpoint

Start at Falador East Bank with one complete steel recipe banked. Verify exact withdrawals and an empty bank. The [controller](../../../../tasks/falador-steel-cannonballs.ts) digest was `7388d97e0f4fae8721d8c4528cc0cca7e3d3eb293949f201990694c91c7b5f9b`. Fresh qualification remains pending.

## Clean controller run

The [fixture](../standard.py) used seed 195715915112728. One iron ore and two coal in the bag, with the bank empty at tick 24. The reattached client and saved inventory agreed. [Run receipt](../evidence/clean-load.json) · [Clean tests](../test-reports/clean.md)

### Earlier failed verification

[Seed 254535107808747](../evidence/clean-load-before.json) reached the live handoff but failed the saved inventory comparison. The copied file still matched the original seed byte for byte. [The runner](../../../script-project/local_game.py) now waits for advancing ticks on reattachment before it copies the checkpoint. The clean run above passed after that change.

## [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · interrupted-no-summary

[Run 48311483182139](../evidence/load-48311483182139.json) recorded 42 passes, 0 expected blocks, 0 failures and 1 incomplete cases. Fresh gate credit 0.

Scope digest `7ce7fef2c4aa6614ed33376a5b3fe34f2d66eabafaf205f346bd4232a40ee46c`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/tasks/falador-steel-cannonballs.ts)

### item-4-shop · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `126423983212646` · 114.92 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 995. Fixture group/mode `contention`. load at tick 253; checks handoff-1, source-shop, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":4,"carried":0,"equipped":0,"banked":0,"source":"shop"}}`.

### death-twice · Diagnostic pass

[C01](../test-reports/C01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `174937027208841` · 209.37 s

Start bank for cannonballs, target 4. Bag 1 × item 2353. Bank 1 × item 4. Fixture group/mode `twice`. load at tick 485; checks handoff-1, native-death. Reloaded bag 1 × item 2353, 1 × item 4, bank empty. Fault proof `{"C01":[{"dispatched":{"tick":12,"life":1,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{"4":1},"action":"bankWithdraw"},"dead":{"tick":14,"life":1,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{}},"respawn":{"tick":20,"life":2,"dead":false,"hp":10,"tile":[3222,3216,0],"bag":{"2353":1},"worn":{}},"engine":{"tick":21,"attempt":1,"item":"bank-withdraw","skull":false,"tile":[3011,3355,0],"modal":5292,"slot":0,"objectId":4},"rejectedPacket":{"tick":21,"attempt":1,"accepted":false}},{"dispatched":{"tick":250,"life":2,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{"4":1},"action":"bankWithdraw"},"dead":{"tick":252,"life":2,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{}},"respawn":{"tick":258,"life":3,"dead":false,"hp":10,"tile":[3221,3216,0],"bag":{"2353":1},"worn":{}},"engine":{"tick":259,"attempt":2,"item":"bank-withdraw","skull":false,"tile":[3011,3355,0],"modal":5292,"slot":0,"objectId":4},"rejectedPacket":{"tick":259,"attempt":2,"accepted":false}}]}`.

### ore-load-2-free · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `218381489476552` · 22.39 s

Start bank for steel, target 1. Bag 25 × item 1265, 600 × item 995. Bank 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 24; checks handoff-1, slot-and-stock. Reloaded bag 1 × item 440, 2 × item 453, bank 600 × item 995, 25 × item 1265. Fault proof `{"I01":{"freeSlots":2,"start":{"1265":25,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[24]},"S01":{"freeSlots":2,"start":{"1265":25,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[24]}}`.

### item-453-bank · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `213719046003389` · 19.29 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `contention`. load at tick 21; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"I02":{"id":453,"carried":0,"equipped":0,"banked":2,"source":"bank"}}`.

### item-3-carried · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `41475762429918` · 116.59 s

Start bank for cannonballs, target 4. Bag 1 × item 3. Bank 1 × item 2353. Fixture group/mode `dialogue`. load at tick 263; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 1 × item 2353, 1 × item 4, bank 1 × item 3. Fault proof `{"I02":{"id":3,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### navigation-blocked-walk · Diagnostic pass

[N02](../test-reports/N02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `189956162122336` · 25.82 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `navigation`. load at tick 31; checks handoff-1, travel-proof. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"N02":{"engineStimulus":{"tick":17,"tile":[3012,3362,0],"target":[3012,3355],"result":"interrupted"},"engineRelease":{"tick":24,"tile":[3012,3362,0],"target":[3012,3355],"result":"open"},"observations":[{"tick":10,"x":3012,"z":3362},{"tick":10,"x":3012,"z":3362},{"tick":11,"x":3012,"z":3362},{"tick":12,"x":3012,"z":3362},{"tick":13,"x":3012,"z":3362}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":3012,"z":3362,"level":0},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3356,"level":0},"tick":21}}}`.

### steel-complete-plus-0 · Diagnostic pass

[S01](../test-reports/S01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `228336907533853` · 17.21 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 2353, 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 14; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 1 × item 2353, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"freeSlots":28,"start":{},"initialBank":{"2353":1,"440":1,"453":2},"final":{},"endSlots":28,"xpBefore":7345,"xpAfter":7345,"ticks":[14]}}`.

### ore-load-3-free · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `20804045714292` · 22.34 s

Start bank for steel, target 1. Bag 24 × item 1265, 600 × item 995. Bank 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 24; checks handoff-1, slot-and-stock. Reloaded bag 1 × item 440, 2 × item 453, bank 600 × item 995, 24 × item 1265. Fault proof `{"I01":{"freeSlots":3,"start":{"1265":24,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[24]},"S01":{"freeSlots":3,"start":{"1265":24,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[24]}}`.

### cannonballs-complete-plus-1 · Diagnostic pass

[S01](../test-reports/S01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `63468740698352` · 17.43 s

Start bank for cannonballs, target 4. Bag empty. Bank 5 × item 2, 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 11; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 5 × item 2, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"freeSlots":28,"start":{},"initialBank":{"2":5,"440":1,"453":2},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":10847,"ticks":[11]}}`.

### action-stale-load · Diagnostic pass

[R02](../test-reports/R02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `10993612579745` · 40.94 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `action`. load at tick 71; checks handoff-1, action-recovery. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"load","occurrence":1},"observations":[{"event":"freeze","tick":13,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"phase":"before"},{"event":"stale","tick":13,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"age":10042,"frames":25},{"event":"fresh","tick":39,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"age":8,"frames":26},{"event":"forward","tick":39,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw","age":13},{"event":"freeze","tick":39,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"phase":"during"},{"event":"stale","tick":39,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"age":10333,"frames":27},{"event":"fresh","tick":66,"life":1,"tile":[3011,3355,0],"bag":{"440":1},"bank":{"453":2},"xp":7345,"age":9,"frames":28},{"event":"forward","tick":66,"life":1,"tile":[3011,3355,0],"bag":{"440":1},"bank":{"453":2},"xp":7345,"type":"bankWithdraw","age":10}]}}`.

### item-1265-pickaxe-spawn · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `96008915240107` · 320.38 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 766; checks handoff-1, source-pickaxe-spawn, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank 1 × item 1265. Fault proof `{"I02":{"id":1265,"carried":0,"equipped":0,"banked":0,"source":"pickaxe-spawn"}}`.

### pinned-worker · Diagnostic pass

[V01](../test-reports/V01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `53117337167921` · 25.26 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `runtime`. load at tick 37; checks handoff-1, pinned-load, unchanged-rerun. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"V01":[{"kind":"check","name":"worker-blocked","revision":"77355f07c792a30002f84caa76e3a577d7eb2229","asset":"sdk/collision-data.json","sha":"51bc9ad14679fadb4d510f402aa39e57768f042ad4b332c5f509e7b3f829287f","assetSha":"42aa3e46417bea40deef59bf11b925d9daa28f3d40808437a59ed70b60585972","diagnostic":"ResolveMessage: Cannot find module './collision-data.json' from '<snapshot>/sdk/pathfinding.ts'"},{"kind":"check","name":"worker-ready","revision":"77355f07c792a30002f84caa76e3a577d7eb2229","asset":"sdk/collision-data.json","sha":"51bc9ad14679fadb4d510f402aa39e57768f042ad4b332c5f509e7b3f829287f","assetSha":"42aa3e46417bea40deef59bf11b925d9daa28f3d40808437a59ed70b60585972","from":[3012,3355],"to":[2974,3368],"waypoints":13},{"kind":"check","name":"worker-exit","revision":"77355f07c792a30002f84caa76e3a577d7eb2229","asset":"sdk/collision-data.json","sha":"51bc9ad14679fadb4d510f402aa39e57768f042ad4b332c5f509e7b3f829287f","code":0}]}`.

### item-440-bank · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `8081470733501` · 20.25 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `contention`. load at tick 19; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"I02":{"id":440,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### cannonballs-complete-plus-0 · Diagnostic pass

[S01](../test-reports/S01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `67234531011342` · 14.48 s

Start bank for cannonballs, target 4. Bag empty. Bank 4 × item 2, 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 11; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 4 × item 2, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"freeSlots":28,"start":{},"initialBank":{"2":4,"440":1,"453":2},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":10847,"ticks":[11]}}`.

### item-453-carried · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `91208940386769` · 19.89 s

Start bank for steel, target 1. Bag 2 × item 453. Bank 1 × item 440. Fixture group/mode `contention`. load at tick 17; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank empty. Fault proof `{"I02":{"id":453,"carried":2,"equipped":0,"banked":0,"source":"carried"}}`.

### item-1265-equipped · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `109493339695882` · 100.06 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 218; checks handoff-1, source-equipped, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"I02":{"id":1265,"carried":0,"equipped":1,"banked":0,"source":"equipped"}}`.

### item-2353-bank · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `79140140466846` · 21.19 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `contention`. load at tick 20; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":2353,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### navigation-upstairs · Diagnostic pass

[N01](../test-reports/N01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `41087060857780` · 31.24 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `navigation`. load at tick 43; checks handoff-1, travel-proof. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"N01":{"origin":[3021,3344,1],"startTick":3,"stairs":[3019,3343],"descentTick":10,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":3021,"z":3344,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":33}}}`.

### transition-h02 · Diagnostic pass

[H02](../test-reports/H02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `64883351969384` · 30.01 s

Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. Fixture group/mode `transition`. load at tick 43; checks handoff-1, production-pack. Reloaded bag 1 × item 440, 2 × item 453, bank 1 × item 946, 26 × item 1511. Fault proof `{"H02":{"prior":[{"kind":"check","name":"prior-held","scenario":"H02","tick":18,"pack":28,"options":["Make X","Make 10","Make 5","\\n\\n\\n\\n15 Arrow Shafts","Make X","Make 10","Make 5","\\n\\n\\n\\nShort Bow","Make X","Make 10","Make 5","\\n\\n\\n\\nLong Bow"],"state":{"tick":18,"revision":19,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-stopped","tick":22,"plan":"paused","task":"train-fletching","state":{"tick":22,"revision":23,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-delivered","releaseTick":34,"aborted":true,"connected":false,"success":true}],"priorDispatched":["useItemOnItem"],"exit":0,"replacementFirstAction":"closeModal","replacementTick":29}}`.

### steel-complete-plus-1 · Diagnostic pass

[S01](../test-reports/S01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `37224047011856` · 17.1 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 2353, 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 11; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 2 × item 2353, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"freeSlots":28,"start":{},"initialBank":{"2353":2,"440":1,"453":2},"final":{},"endSlots":28,"xpBefore":7345,"xpAfter":7345,"ticks":[11]}}`.

### item-995-citizens · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `252148001837536` · 290.78 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353. Fixture group/mode `contention`. load at tick 695; checks handoff-1, source-citizens, acquisition, required-items. Reloaded bag 1 × item 2353, 1 × item 4, bank 2 × item 995. Fault proof `{"I02":{"id":995,"carried":0,"equipped":0,"banked":0,"source":"citizens"}}`.

### ore-load-4-free · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `159295982863510` · 25.56 s

Start bank for steel, target 1. Bag 23 × item 1265, 600 × item 995. Bank 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 23; checks handoff-1, slot-and-stock. Reloaded bag 1 × item 440, 2 × item 453, bank 600 × item 995, 23 × item 1265. Fault proof `{"I01":{"freeSlots":4,"start":{"1265":23,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[23]},"S01":{"freeSlots":4,"start":{"1265":23,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[23]}}`.

### action-interrupt-load · Diagnostic pass

[R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `61293476892541` · 28.89 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `action`. load at tick 15; checks handoff-1, action-recovery. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"R01":{"schedule":{"mode":"interrupt","step":"load","occurrence":1},"observations":[{"event":"forward","tick":12,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw","age":7},{"event":"committed","tick":14,"life":1,"tile":[3011,3355,0],"bag":{"440":1},"bank":{"453":2},"xp":7345,"type":"bankWithdraw"}],"intermediate":{"bag":{"440":1},"worn":{},"bank":{"453":2},"tile":[3011,3355,0],"saveHash":"45c79f684661284674b136fc7d2ae6a732b6ac7de6addb701c2fc2cf9f5ee593"}},"R02":{"schedule":{"mode":"interrupt","step":"load","occurrence":1},"observations":[{"event":"forward","tick":12,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw","age":7},{"event":"committed","tick":14,"life":1,"tile":[3011,3355,0],"bag":{"440":1},"bank":{"453":2},"xp":7345,"type":"bankWithdraw"}],"intermediate":{"bag":{"440":1},"worn":{},"bank":{"453":2},"tile":[3011,3355,0],"saveHash":"45c79f684661284674b136fc7d2ae6a732b6ac7de6addb701c2fc2cf9f5ee593"}}}`.

### item-995-bank · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `242781418829486` · 115.55 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 995. Fixture group/mode `contention`. load at tick 258; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":995,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### item-4-carried · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `224667549300744` · 18.75 s

Start bank for cannonballs, target 4. Bag 1 × item 4. Bank 1 × item 2353. Fixture group/mode `contention`. load at tick 17; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":4,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### item-1265-carried · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `24468062842618` · 98.38 s

Start bank for steel, target 1. Bag 1 × item 1265. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 213; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank 1 × item 1265. Fault proof `{"I02":{"id":1265,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### item-4-bank · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `67011828275452` · 21.89 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `contention`. load at tick 20; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":4,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### item-3-replacement · Diagnostic pass

[I02](../test-reports/I02.md) · [D01](../test-reports/D01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `140615298898478` · 124.43 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353. Fixture group/mode `dialogue`. load at tick 280; checks handoff-1, source-replacement, acquisition, required-items, dialogue. Reloaded bag 1 × item 2353, 1 × item 4, bank 1 × item 3. Fault proof `{"I02":{"id":3,"carried":0,"equipped":0,"banked":0,"source":"replacement"},"D01":{"advanceTick":145,"staleTick":147,"reason":"stale_dialog"}}`.

### item-440-mine · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `6697526799048` · 98.07 s

Start bank for steel, target 1. Bag 1 × item 1265. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 212; checks handoff-1, source-mine, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank 1 × item 1265. Fault proof `{"I02":{"id":440,"carried":0,"equipped":0,"banked":0,"source":"mine"}}`.

### clean · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `182781202232092` · 19.95 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `clean`. load at tick 19; checks handoff-1. Reloaded bag 1 × item 440, 2 × item 453, bank empty.

### item-1265-bank · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `120363777607715` · 104.93 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 1265, 2 × item 453. Fixture group/mode `contention`. load at tick 230; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank 1 × item 1265. Fault proof `{"I02":{"id":1265,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### item-4-replacement · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `125050392728815` · 120.9 s

Start bank for cannonballs, target 4. Bag 1 × item 3. Bank 1 × item 2353. Fixture group/mode `dialogue`. load at tick 263; checks handoff-1, source-replacement, acquisition, required-items. Reloaded bag 1 × item 2353, 1 × item 4, bank 1 × item 3. Fault proof `{"I02":{"id":4,"carried":0,"equipped":0,"banked":0,"source":"replacement"}}`.

### item-1265-dwarf-drop · Diagnostic pass

[I02](../test-reports/I02.md) · [T01](../test-reports/T01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `199794704790079` · 549.89 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 453, 12 × item 995. Fixture group/mode `contention`. load at tick 1343; checks handoff-1, source-dwarf-drop, acquisition, required-items, contention. Reloaded bag 2 × item 453, 1 × item 440, bank 12 × item 995, 1 × item 1265. Fault proof `{"I02":{"id":1265,"carried":0,"equipped":0,"banked":0,"source":"dwarf-drop"},"T01":{"original":{"tick":319,"id":1265,"tile":[3229,3223,2]},"rival":{"x":3229,"z":3223,"itemId":1265},"rivalTick":322,"refreshed":{"tick":332,"count":0},"shop":{"event":"depleted","tick":6,"slot":0,"id":1265,"count":0},"rolls":[{"event":"roll","tick":1016,"npc":118,"tile":[2993,3446,0],"original":50,"roll":120},{"event":"roll","tick":1053,"npc":118,"tile":[2995,3451,0],"original":95,"roll":0}],"restock":{"event":"restock-enabled","tick":1053,"slot":0,"rate":100}}}`.

### transition-h01 · Diagnostic pass

[H01](../test-reports/H01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `125304865168986` · 24.38 s

Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. Fixture group/mode `transition`. load at tick 37; checks handoff-1, production-pack. Reloaded bag 1 × item 440, 2 × item 453, bank 1 × item 946, 26 × item 1511. Fault proof `{"H01":{"prior":[{"kind":"check","name":"prior-held","scenario":"H01","tick":15,"pack":28,"options":["Make X","Make 10","Make 5","\\n\\n\\n\\n15 Arrow Shafts","Make X","Make 10","Make 5","\\n\\n\\n\\nShort Bow","Make X","Make 10","Make 5","\\n\\n\\n\\nLong Bow"],"state":{"tick":15,"revision":16,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-stopped","tick":19,"plan":"paused","task":"train-fletching","state":{"tick":19,"revision":20,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}}],"priorDispatched":["useItemOnItem"],"exit":0,"replacementFirstAction":"closeModal","replacementTick":23}}`.

### transition-fresh · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `160245940540233` · 19.41 s

Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. Fixture group/mode `transition`. load at tick 23; checks handoff-1, production-pack. Reloaded bag 1 × item 440, 2 × item 453, bank 1 × item 946, 26 × item 1511.

### item-453-mine · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `58581798179641` · 235.51 s

Start bank for steel, target 1. Bag 1 × item 1265. Bank 1 × item 440. Fixture group/mode `contention`. load at tick 561; checks handoff-1, source-mine, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank 1 × item 1265. Fault proof `{"I02":{"id":453,"carried":0,"equipped":0,"banked":0,"source":"mine"}}`.

### item-2353-carried · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `273166161395896` · 17.92 s

Start bank for cannonballs, target 4. Bag 1 × item 2353. Bank 1 × item 4. Fixture group/mode `contention`. load at tick 15; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 1 × item 2353, 1 × item 4, bank empty. Fault proof `{"I02":{"id":2353,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### action-retry-load · Diagnostic pass

[A01](../test-reports/A01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `202449979323557` · 28.64 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `action`. load at tick 45; checks handoff-1, action-recovery. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"load","occurrence":1},"observations":[{"event":"no-effect","tick":12,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw"},{"event":"rejection","tick":25,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw"},{"event":"forward","tick":38,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw","age":2},{"event":"forward","tick":40,"life":1,"tile":[3011,3355,0],"bag":{"440":1},"bank":{"453":2},"xp":7345,"type":"bankWithdraw","age":3}]}}`.

### ore-load-0-free · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `277962036317646` · 18.19 s

Start bank for steel, target 1. Bag 27 × item 1265, 600 × item 995. Bank 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 23; checks handoff-1, slot-and-stock. Reloaded bag 1 × item 440, 2 × item 453, bank 600 × item 995, 27 × item 1265. Fault proof `{"I01":{"freeSlots":0,"start":{"1265":27,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[23]},"S01":{"freeSlots":0,"start":{"1265":27,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[23]}}`.

### item-3-bank · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `40429725719886` · 122.08 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 3. Fixture group/mode `dialogue`. load at tick 271; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 2353, 1 × item 4, bank 1 × item 3. Fault proof `{"I02":{"id":3,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### full-steel-kit · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `142349486829588` · 15.83 s

Start bank for cannonballs, target 108. Bag 1 × item 4, 27 × item 2353. Bank empty. Fixture group/mode `stock`. load at tick 14; checks handoff-1, slot-and-stock. Reloaded bag 1 × item 4, 27 × item 2353, bank empty. Fault proof `{"I01":{"freeSlots":0,"start":{"4":1,"2353":27},"initialBank":{},"final":{"4":1,"2353":27},"endSlots":0,"xpBefore":10847,"xpAfter":10847,"ticks":[14]},"S01":{"freeSlots":0,"start":{"4":1,"2353":27},"initialBank":{},"final":{"4":1,"2353":27},"endSlots":0,"xpBefore":10847,"xpAfter":10847,"ticks":[14]}}`.

### item-440-carried · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 48311483182139](../evidence/load-48311483182139.json) · Seed `122221761090312` · 17.74 s

Start bank for steel, target 1. Bag 1 × item 440. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 17; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"I02":{"id":440,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

## [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · interrupted-no-summary

[Run 277137414715718-scope-superseded](../evidence/load-277137414715718-scope-superseded.json) recorded 12 passes, 0 expected blocks, 0 failures and 31 incomplete cases. Fresh gate credit 0.

Scope digest `7ce7fef2c4aa6614ed33376a5b3fe34f2d66eabafaf205f346bd4232a40ee46c`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/tasks/falador-steel-cannonballs.ts)

### item-4-shop · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 277137414715718-scope-superseded](../evidence/load-277137414715718-scope-superseded.json) · Seed `19345087592720` · 119.85 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 995. Fixture group/mode `contention`. load at tick 260; checks handoff-1, source-shop, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":4,"carried":0,"equipped":0,"banked":0,"source":"shop"}}`.

### item-440-mine · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 277137414715718-scope-superseded](../evidence/load-277137414715718-scope-superseded.json) · Seed `74439511122467` · 100.37 s

Start bank for steel, target 1. Bag 1 × item 1265. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 213; checks handoff-1, source-mine, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank 1 × item 1265. Fault proof `{"I02":{"id":440,"carried":0,"equipped":0,"banked":0,"source":"mine"}}`.

### navigation-upstairs · Diagnostic pass

[N01](../test-reports/N01.md) · [Run 277137414715718-scope-superseded](../evidence/load-277137414715718-scope-superseded.json) · Seed `110632467612076` · 29.33 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `navigation`. load at tick 43; checks handoff-1, travel-proof. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"N01":{"origin":[3021,3344,1],"startTick":3,"stairs":[3019,3343],"descentTick":9,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":3021,"z":3344,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":33}}}`.

### item-440-bank · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 277137414715718-scope-superseded](../evidence/load-277137414715718-scope-superseded.json) · Seed `64887248387417` · 18.42 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `contention`. load at tick 18; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"I02":{"id":440,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### action-interrupt-load · Diagnostic pass

[R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [Run 277137414715718-scope-superseded](../evidence/load-277137414715718-scope-superseded.json) · Seed `13915667678377` · 27.24 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `action`. load at tick 16; checks handoff-1, action-recovery. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"R01":{"schedule":{"mode":"interrupt","step":"load","occurrence":1},"observations":[{"event":"forward","tick":11,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw","age":6},{"event":"committed","tick":13,"life":1,"tile":[3011,3355,0],"bag":{"440":1},"bank":{"453":2},"xp":7345,"type":"bankWithdraw"}],"intermediate":{"bag":{"440":1},"worn":{},"bank":{"453":2},"tile":[3011,3355,0],"saveHash":"b9a5ece651ad8018ab085c73a40d0e43caa3b556dc40eb031bd156f3f4041e76"}},"R02":{"schedule":{"mode":"interrupt","step":"load","occurrence":1},"observations":[{"event":"forward","tick":11,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw","age":6},{"event":"committed","tick":13,"life":1,"tile":[3011,3355,0],"bag":{"440":1},"bank":{"453":2},"xp":7345,"type":"bankWithdraw"}],"intermediate":{"bag":{"440":1},"worn":{},"bank":{"453":2},"tile":[3011,3355,0],"saveHash":"b9a5ece651ad8018ab085c73a40d0e43caa3b556dc40eb031bd156f3f4041e76"}}}`.

### item-1265-pickaxe-spawn · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 277137414715718-scope-superseded](../evidence/load-277137414715718-scope-superseded.json) · Seed `157798690013530` · 314.48 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 743; checks handoff-1, source-pickaxe-spawn, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank 1 × item 1265. Fault proof `{"I02":{"id":1265,"carried":0,"equipped":0,"banked":0,"source":"pickaxe-spawn"}}`.

### item-1265-dwarf-drop · Diagnostic pass

[I02](../test-reports/I02.md) · [T01](../test-reports/T01.md) · [Run 277137414715718-scope-superseded](../evidence/load-277137414715718-scope-superseded.json) · Seed `117258256031230` · 560.46 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 453, 12 × item 995. Fixture group/mode `contention`. load at tick 1362; checks handoff-1, source-dwarf-drop, acquisition, required-items, contention. Reloaded bag 2 × item 453, 1 × item 440, bank 12 × item 995, 1 × item 1265. Fault proof `{"I02":{"id":1265,"carried":0,"equipped":0,"banked":0,"source":"dwarf-drop"},"T01":{"original":{"tick":319,"id":1265,"tile":[3229,3223,2]},"rival":{"x":3229,"z":3223,"itemId":1265},"rivalTick":322,"refreshed":{"tick":331,"count":0},"shop":{"event":"depleted","tick":6,"slot":0,"id":1265,"count":0},"rolls":[{"event":"roll","tick":1024,"npc":118,"tile":[2994,3459,0],"original":95,"roll":120},{"event":"roll","tick":1062,"npc":118,"tile":[3005,3449,0],"original":31,"roll":0}],"restock":{"event":"restock-enabled","tick":1062,"slot":0,"rate":100}}}`.

### item-2353-carried · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 277137414715718-scope-superseded](../evidence/load-277137414715718-scope-superseded.json) · Seed `170853620912341` · 20.53 s

Start bank for cannonballs, target 4. Bag 1 × item 2353. Bank 1 × item 4. Fixture group/mode `contention`. load at tick 17; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 1 × item 2353, 1 × item 4, bank empty. Fault proof `{"I02":{"id":2353,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### item-440-carried · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 277137414715718-scope-superseded](../evidence/load-277137414715718-scope-superseded.json) · Seed `270818235179520` · 22.36 s

Start bank for steel, target 1. Bag 1 × item 440. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 18; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"I02":{"id":440,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### item-4-carried · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 277137414715718-scope-superseded](../evidence/load-277137414715718-scope-superseded.json) · Seed `31016700459158` · 19.63 s

Start bank for cannonballs, target 4. Bag 1 × item 4. Bank 1 × item 2353. Fixture group/mode `contention`. load at tick 16; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":4,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### steel-complete-plus-0 · Diagnostic pass

[S01](../test-reports/S01.md) · [Run 277137414715718-scope-superseded](../evidence/load-277137414715718-scope-superseded.json) · Seed `280475435840176` · 15.5 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 2353, 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 12; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 1 × item 2353, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"freeSlots":28,"start":{},"initialBank":{"2353":1,"440":1,"453":2},"final":{},"endSlots":28,"xpBefore":7345,"xpAfter":7345,"ticks":[12]}}`.

### item-3-carried · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 277137414715718-scope-superseded](../evidence/load-277137414715718-scope-superseded.json) · Seed `127915779851154` · 120.83 s

Start bank for cannonballs, target 4. Bag 1 × item 3. Bank 1 × item 2353. Fixture group/mode `dialogue`. load at tick 268; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 1 × item 2353, 1 × item 4, bank 1 × item 3. Fault proof `{"I02":{"id":3,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

## [e110c85b](https://github.com/notdiogenes/rs-sdk/commit/e110c85bf00c90b373a1ec2483c08896044a2500) · interrupted-no-summary

[Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) recorded 13 passes, 0 expected blocks, 0 failures and 30 incomplete cases. Fresh gate credit 0.

Scope digest `638d40f0c3eb92b46e5111122565ea2c9af55b65ea0cf471d733da0f4369b7b3`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/tasks/falador-steel-cannonballs.ts)

### item-453-mine · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) · Seed `139307363049593` · 269.51 s

Start bank for steel, target 1. Bag 1 × item 1265. Bank 1 × item 440. Fixture group/mode `contention`. load at tick 635; checks handoff-1, source-mine, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank 1 × item 1265. Fault proof `{"I02":{"id":453,"carried":0,"equipped":0,"banked":0,"source":"mine"}}`.

### item-4-shop · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) · Seed `164159032849781` · 123.67 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 995. Fixture group/mode `contention`. load at tick 268; checks handoff-1, source-shop, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":4,"carried":0,"equipped":0,"banked":0,"source":"shop"}}`.

### pinned-worker · Diagnostic pass

[V01](../test-reports/V01.md) · [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) · Seed `29422987083053` · 31.7 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `runtime`. load at tick 47; checks handoff-1, pinned-load, unchanged-rerun. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"V01":[{"kind":"check","name":"worker-blocked","revision":"e110c85bf00c90b373a1ec2483c08896044a2500","asset":"sdk/collision-data.json","sha":"51bc9ad14679fadb4d510f402aa39e57768f042ad4b332c5f509e7b3f829287f","assetSha":"42aa3e46417bea40deef59bf11b925d9daa28f3d40808437a59ed70b60585972","diagnostic":"ResolveMessage: Cannot find module './collision-data.json' from '<snapshot>/sdk/pathfinding.ts'"},{"kind":"check","name":"worker-ready","revision":"e110c85bf00c90b373a1ec2483c08896044a2500","asset":"sdk/collision-data.json","sha":"51bc9ad14679fadb4d510f402aa39e57768f042ad4b332c5f509e7b3f829287f","assetSha":"42aa3e46417bea40deef59bf11b925d9daa28f3d40808437a59ed70b60585972","from":[3012,3355],"to":[2974,3368],"waypoints":13},{"kind":"check","name":"worker-exit","revision":"e110c85bf00c90b373a1ec2483c08896044a2500","asset":"sdk/collision-data.json","sha":"51bc9ad14679fadb4d510f402aa39e57768f042ad4b332c5f509e7b3f829287f","code":0}]}`.

### item-1265-carried · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) · Seed `38928512386456` · 96.96 s

Start bank for steel, target 1. Bag 1 × item 1265. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 209; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank 1 × item 1265. Fault proof `{"I02":{"id":1265,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### item-4-bank · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) · Seed `9410987096876` · 18.96 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `contention`. load at tick 19; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":4,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### transition-fresh · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) · Seed `2928203086855` · 23.52 s

Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. Fixture group/mode `transition`. load at tick 24; checks handoff-1, production-pack. Reloaded bag 1 × item 440, 2 × item 453, bank 1 × item 946, 26 × item 1511.

### ore-load-0-free · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) · Seed `64559366343340` · 21.71 s

Start bank for steel, target 1. Bag 27 × item 1265, 600 × item 995. Bank 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 25; checks handoff-1, slot-and-stock. Reloaded bag 1 × item 440, 2 × item 453, bank 600 × item 995, 27 × item 1265. Fault proof `{"I01":{"freeSlots":0,"start":{"1265":27,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[25]},"S01":{"freeSlots":0,"start":{"1265":27,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[25]}}`.

### item-2353-carried · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) · Seed `106562059679672` · 18.18 s

Start bank for cannonballs, target 4. Bag 1 × item 2353. Bank 1 × item 4. Fixture group/mode `contention`. load at tick 18; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 1 × item 2353, 1 × item 4, bank empty. Fault proof `{"I02":{"id":2353,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### item-440-bank · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) · Seed `93021657897284` · 19.39 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `contention`. load at tick 21; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"I02":{"id":440,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### item-1265-pickaxe-spawn · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) · Seed `161685910664425` · 315.02 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 755; checks handoff-1, source-pickaxe-spawn, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank 1 × item 1265. Fault proof `{"I02":{"id":1265,"carried":0,"equipped":0,"banked":0,"source":"pickaxe-spawn"}}`.

### ore-load-3-free · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) · Seed `10984609499042` · 23.86 s

Start bank for steel, target 1. Bag 24 × item 1265, 600 × item 995. Bank 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 26; checks handoff-1, slot-and-stock. Reloaded bag 1 × item 440, 2 × item 453, bank 600 × item 995, 24 × item 1265. Fault proof `{"I01":{"freeSlots":3,"start":{"1265":24,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[26]},"S01":{"freeSlots":3,"start":{"1265":24,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[26]}}`.

### action-retry-load · Diagnostic pass

[A01](../test-reports/A01.md) · [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) · Seed `143186752618213` · 29.58 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `action`. load at tick 47; checks handoff-1, action-recovery. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"load","occurrence":1},"observations":[{"event":"no-effect","tick":14,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw"},{"event":"rejection","tick":27,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw"},{"event":"forward","tick":40,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw","age":2},{"event":"forward","tick":42,"life":1,"tile":[3011,3355,0],"bag":{"440":1},"bank":{"453":2},"xp":7345,"type":"bankWithdraw","age":2}]}}`.

### steel-complete-plus-1 · Diagnostic pass

[S01](../test-reports/S01.md) · [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) · Seed `224965377034173` · 18.12 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 2353, 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 12; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 2 × item 2353, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"freeSlots":28,"start":{},"initialBank":{"2353":2,"440":1,"453":2},"final":{},"endSlots":28,"xpBefore":7345,"xpAfter":7345,"ticks":[12]}}`.

## [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · pass

[Run 89651308732138](../evidence/load-89651308732138.json) recorded 43 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 43.

Scope digest `d37143b23b852250b1f85421587fcd71d7cd0e3b444d6ae8410209e1ce49d835`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/tasks/falador-steel-cannonballs.ts)

### item-453-bank · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `209620620746579` · 25.11 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `contention`. load at tick 22; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"I02":{"id":453,"carried":0,"equipped":0,"banked":2,"source":"bank"}}`.

### action-stale-load · Fresh pass

[R02](../test-reports/R02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `238418949737507` · 45.01 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `action`. load at tick 73; checks handoff-1, action-recovery. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"load","occurrence":1},"observations":[{"event":"freeze","tick":15,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"phase":"before"},{"event":"stale","tick":15,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"age":10409,"frames":26},{"event":"fresh","tick":42,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"age":60,"frames":27},{"event":"forward","tick":42,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw","age":71},{"event":"freeze","tick":42,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"phase":"during"},{"event":"stale","tick":42,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"age":10023,"frames":26},{"event":"fresh","tick":68,"life":1,"tile":[3011,3355,0],"bag":{"440":1},"bank":{"453":2},"xp":7345,"age":8,"frames":27},{"event":"forward","tick":68,"life":1,"tile":[3011,3355,0],"bag":{"440":1},"bank":{"453":2},"xp":7345,"type":"bankWithdraw","age":9}]}}`.

### item-453-carried · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `175163890638478` · 23.58 s

Start bank for steel, target 1. Bag 2 × item 453. Bank 1 × item 440. Fixture group/mode `contention`. load at tick 20; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank empty. Fault proof `{"I02":{"id":453,"carried":2,"equipped":0,"banked":0,"source":"carried"}}`.

### navigation-upstairs · Fresh pass

[N01](../test-reports/N01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `18161046673261` · 28.71 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `navigation`. load at tick 41; checks handoff-1, travel-proof. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"N01":{"origin":[3021,3344,1],"startTick":3,"stairs":[3019,3343],"descentTick":8,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":3021,"z":3344,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":31}}}`.

### item-3-bank · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `173850564152321` · 119.55 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 3. Fixture group/mode `dialogue`. load at tick 267; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 2353, 1 × item 4, bank 1 × item 3. Fault proof `{"I02":{"id":3,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### transition-h02 · Fresh pass

[H02](../test-reports/H02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `56176796172272` · 30.97 s

Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. Fixture group/mode `transition`. load at tick 40; checks handoff-1, production-pack. Reloaded bag 1 × item 440, 2 × item 453, bank 1 × item 946, 26 × item 1511. Fault proof `{"H02":{"prior":[{"kind":"check","name":"prior-held","scenario":"H02","tick":17,"pack":28,"options":["Make X","Make 10","Make 5","\\n\\n\\n\\n15 Arrow Shafts","Make X","Make 10","Make 5","\\n\\n\\n\\nShort Bow","Make X","Make 10","Make 5","\\n\\n\\n\\nLong Bow"],"state":{"tick":17,"revision":18,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-stopped","tick":21,"plan":"paused","task":"train-fletching","state":{"tick":21,"revision":22,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-delivered","releaseTick":31,"aborted":true,"connected":false,"success":true}],"priorDispatched":["useItemOnItem"],"exit":0,"replacementFirstAction":"closeModal","replacementTick":26}}`.

### item-440-bank · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `85873310942200` · 20.75 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `contention`. load at tick 19; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"I02":{"id":440,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### item-1265-carried · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `206649399842308` · 100.51 s

Start bank for steel, target 1. Bag 1 × item 1265. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 212; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank 1 × item 1265. Fault proof `{"I02":{"id":1265,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### full-steel-kit · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `10814292354177` · 18.41 s

Start bank for cannonballs, target 108. Bag 1 × item 4, 27 × item 2353. Bank empty. Fixture group/mode `stock`. load at tick 15; checks handoff-1, slot-and-stock. Reloaded bag 1 × item 4, 27 × item 2353, bank empty. Fault proof `{"I01":{"freeSlots":0,"start":{"4":1,"2353":27},"initialBank":{},"final":{"4":1,"2353":27},"endSlots":0,"xpBefore":10847,"xpAfter":10847,"ticks":[15]},"S01":{"freeSlots":0,"start":{"4":1,"2353":27},"initialBank":{},"final":{"4":1,"2353":27},"endSlots":0,"xpBefore":10847,"xpAfter":10847,"ticks":[15]}}`.

### cannonballs-complete-plus-0 · Fresh pass

[S01](../test-reports/S01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `115985026368173` · 17.86 s

Start bank for cannonballs, target 4. Bag empty. Bank 4 × item 2, 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 12; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 4 × item 2, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"freeSlots":28,"start":{},"initialBank":{"2":4,"440":1,"453":2},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":10847,"ticks":[12]}}`.

### ore-load-3-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `259736247350874` · 21.79 s

Start bank for steel, target 1. Bag 24 × item 1265, 600 × item 995. Bank 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 25; checks handoff-1, slot-and-stock. Reloaded bag 1 × item 440, 2 × item 453, bank 600 × item 995, 24 × item 1265. Fault proof `{"I01":{"freeSlots":3,"start":{"1265":24,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[25]},"S01":{"freeSlots":3,"start":{"1265":24,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[25]}}`.

### item-995-bank · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `278314946454058` · 114.2 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 995. Fixture group/mode `contention`. load at tick 254; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":995,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### item-4-replacement · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `267994301815793` · 121.46 s

Start bank for cannonballs, target 4. Bag 1 × item 3. Bank 1 × item 2353. Fixture group/mode `dialogue`. load at tick 266; checks handoff-1, source-replacement, acquisition, required-items. Reloaded bag 1 × item 2353, 1 × item 4, bank 1 × item 3. Fault proof `{"I02":{"id":4,"carried":0,"equipped":0,"banked":0,"source":"replacement"}}`.

### ore-load-2-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `221442379430653` · 21.06 s

Start bank for steel, target 1. Bag 25 × item 1265, 600 × item 995. Bank 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 22; checks handoff-1, slot-and-stock. Reloaded bag 1 × item 440, 2 × item 453, bank 600 × item 995, 25 × item 1265. Fault proof `{"I01":{"freeSlots":2,"start":{"1265":25,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[22]},"S01":{"freeSlots":2,"start":{"1265":25,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[22]}}`.

### item-1265-pickaxe-spawn · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `66049626170607` · 312.44 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 749; checks handoff-1, source-pickaxe-spawn, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank 1 × item 1265. Fault proof `{"I02":{"id":1265,"carried":0,"equipped":0,"banked":0,"source":"pickaxe-spawn"}}`.

### item-2353-carried · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `98184434508999` · 22.83 s

Start bank for cannonballs, target 4. Bag 1 × item 2353. Bank 1 × item 4. Fixture group/mode `contention`. load at tick 16; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 1 × item 2353, 1 × item 4, bank empty. Fault proof `{"I02":{"id":2353,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### item-995-citizens · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `249632558017055` · 290.38 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353. Fixture group/mode `contention`. load at tick 694; checks handoff-1, source-citizens, acquisition, required-items. Reloaded bag 1 × item 2353, 1 × item 4, bank 2 × item 995. Fault proof `{"I02":{"id":995,"carried":0,"equipped":0,"banked":0,"source":"citizens"}}`.

### transition-h01 · Fresh pass

[H01](../test-reports/H01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `659300974257` · 30.57 s

Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. Fixture group/mode `transition`. load at tick 44; checks handoff-1, production-pack. Reloaded bag 1 × item 440, 2 × item 453, bank 1 × item 946, 26 × item 1511. Fault proof `{"H01":{"prior":[{"kind":"check","name":"prior-held","scenario":"H01","tick":19,"pack":28,"options":["Make X","Make 10","Make 5","\\n\\n\\n\\n15 Arrow Shafts","Make X","Make 10","Make 5","\\n\\n\\n\\nShort Bow","Make X","Make 10","Make 5","\\n\\n\\n\\nLong Bow"],"state":{"tick":19,"revision":20,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-stopped","tick":23,"plan":"paused","task":"train-fletching","state":{"tick":23,"revision":24,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}}],"priorDispatched":["useItemOnItem"],"exit":0,"replacementFirstAction":"closeModal","replacementTick":30}}`.

### pinned-worker · Fresh pass

[V01](../test-reports/V01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `167997657222979` · 26.05 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `runtime`. load at tick 37; checks handoff-1, pinned-load, unchanged-rerun. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"V01":[{"kind":"check","name":"worker-blocked","revision":"95f624d21fe8eda0d1c6154b5972ddbed0a0e29c","asset":"sdk/collision-data.json","sha":"51bc9ad14679fadb4d510f402aa39e57768f042ad4b332c5f509e7b3f829287f","assetSha":"42aa3e46417bea40deef59bf11b925d9daa28f3d40808437a59ed70b60585972","diagnostic":"ResolveMessage: Cannot find module './collision-data.json' from '<snapshot>/sdk/pathfinding.ts'"},{"kind":"check","name":"worker-ready","revision":"95f624d21fe8eda0d1c6154b5972ddbed0a0e29c","asset":"sdk/collision-data.json","sha":"51bc9ad14679fadb4d510f402aa39e57768f042ad4b332c5f509e7b3f829287f","assetSha":"42aa3e46417bea40deef59bf11b925d9daa28f3d40808437a59ed70b60585972","from":[3012,3355],"to":[2974,3368],"waypoints":13},{"kind":"check","name":"worker-exit","revision":"95f624d21fe8eda0d1c6154b5972ddbed0a0e29c","asset":"sdk/collision-data.json","sha":"51bc9ad14679fadb4d510f402aa39e57768f042ad4b332c5f509e7b3f829287f","code":0}]}`.

### item-1265-bob · Fresh pass

[I02](../test-reports/I02.md) · [T01](../test-reports/T01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `164768906322336` · 464.54 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 453, 12 × item 995. Fixture group/mode `contention`. load at tick 1129; checks handoff-1, source-bob, acquisition, required-items, contention. Reloaded bag 2 × item 453, 1 × item 440, bank 11 × item 995, 1 × item 1265. Fault proof `{"I02":{"id":1265,"carried":0,"equipped":0,"banked":0,"source":"bob"},"T01":{"original":{"tick":323,"id":1265,"tile":[3229,3223,2]},"rival":{"x":3229,"z":3223,"itemId":1265},"rivalTick":325,"refreshed":{"tick":336,"count":0}}}`.

### item-440-mine · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `236447103037735` · 98.79 s

Start bank for steel, target 1. Bag 1 × item 1265. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 215; checks handoff-1, source-mine, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank 1 × item 1265. Fault proof `{"I02":{"id":440,"carried":0,"equipped":0,"banked":0,"source":"mine"}}`.

### transition-fresh · Fresh pass

[clean](../test-reports/clean.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `144025476014289` · 21.34 s

Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. Fixture group/mode `transition`. load at tick 22; checks handoff-1, production-pack. Reloaded bag 1 × item 440, 2 × item 453, bank 1 × item 946, 26 × item 1511.

### cannonballs-complete-plus-1 · Fresh pass

[S01](../test-reports/S01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `166676534328310` · 16.47 s

Start bank for cannonballs, target 4. Bag empty. Bank 5 × item 2, 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 13; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 5 × item 2, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"freeSlots":28,"start":{},"initialBank":{"2":5,"440":1,"453":2},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":10847,"ticks":[13]}}`.

### item-4-shop · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `92750098737326` · 113.87 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 995. Fixture group/mode `contention`. load at tick 254; checks handoff-1, source-shop, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":4,"carried":0,"equipped":0,"banked":0,"source":"shop"}}`.

### item-453-mine · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `22690582931701` · 123.76 s

Start bank for steel, target 1. Bag 1 × item 1265. Bank 1 × item 440. Fixture group/mode `contention`. load at tick 273; checks handoff-1, source-mine, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank 1 × item 1265. Fault proof `{"I02":{"id":453,"carried":0,"equipped":0,"banked":0,"source":"mine"}}`.

### item-440-carried · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `16932177752424` · 20.46 s

Start bank for steel, target 1. Bag 1 × item 440. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 17; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"I02":{"id":440,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### item-1265-bank · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `163446456104088` · 99.58 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 1265, 2 × item 453. Fixture group/mode `contention`. load at tick 213; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 2 × item 453, 1 × item 440, bank 1 × item 1265. Fault proof `{"I02":{"id":1265,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### steel-complete-plus-1 · Fresh pass

[S01](../test-reports/S01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `164747683889240` · 17.41 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 2353, 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 13; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 2 × item 2353, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"freeSlots":28,"start":{},"initialBank":{"2353":2,"440":1,"453":2},"final":{},"endSlots":28,"xpBefore":7345,"xpAfter":7345,"ticks":[13]}}`.

### item-3-replacement · Fresh pass

[I02](../test-reports/I02.md) · [D01](../test-reports/D01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `107425700721062` · 123.91 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353. Fixture group/mode `dialogue`. load at tick 281; checks handoff-1, source-replacement, acquisition, required-items, dialogue. Reloaded bag 1 × item 2353, 1 × item 4, bank 1 × item 3. Fault proof `{"I02":{"id":3,"carried":0,"equipped":0,"banked":0,"source":"replacement"},"D01":{"advanceTick":139,"staleTick":141,"reason":"stale_dialog"}}`.

### item-2353-bank · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `133181097291473` · 18.72 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `contention`. load at tick 19; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":2353,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### item-4-carried · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `281432362809799` · 18.08 s

Start bank for cannonballs, target 4. Bag 1 × item 4. Bank 1 × item 2353. Fixture group/mode `contention`. load at tick 16; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":4,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### navigation-blocked-walk · Fresh pass

[N02](../test-reports/N02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `195350480284696` · 24.81 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `navigation`. load at tick 30; checks handoff-1, travel-proof. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"N02":{"engineStimulus":{"tick":17,"tile":[3012,3362,0],"target":[3012,3355],"result":"interrupted"},"engineRelease":{"tick":24,"tile":[3012,3362,0],"target":[3012,3355],"result":"open"},"observations":[{"tick":9,"x":3012,"z":3362},{"tick":9,"x":3012,"z":3362},{"tick":10,"x":3012,"z":3362},{"tick":11,"x":3012,"z":3362},{"tick":12,"x":3012,"z":3362}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":3012,"z":3362,"level":0},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3356,"level":0},"tick":20}}}`.

### item-1265-dwarf-drop · Fresh pass

[I02](../test-reports/I02.md) · [T01](../test-reports/T01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `212528407900463` · 553.7 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 453, 12 × item 995. Fixture group/mode `contention`. load at tick 1346; checks handoff-1, source-dwarf-drop, acquisition, required-items, contention. Reloaded bag 2 × item 453, 1 × item 440, bank 12 × item 995, 1 × item 1265. Fault proof `{"I02":{"id":1265,"carried":0,"equipped":0,"banked":0,"source":"dwarf-drop"},"T01":{"original":{"tick":318,"id":1265,"tile":[3229,3223,2]},"rival":{"x":3229,"z":3223,"itemId":1265},"rivalTick":321,"refreshed":{"tick":331,"count":0},"shop":{"event":"depleted","tick":8,"slot":0,"id":1265,"count":0},"rolls":[{"event":"roll","tick":1019,"npc":118,"tile":[3004,3448,0],"original":40,"roll":120},{"event":"roll","tick":1057,"npc":118,"tile":[3002,3442,0],"original":74,"roll":0}],"restock":{"event":"restock-enabled","tick":1057,"slot":0,"rate":100}}}`.

### steel-complete-plus-0 · Fresh pass

[S01](../test-reports/S01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `270673167915901` · 15.05 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 2353, 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 12; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 1 × item 2353, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"freeSlots":28,"start":{},"initialBank":{"2353":1,"440":1,"453":2},"final":{},"endSlots":28,"xpBefore":7345,"xpAfter":7345,"ticks":[12]}}`.

### ore-load-4-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `191989642282871` · 20.79 s

Start bank for steel, target 1. Bag 23 × item 1265, 600 × item 995. Bank 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 22; checks handoff-1, slot-and-stock. Reloaded bag 1 × item 440, 2 × item 453, bank 600 × item 995, 23 × item 1265. Fault proof `{"I01":{"freeSlots":4,"start":{"1265":23,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[22]},"S01":{"freeSlots":4,"start":{"1265":23,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[22]}}`.

### item-3-carried · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `225762120350999` · 118.78 s

Start bank for cannonballs, target 4. Bag 1 × item 3. Bank 1 × item 2353. Fixture group/mode `dialogue`. load at tick 264; checks handoff-1, source-carried, acquisition, required-items. Reloaded bag 1 × item 2353, 1 × item 4, bank 1 × item 3. Fault proof `{"I02":{"id":3,"carried":1,"equipped":0,"banked":0,"source":"carried"}}`.

### death-twice · Fresh pass

[C01](../test-reports/C01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `30801802086937` · 206.23 s

Start bank for cannonballs, target 4. Bag 1 × item 2353. Bank 1 × item 4. Fixture group/mode `twice`. load at tick 486; checks handoff-1, native-death. Reloaded bag 1 × item 2353, 1 × item 4, bank empty. Fault proof `{"C01":[{"dispatched":{"tick":12,"life":1,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{"4":1},"action":"bankWithdraw"},"dead":{"tick":14,"life":1,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{}},"respawn":{"tick":20,"life":2,"dead":false,"hp":10,"tile":[3222,3216,0],"bag":{"2353":1},"worn":{}},"engine":{"tick":18,"attempt":1,"item":"bank-withdraw","skull":false,"tile":[3011,3355,0],"modal":5292,"slot":0,"objectId":4},"rejectedPacket":{"tick":18,"attempt":1,"accepted":false}},{"dispatched":{"tick":251,"life":2,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{"4":1},"action":"bankWithdraw"},"dead":{"tick":253,"life":2,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{}},"respawn":{"tick":259,"life":3,"dead":false,"hp":10,"tile":[3221,3217,0],"bag":{"2353":1},"worn":{}},"engine":{"tick":257,"attempt":2,"item":"bank-withdraw","skull":false,"tile":[3011,3355,0],"modal":5292,"slot":0,"objectId":4},"rejectedPacket":{"tick":257,"attempt":2,"accepted":false}}]}`.

### item-4-bank · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `111944992042937` · 19.09 s

Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `contention`. load at tick 19; checks handoff-1, source-bank, acquisition, required-items. Reloaded bag 1 × item 4, 1 × item 2353, bank empty. Fault proof `{"I02":{"id":4,"carried":0,"equipped":0,"banked":1,"source":"bank"}}`.

### action-retry-load · Fresh pass

[A01](../test-reports/A01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `271786792238799` · 28.45 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `action`. load at tick 45; checks handoff-1, action-recovery. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"load","occurrence":1},"observations":[{"event":"no-effect","tick":12,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw"},{"event":"rejection","tick":25,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw"},{"event":"forward","tick":38,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw","age":2},{"event":"forward","tick":40,"life":1,"tile":[3011,3355,0],"bag":{"440":1},"bank":{"453":2},"xp":7345,"type":"bankWithdraw","age":3}]}}`.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `99935860527098` · 18.74 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `clean`. load at tick 21; checks handoff-1. Reloaded bag 1 × item 440, 2 × item 453, bank empty.

### ore-load-0-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `86852240374474` · 19.84 s

Start bank for steel, target 1. Bag 27 × item 1265, 600 × item 995. Bank 1 × item 440, 2 × item 453. Fixture group/mode `stock`. load at tick 25; checks handoff-1, slot-and-stock. Reloaded bag 1 × item 440, 2 × item 453, bank 600 × item 995, 27 × item 1265. Fault proof `{"I01":{"freeSlots":0,"start":{"1265":27,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[25]},"S01":{"freeSlots":0,"start":{"1265":27,"995":600},"initialBank":{"440":1,"453":2},"final":{"440":1,"453":2},"endSlots":25,"xpBefore":7345,"xpAfter":7345,"ticks":[25]}}`.

### action-interrupt-load · Fresh pass

[R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `250153566134109` · 27.42 s

Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. Fixture group/mode `action`. load at tick 15; checks handoff-1, action-recovery. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"R01":{"schedule":{"mode":"interrupt","step":"load","occurrence":1},"observations":[{"event":"forward","tick":11,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw","age":5},{"event":"committed","tick":13,"life":1,"tile":[3011,3355,0],"bag":{"440":1},"bank":{"453":2},"xp":7345,"type":"bankWithdraw"}],"intermediate":{"bag":{"440":1},"worn":{},"bank":{"453":2},"tile":[3011,3355,0],"saveHash":"e38eb172688cf87b10109422abba30d7ba62674e8146628285be602e7216a48c"}},"R02":{"schedule":{"mode":"interrupt","step":"load","occurrence":1},"observations":[{"event":"forward","tick":11,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"440":1,"453":2},"xp":7345,"type":"bankWithdraw","age":5},{"event":"committed","tick":13,"life":1,"tile":[3011,3355,0],"bag":{"440":1},"bank":{"453":2},"xp":7345,"type":"bankWithdraw"}],"intermediate":{"bag":{"440":1},"worn":{},"bank":{"453":2},"tile":[3011,3355,0],"saveHash":"e38eb172688cf87b10109422abba30d7ba62674e8146628285be602e7216a48c"}}}`.

### item-1265-equipped · Fresh pass

[I02](../test-reports/I02.md) · [Run 89651308732138](../evidence/load-89651308732138.json) · Seed `125734238594866` · 96.65 s

Start bank for steel, target 1. Bag empty. Bank 2 × item 453. Fixture group/mode `contention`. load at tick 208; checks handoff-1, source-equipped, acquisition, required-items. Reloaded bag 1 × item 440, 2 × item 453, bank empty. Fault proof `{"I02":{"id":1265,"carried":0,"equipped":1,"banked":0,"source":"equipped"}}`.

## [#216](https://github.com/notdiogenes/rs-sdk/issues/216) · 2026-12-19 · Mould acquisition and restart

Verify one mould and one steel bar after reload at Falador East. Both targeted load fixtures passed on [b4d1006d](https://github.com/notdiogenes/rs-sdk/commit/b4d1006db33657ad0fa142b438b20b789b7d6d9a), [41b2456a](https://github.com/notdiogenes/rs-sdk/commit/41b2456a451a1684d2c2b766626e4df802541441) and [3d665c0c](https://github.com/notdiogenes/rs-sdk/commit/3d665c0c443050d7ee4237254626ac5000b5f013) with zero fresh passes. The [controller](../../../../tasks/falador-steel-cannonballs.ts) requested the missing mould before the furnace. The [replay records](../evidence/resolver-3d665c0c.json) retain the six replay results and separate restart evidence. All five stages and ten pairs need a recheck following the shared Mining and supply changes.

### Delivery with notes

With one set of notes and no mould during delivery, the [replacement case](../test-reports/I02.md) required a free replacement. The controller talked to NPC 209, brought back the mould and banked the notes. The saved backpack contained both requested items.

### Completed quest

With one coin after the quest, the [shop case](../test-reports/I02.md) required a purchase. The controller spent that coin with NPC 209. The bank was empty after reload and both items were in the bag.

### Earlier quest journal

The [restart case](../test-reports/R02.md) checked whether the [quest controller](../../../../tasks/quests/dwarf-cannon.ts) would repeat the railing report after logout. It selected watchtower on the second request. Rechecking the bank required a return trip from the quest area to Falador East. Further quest progression remains open.
