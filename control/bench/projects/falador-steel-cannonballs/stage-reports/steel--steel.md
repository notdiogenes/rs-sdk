# Falador · steel--steel

Verify the declared observable checkpoint or handoff in the normal controller and the reloaded save.

## [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · pass

[Run 112222125825929](../evidence/steel--steel-112222125825929.json) recorded 6 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 6.

Scope digest `deb602f87a381cf76a1287fa6ae27836ef6e0e56e6682790dae8d5c89c9b32cd`.

Parent digests `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/tasks/falador-steel-cannonballs.ts)

### action-retry-steel · Fresh pass

[A01](../test-reports/A01.md) · [Run 112222125825929](../evidence/steel--steel-112222125825929.json) · Seed `96302061736967` · 38.95 s

Start furnace for steel, target untargeted. Bag 2 × item 440, 4 × item 453. Bank empty. Fixture group/mode `action`. steel at tick 16, steel at tick 54; checks handoff-1, handoff-2, action-recovery. Reloaded bag 2 × item 2353, bank empty. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"steel","occurrence":2},"observations":[{"event":"no-effect","tick":16,"life":1,"tile":[2974,3368,0],"bag":{"440":1,"453":2,"2353":1},"bank":null,"xp":7782,"type":"useItemOnLoc"},{"event":"rejection","tick":48,"life":1,"tile":[2974,3368,0],"bag":{"440":1,"453":2,"2353":1},"bank":null,"xp":7782,"type":"useItemOnLoc"},{"event":"forward","tick":49,"life":1,"tile":[2974,3368,0],"bag":{"440":1,"453":2,"2353":1},"bank":null,"xp":7782,"type":"useItemOnLoc","age":24}]}}`.

### repeat-1-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 112222125825929](../evidence/steel--steel-112222125825929.json) · Seed `105808499615635` · 20.77 s

Start furnace for steel, target untargeted. Bag 9 × item 440, 18 × item 453. Bank empty. Fixture group/mode `stock`. steel at tick 15, steel at tick 20; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag 2 × item 2353, 7 × item 440, 14 × item 453, bank empty. Fault proof `{"I01":{"freeSlots":1,"start":{"440":9,"453":18},"initialBank":{},"final":{"2353":2,"440":7,"453":14},"endSlots":5,"xpBefore":7345,"xpAfter":8220,"ticks":[15,20]},"S01":{"freeSlots":1,"start":{"440":9,"453":18},"initialBank":{},"final":{"2353":2,"440":7,"453":14},"endSlots":5,"xpBefore":7345,"xpAfter":8220,"ticks":[15,20]}}`.

### action-stale-steel · Fresh pass

[R02](../test-reports/R02.md) · [Run 112222125825929](../evidence/steel--steel-112222125825929.json) · Seed `222206086727013` · 36.47 s

Start furnace for steel, target untargeted. Bag 2 × item 440, 4 × item 453. Bank empty. Fixture group/mode `action`. steel at tick 13, steel at tick 65; checks handoff-1, handoff-2, action-recovery. Reloaded bag 2 × item 2353, bank empty. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"steel","occurrence":2},"observations":[{"event":"freeze","tick":13,"life":1,"tile":[2974,3368,0],"bag":{"440":1,"453":2,"2353":1},"bank":null,"xp":7782,"phase":"before"},{"event":"stale","tick":13,"life":1,"tile":[2974,3368,0],"bag":{"440":1,"453":2,"2353":1},"bank":null,"xp":7782,"age":10032,"frames":26},{"event":"fresh","tick":39,"life":1,"tile":[2974,3368,0],"bag":{"440":1,"453":2,"2353":1},"bank":null,"xp":7782,"age":11,"frames":27},{"event":"forward","tick":39,"life":1,"tile":[2974,3368,0],"bag":{"440":1,"453":2,"2353":1},"bank":null,"xp":7782,"type":"useItemOnLoc","age":25},{"event":"freeze","tick":39,"life":1,"tile":[2974,3368,0],"bag":{"440":1,"453":2,"2353":1},"bank":null,"xp":7782,"phase":"during"},{"event":"stale","tick":39,"life":1,"tile":[2974,3368,0],"bag":{"440":1,"453":2,"2353":1},"bank":null,"xp":7782,"age":10009,"frames":26},{"event":"fresh","tick":65,"life":1,"tile":[2974,3368,0],"bag":{"2353":2},"bank":null,"xp":8220,"age":18,"frames":27}]}}`.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 112222125825929](../evidence/steel--steel-112222125825929.json) · Seed `234774698815966` · 20.06 s

Start furnace for steel, target untargeted. Bag 2 × item 440, 4 × item 453. Bank empty. Fixture group/mode `clean`. steel at tick 16, steel at tick 21; checks handoff-1, handoff-2. Reloaded bag 2 × item 2353, bank empty.

### repeat-0-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 112222125825929](../evidence/steel--steel-112222125825929.json) · Seed `112468654365492` · 19.77 s

Start furnace for steel, target untargeted. Bag 9 × item 440, 18 × item 453, 100 × item 995. Bank empty. Fixture group/mode `stock`. steel at tick 13, steel at tick 18; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag 2 × item 2353, 7 × item 440, 14 × item 453, 100 × item 995, bank empty. Fault proof `{"I01":{"freeSlots":0,"start":{"440":9,"453":18,"995":100},"initialBank":{},"final":{"2353":2,"440":7,"453":14,"995":100},"endSlots":4,"xpBefore":7345,"xpAfter":8220,"ticks":[13,18]},"S01":{"freeSlots":0,"start":{"440":9,"453":18,"995":100},"initialBank":{},"final":{"2353":2,"440":7,"453":14,"995":100},"endSlots":4,"xpBefore":7345,"xpAfter":8220,"ticks":[13,18]}}`.

### death-between-steps · Fresh pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 112222125825929](../evidence/steel--steel-112222125825929.json) · Seed `77847112093741` · 126.58 s

Start furnace for steel, target untargeted. Bag 2 × item 440, 4 × item 453. Bank 1 × item 440. Fixture group/mode `pair-loss`. steel at tick 14, steel at tick 290; checks native-death, handoff-1, handoff-2, source-bank, required-items. Reloaded bag 1 × item 2353, bank 1 × item 2353. Fault proof `{"C01":{"engine":{"tick":20,"attempt":1,"item":453,"skull":false,"tile":[2974,3368,0],"modal":-1,"furnace":2781,"slot":4},"sent":{"tick":14,"life":1,"dead":false,"hp":10,"tile":[2974,3368,0],"bag":{"440":1,"453":2,"2353":1},"worn":{},"action":"useItemOnLoc"},"dead":{"tick":16,"life":1,"dead":true,"hp":0,"tile":[2974,3368,0],"bag":{"440":1,"453":2,"2353":1},"worn":{}},"respawn":{"tick":22,"life":2,"dead":false,"hp":10,"tile":[3220,3218,0],"bag":{"453":2,"2353":1},"worn":{}},"lost":{"440":1},"retry":{"tick":276,"life":2,"dead":false,"hp":10,"tile":[2976,3367,0],"bag":{"440":1,"453":2},"worn":{},"action":"useItemOnLoc"}},"I02":{"respawn":{"tick":22,"life":2,"dead":false,"hp":10,"tile":[3220,3218,0],"bag":{"453":2,"2353":1},"worn":{}},"source":{"kind":"milestone","name":"falador-source","tick":251,"lifeId":2,"id":440,"itemId":440,"source":"bank","held":0,"withdrawn":1,"count":1,"bankBefore":1,"bankAfter":0}}}`.
