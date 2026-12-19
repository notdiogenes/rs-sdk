# Falador · cast--cast

Verify the declared observable checkpoint or handoff in the normal controller and the reloaded save.

## [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · pass

[Run 38884057862515](../evidence/cast--cast-38884057862515.json) recorded 6 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 6.

Scope digest `07fdfe850016a93bf915eea1d3da7e8f7d8e88db264beb46615bd4745ac0414e`.

Parent digests `cast` `ae72b27565ca668a8eabe36b3b7091aa816f60c5fd25a633aef9da4a001b572f`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/tasks/falador-steel-cannonballs.ts)

### repeat-1-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 38884057862515](../evidence/cast--cast-38884057862515.json) · Seed `207259878880612` · 30.78 s

Start furnace for cannonballs, target untargeted. Bag 26 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `stock`. cast at tick 27, cast at tick 40; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag 8 × item 2, 24 × item 2353, 1 × item 4, bank empty. Fault proof `{"I01":{"freeSlots":1,"start":{"2353":26,"4":1},"initialBank":{},"final":{"2":8,"2353":24,"4":1},"endSlots":2,"xpBefore":10847,"xpAfter":12722,"ticks":[27,40]},"S01":{"freeSlots":1,"start":{"2353":26,"4":1},"initialBank":{},"final":{"2":8,"2353":24,"4":1},"endSlots":2,"xpBefore":10847,"xpAfter":12722,"ticks":[27,40]}}`.

### death-between-steps · Fresh pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 38884057862515](../evidence/cast--cast-38884057862515.json) · Seed `124181597734215` · 143.01 s

Start furnace for cannonballs, target untargeted. Bag 2 × item 2353, 1 × item 4. Bank 1 × item 4. Fixture group/mode `pair-loss`. cast at tick 24, cast at tick 308; checks native-death, handoff-1, handoff-2, source-bank, required-items. Reloaded bag 4 × item 2, 1 × item 4, bank 2 × item 2. Fault proof `{"C01":{"engine":{"tick":35,"attempt":1,"item":2353,"skull":false,"tile":[2974,3368,0],"modal":-1,"furnace":2781,"slot":1},"sent":{"tick":26,"life":1,"dead":false,"hp":10,"tile":[2974,3368,0],"bag":{"2":4,"4":1,"2353":1},"worn":{},"action":"useItemOnLoc"},"dead":{"tick":28,"life":1,"dead":true,"hp":0,"tile":[2974,3368,0],"bag":{"2":4,"4":1,"2353":1},"worn":{}},"respawn":{"tick":34,"life":2,"dead":false,"hp":10,"tile":[3221,3219,0],"bag":{"2":2,"2353":1},"worn":{}},"lost":{"2":2,"4":1},"retry":{"tick":289,"life":2,"dead":false,"hp":10,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"worn":{},"action":"useItemOnLoc"}},"I02":{"respawn":{"tick":34,"life":2,"dead":false,"hp":10,"tile":[3221,3219,0],"bag":{"2":2,"2353":1},"worn":{}},"source":{"kind":"milestone","name":"falador-source","tick":264,"lifeId":2,"id":4,"itemId":4,"source":"bank","held":0,"withdrawn":1,"count":1,"bankBefore":1,"bankAfter":0}}}`.

### repeat-0-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 38884057862515](../evidence/cast--cast-38884057862515.json) · Seed `169304146774553` · 29.0 s

Start furnace for cannonballs, target untargeted. Bag 27 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `stock`. cast at tick 22, cast at tick 35; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag 8 × item 2, 25 × item 2353, 1 × item 4, bank empty. Fault proof `{"I01":{"freeSlots":0,"start":{"2353":27,"4":1},"initialBank":{},"final":{"2":8,"2353":25,"4":1},"endSlots":1,"xpBefore":10847,"xpAfter":12722,"ticks":[22,35]},"S01":{"freeSlots":0,"start":{"2353":27,"4":1},"initialBank":{},"final":{"2":8,"2353":25,"4":1},"endSlots":1,"xpBefore":10847,"xpAfter":12722,"ticks":[22,35]}}`.

### action-stale-cast · Fresh pass

[R02](../test-reports/R02.md) · [Run 38884057862515](../evidence/cast--cast-38884057862515.json) · Seed `25052200051736` · 44.49 s

Start furnace for cannonballs, target untargeted. Bag 2 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `action`. cast at tick 22, cast at tick 77; checks handoff-1, handoff-2, action-recovery. Reloaded bag 8 × item 2, 1 × item 4, bank empty. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"cast","occurrence":2},"observations":[{"event":"freeze","tick":24,"life":1,"tile":[2974,3368,0],"bag":{"2":4,"4":1,"2353":1},"bank":null,"xp":11784,"phase":"before"},{"event":"stale","tick":24,"life":1,"tile":[2974,3368,0],"bag":{"2":4,"4":1,"2353":1},"bank":null,"xp":11784,"age":10084,"frames":25},{"event":"fresh","tick":50,"life":1,"tile":[2974,3368,0],"bag":{"2":4,"4":1,"2353":1},"bank":null,"xp":11784,"age":16,"frames":26},{"event":"forward","tick":50,"life":1,"tile":[2974,3368,0],"bag":{"2":4,"4":1,"2353":1},"bank":null,"xp":11784,"type":"useItemOnLoc","age":22},{"event":"freeze","tick":50,"life":1,"tile":[2974,3368,0],"bag":{"2":4,"4":1,"2353":1},"bank":null,"xp":11784,"phase":"during"},{"event":"stale","tick":50,"life":1,"tile":[2974,3368,0],"bag":{"2":4,"4":1,"2353":1},"bank":null,"xp":11784,"age":10385,"frames":27},{"event":"fresh","tick":77,"life":1,"tile":[2974,3368,0],"bag":{"2":8,"4":1},"bank":null,"xp":12722,"age":9,"frames":28}]}}`.

### action-retry-cast · Fresh pass

[A01](../test-reports/A01.md) · [Run 38884057862515](../evidence/cast--cast-38884057862515.json) · Seed `210843450076024` · 40.46 s

Start furnace for cannonballs, target untargeted. Bag 2 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `action`. cast at tick 20, cast at tick 66; checks handoff-1, handoff-2, action-recovery. Reloaded bag 8 × item 2, 1 × item 4, bank empty. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"cast","occurrence":2},"observations":[{"event":"no-effect","tick":22,"life":1,"tile":[2974,3368,0],"bag":{"2":4,"4":1,"2353":1},"bank":null,"xp":11784,"type":"useItemOnLoc"},{"event":"rejection","tick":54,"life":1,"tile":[2974,3368,0],"bag":{"2":4,"4":1,"2353":1},"bank":null,"xp":11784,"type":"useItemOnLoc"},{"event":"forward","tick":55,"life":1,"tile":[2974,3368,0],"bag":{"2":4,"4":1,"2353":1},"bank":null,"xp":11784,"type":"useItemOnLoc","age":23}]}}`.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 38884057862515](../evidence/cast--cast-38884057862515.json) · Seed `173010171397219` · 27.0 s

Start furnace for cannonballs, target untargeted. Bag 2 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `clean`. cast at tick 21, cast at tick 34; checks handoff-1, handoff-2. Reloaded bag 8 × item 2, 1 × item 4, bank empty.
