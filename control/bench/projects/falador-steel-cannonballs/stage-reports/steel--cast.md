# Falador · steel--cast

Verify the declared observable checkpoint or handoff in the normal controller and the reloaded save.

## [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · pass

[Run 38726716483553](../evidence/steel--cast-38726716483553.json) recorded 6 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 6.

Scope digest `9263fee76586d6bf6acdea08cca70b19333f29280d44e2c90818f76581de6743`.

Parent digests `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`, `cast` `ae72b27565ca668a8eabe36b3b7091aa816f60c5fd25a633aef9da4a001b572f`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/tasks/falador-steel-cannonballs.ts)

### action-retry-cast · Fresh pass

[A01](../test-reports/A01.md) · [Run 38726716483553](../evidence/steel--cast-38726716483553.json) · Seed `153375978225625` · 38.68 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 440, 2 × item 453, 1 × item 4. Bank empty. Fixture group/mode `action`. steel at tick 15, cast at tick 58; checks handoff-1, handoff-2, action-recovery. Reloaded bag 4 × item 2, 1 × item 4, bank empty. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"cast","occurrence":1},"observations":[{"event":"no-effect","tick":15,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":11284,"type":"useItemOnLoc"},{"event":"rejection","tick":46,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":11284,"type":"useItemOnLoc"},{"event":"forward","tick":47,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":11284,"type":"useItemOnLoc","age":25}]}}`.

### repeat-0-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 38726716483553](../evidence/steel--cast-38726716483553.json) · Seed `121443178731305` · 20.79 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 440, 2 × item 453, 1 × item 4, 24 × item 1265. Bank empty. Fixture group/mode `stock`. steel at tick 14, cast at tick 25; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag 4 × item 2, 1 × item 4, 24 × item 1265, bank empty. Fault proof `{"I01":{"freeSlots":0,"start":{"440":1,"453":2,"4":1,"1265":24},"initialBank":{},"final":{"2":4,"4":1,"1265":24},"endSlots":2,"xpBefore":10847,"xpAfter":12222,"ticks":[14,25]},"S01":{"freeSlots":0,"start":{"440":1,"453":2,"4":1,"1265":24},"initialBank":{},"final":{"2":4,"4":1,"1265":24},"endSlots":2,"xpBefore":10847,"xpAfter":12222,"ticks":[14,25]}}`.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 38726716483553](../evidence/steel--cast-38726716483553.json) · Seed `205521617045821` · 23.58 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 440, 2 × item 453, 1 × item 4. Bank empty. Fixture group/mode `clean`. steel at tick 12, cast at tick 23; checks handoff-1, handoff-2. Reloaded bag 4 × item 2, 1 × item 4, bank empty.

### action-stale-cast · Fresh pass

[R02](../test-reports/R02.md) · [Run 38726716483553](../evidence/steel--cast-38726716483553.json) · Seed `109759738453605` · 40.5 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 440, 2 × item 453, 1 × item 4. Bank empty. Fixture group/mode `action`. steel at tick 43, cast at tick 69; checks handoff-1, handoff-2, action-recovery. Reloaded bag 4 × item 2, 1 × item 4, bank empty. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"cast","occurrence":1},"observations":[{"event":"freeze","tick":12,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"440":1,"453":2},"bank":null,"xp":10847,"phase":"before"},{"event":"stale","tick":12,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"440":1,"453":2},"bank":null,"xp":10847,"age":10001,"frames":26},{"event":"fresh","tick":38,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"440":1,"453":2},"bank":null,"xp":10847,"age":11,"frames":27},{"event":"forward","tick":43,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":11284,"type":"useItemOnLoc","age":26},{"event":"freeze","tick":43,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":11284,"phase":"during"},{"event":"stale","tick":43,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":11284,"age":10010,"frames":26},{"event":"fresh","tick":69,"life":1,"tile":[2974,3368,0],"bag":{"2":4,"4":1},"bank":null,"xp":12222,"age":17,"frames":27}]}}`.

### death-between-steps · Fresh pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 38726716483553](../evidence/steel--cast-38726716483553.json) · Seed `141548569422545` · 131.73 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 440, 2 × item 453, 1 × item 4. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `pair-loss`. steel at tick 15, cast at tick 296; checks native-death, handoff-1, handoff-2, source-bank, required-items. Reloaded bag 1 × item 4, 4 × item 2, bank empty. Fault proof `{"C01":{"engine":{"tick":23,"attempt":1,"item":2353,"skull":true,"tile":[2974,3368,0],"modal":-1,"furnace":2781,"slot":0},"sent":{"tick":15,"life":1,"dead":false,"hp":10,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"worn":{},"action":"useItemOnLoc"},"dead":{"tick":17,"life":1,"dead":true,"hp":0,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"worn":{}},"respawn":{"tick":23,"life":2,"dead":false,"hp":10,"tile":[3221,3220,0],"bag":{},"worn":{}},"lost":{"4":1,"2353":1},"retry":{"tick":277,"life":2,"dead":false,"hp":10,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"worn":{},"action":"useItemOnLoc"}},"I02":{"respawn":{"tick":23,"life":2,"dead":false,"hp":10,"tile":[3221,3220,0],"bag":{},"worn":{}},"source":{"kind":"milestone","name":"falador-source","tick":253,"lifeId":2,"id":2353,"itemId":2353,"source":"bank","held":0,"withdrawn":1,"count":1,"bankBefore":1,"bankAfter":0}}}`.

### repeat-1-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 38726716483553](../evidence/steel--cast-38726716483553.json) · Seed `110614050701719` · 22.28 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 440, 2 × item 453, 1 × item 4, 23 × item 1265. Bank empty. Fixture group/mode `stock`. steel at tick 14, cast at tick 25; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag 4 × item 2, 1 × item 4, 23 × item 1265, bank empty. Fault proof `{"I01":{"freeSlots":1,"start":{"440":1,"453":2,"4":1,"1265":23},"initialBank":{},"final":{"2":4,"4":1,"1265":23},"endSlots":3,"xpBefore":10847,"xpAfter":12222,"ticks":[14,25]},"S01":{"freeSlots":1,"start":{"440":1,"453":2,"4":1,"1265":23},"initialBank":{},"final":{"2":4,"4":1,"1265":23},"endSlots":3,"xpBefore":10847,"xpAfter":12222,"ticks":[14,25]}}`.
