# Falador · steel--deposit

Verify the declared observable checkpoint or handoff in the normal controller and the reloaded save.

## [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · fail

[Run 239972587389935](../evidence/steel--deposit-239972587389935.json) recorded 6 passes, 0 expected blocks, 1 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `db19c47db90891f9469a3b2273ffbe8ac5b618b373f5ea072161f09952e07b22`.

Parent digests `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`, `deposit` `faa6c07165ab019ceb7bc89712521a303347f1c489ddebe3b27b0088390b7977`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/tasks/falador-steel-cannonballs.ts)

### navigation-climb-after-conversion · Failed case

[N01](../test-reports/N01.md) · [Run 239972587389935](../evidence/steel--deposit-239972587389935.json) · Seed `188410812781173` · 15.07 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `navigation`. No verified handoff; checks none. First failure Navigation run failed, see task.log.

### clean · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 239972587389935](../evidence/steel--deposit-239972587389935.json) · Seed `248522769753582` · 32.28 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `clean`. steel at tick 17, deposit at tick 48; checks handoff-1, handoff-2. Reloaded bag empty, bank 1 × item 2353.

### action-retry-deposit · Diagnostic pass

[A01](../test-reports/A01.md) · [Run 239972587389935](../evidence/steel--deposit-239972587389935.json) · Seed `72837879982173` · 40.7 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `action`. steel at tick 14, deposit at tick 71; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"deposit","occurrence":1},"observations":[{"event":"no-effect","tick":43,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"type":"bankDeposit"},{"event":"rejection","tick":56,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"type":"bankDeposit"},{"event":"forward","tick":69,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"type":"bankDeposit","age":2}]}}`.

### navigation-blocked-walk · Diagnostic pass

[N02](../test-reports/N02.md) · [Run 239972587389935](../evidence/steel--deposit-239972587389935.json) · Seed `14487815678041` · 35.91 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `navigation`. steel at tick 14, deposit at tick 52; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"N02":{"engineStimulus":{"tick":20,"tile":[2974,3368,0],"target":[2974,3373],"result":"interrupted"},"engineRelease":{"tick":27,"tile":[2974,3368,0],"target":[2974,3373],"result":"open"},"observations":[{"tick":14,"x":2974,"z":3368},{"tick":14,"x":2974,"z":3368},{"tick":15,"x":2974,"z":3368},{"tick":16,"x":2974,"z":3368},{"tick":17,"x":2974,"z":3368}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2974,"z":3368,"level":0},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":47}}}`.

### action-stale-deposit · Diagnostic pass

[R02](../test-reports/R02.md) · [Run 239972587389935](../evidence/steel--deposit-239972587389935.json) · Seed `782995305486` · 52.02 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `action`. steel at tick 14, deposit at tick 95; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"deposit","occurrence":1},"observations":[{"event":"freeze","tick":43,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"phase":"before"},{"event":"stale","tick":43,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"age":10106,"frames":25},{"event":"fresh","tick":69,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"age":7,"frames":26},{"event":"forward","tick":69,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"type":"bankDeposit","age":10},{"event":"freeze","tick":69,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"phase":"during"},{"event":"stale","tick":69,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"age":10182,"frames":25},{"event":"fresh","tick":95,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"2353":1},"xp":7782,"age":6,"frames":26}]}}`.

### full-inventory-across-bank · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 239972587389935](../evidence/steel--deposit-239972587389935.json) · Seed `103126126500400` · 33.93 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453, 25 × item 2353. Bank empty. Fixture group/mode `stock`. steel at tick 17, deposit at tick 48; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag empty, bank 26 × item 2353. Fault proof `{"I01":{"freeSlots":0,"start":{"440":1,"453":2,"2353":25},"initialBank":{},"final":{},"endSlots":28,"xpBefore":7345,"xpAfter":7782,"ticks":[17,48]},"S01":{"freeSlots":0,"start":{"440":1,"453":2,"2353":25},"initialBank":{},"final":{},"endSlots":28,"xpBefore":7345,"xpAfter":7782,"ticks":[17,48]}}`.

### death-between-steps · Diagnostic pass

[C01](../test-reports/C01.md) · [Run 239972587389935](../evidence/steel--deposit-239972587389935.json) · Seed `159483678163475` · 128.45 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `pair-loss`. steel at tick 14, deposit at tick 282; checks native-death, handoff-1, handoff-2. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"C01":{"engine":{"tick":50,"attempt":1,"item":"bank-deposit","skull":false,"tile":[3011,3355,0],"modal":5292,"slot":0,"objectId":2353},"sent":{"tick":43,"life":1,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{},"action":"bankDeposit"},"dead":{"tick":45,"life":1,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{}},"respawn":{"tick":51,"life":2,"dead":false,"hp":10,"tile":[3222,3218,0],"bag":{"2353":1},"worn":{}},"lost":{},"retry":{"tick":280,"life":2,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{},"action":"bankDeposit"}}}`.

## [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · fail

[Run 239972587389935-replay-188410812781173](../evidence/steel--deposit-239972587389935-replay-188410812781173.json) recorded 0 passes, 0 expected blocks, 1 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `db19c47db90891f9469a3b2273ffbe8ac5b618b373f5ea072161f09952e07b22`.

Parent digests `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`, `deposit` `faa6c07165ab019ceb7bc89712521a303347f1c489ddebe3b27b0088390b7977`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/tasks/falador-steel-cannonballs.ts)

### navigation-climb-after-conversion · Failed case

[N01](../test-reports/N01.md) · [Run 239972587389935-replay-188410812781173](../evidence/steel--deposit-239972587389935-replay-188410812781173.json) · Seed `188410812781173` · 13.51 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `navigation`. No verified handoff; checks none. First failure Navigation run failed, see task.log.

## [e110c85b](https://github.com/notdiogenes/rs-sdk/commit/e110c85bf00c90b373a1ec2483c08896044a2500) · replay

[Run 239972587389935-replay-188410812781173-e110c85](../evidence/steel--deposit-239972587389935-replay-188410812781173-e110c85.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `e88e802ff168e58bacbfb2171faf3465a359f265b8d149bc595af6fd1ae89b85`.

Parent digests `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`, `deposit` `34364659f8b5d5f26fff863904dd2c58e7bec5c30deec3887e1a510c933fb19e`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/tasks/falador-steel-cannonballs.ts)

### navigation-climb-after-conversion · Diagnostic pass

[N01](../test-reports/N01.md) · [Run 239972587389935-replay-188410812781173-e110c85](../evidence/steel--deposit-239972587389935-replay-188410812781173-e110c85.json) · Seed `188410812781173` · 38.2 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `navigation`. steel at tick 15, deposit at tick 67; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"N01":{"origin":[2971,3373,1],"startTick":19,"stairs":[2971,3371],"descentTick":35,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2971,"z":3373,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":62}}}`.

## [e110c85b](https://github.com/notdiogenes/rs-sdk/commit/e110c85bf00c90b373a1ec2483c08896044a2500) · fail

[Run 260736282017514](../evidence/steel--deposit-260736282017514.json) recorded 6 passes, 0 expected blocks, 1 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `e88e802ff168e58bacbfb2171faf3465a359f265b8d149bc595af6fd1ae89b85`.

Parent digests `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`, `deposit` `34364659f8b5d5f26fff863904dd2c58e7bec5c30deec3887e1a510c933fb19e`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/tasks/falador-steel-cannonballs.ts)

### clean · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 260736282017514](../evidence/steel--deposit-260736282017514.json) · Seed `240635987156583` · 33.03 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `clean`. steel at tick 15, deposit at tick 46; checks handoff-1, handoff-2. Reloaded bag empty, bank 1 × item 2353.

### navigation-blocked-walk · Diagnostic pass

[N02](../test-reports/N02.md) · [Run 260736282017514](../evidence/steel--deposit-260736282017514.json) · Seed `81038952697262` · 35.8 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `navigation`. steel at tick 16, deposit at tick 54; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"N02":{"engineStimulus":{"tick":25,"tile":[2974,3368,0],"target":[2974,3373],"result":"interrupted"},"engineRelease":{"tick":32,"tile":[2974,3368,0],"target":[2974,3373],"result":"open"},"observations":[{"tick":16,"x":2974,"z":3368},{"tick":16,"x":2974,"z":3368},{"tick":17,"x":2974,"z":3368},{"tick":18,"x":2974,"z":3368},{"tick":19,"x":2974,"z":3368}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2974,"z":3368,"level":0},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":49}}}`.

### action-retry-deposit · Diagnostic pass

[A01](../test-reports/A01.md) · [Run 260736282017514](../evidence/steel--deposit-260736282017514.json) · Seed `177385451501441` · 42.32 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `action`. steel at tick 16, deposit at tick 73; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"deposit","occurrence":1},"observations":[{"event":"no-effect","tick":45,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"type":"bankDeposit"},{"event":"rejection","tick":58,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"type":"bankDeposit"},{"event":"forward","tick":71,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"type":"bankDeposit","age":5}]}}`.

### action-stale-deposit · Diagnostic pass

[R02](../test-reports/R02.md) · [Run 260736282017514](../evidence/steel--deposit-260736282017514.json) · Seed `260438175453300` · 55.69 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `action`. steel at tick 18, deposit at tick 100; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"deposit","occurrence":1},"observations":[{"event":"freeze","tick":47,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"phase":"before"},{"event":"stale","tick":47,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"age":10042,"frames":25},{"event":"fresh","tick":73,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"age":10,"frames":26},{"event":"forward","tick":73,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"type":"bankDeposit","age":14},{"event":"freeze","tick":73,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"phase":"during"},{"event":"stale","tick":73,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"age":10421,"frames":27},{"event":"fresh","tick":100,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"2353":1},"xp":7782,"age":6,"frames":28}]}}`.

### navigation-climb-after-conversion · Failed case

[N01](../test-reports/N01.md) · [Run 260736282017514](../evidence/steel--deposit-260736282017514.json) · Seed `28542277986550` · 12.64 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `navigation`. No verified handoff; checks none. First failure Navigation run failed, see task.log.

### full-inventory-across-bank · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 260736282017514](../evidence/steel--deposit-260736282017514.json) · Seed `118795420912005` · 27.86 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453, 25 × item 2353. Bank empty. Fixture group/mode `stock`. steel at tick 13, deposit at tick 44; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag empty, bank 26 × item 2353. Fault proof `{"I01":{"freeSlots":0,"start":{"440":1,"453":2,"2353":25},"initialBank":{},"final":{},"endSlots":28,"xpBefore":7345,"xpAfter":7782,"ticks":[13,44]},"S01":{"freeSlots":0,"start":{"440":1,"453":2,"2353":25},"initialBank":{},"final":{},"endSlots":28,"xpBefore":7345,"xpAfter":7782,"ticks":[13,44]}}`.

### death-between-steps · Diagnostic pass

[C01](../test-reports/C01.md) · [Run 260736282017514](../evidence/steel--deposit-260736282017514.json) · Seed `18851621582276` · 125.55 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `pair-loss`. steel at tick 14, deposit at tick 286; checks native-death, handoff-1, handoff-2. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"C01":{"engine":{"tick":49,"attempt":1,"item":"bank-deposit","skull":false,"tile":[3011,3355,0],"modal":5292,"slot":0,"objectId":2353},"sent":{"tick":43,"life":1,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{},"action":"bankDeposit"},"dead":{"tick":45,"life":1,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{}},"respawn":{"tick":51,"life":2,"dead":false,"hp":10,"tile":[3222,3220,0],"bag":{"2353":1},"worn":{}},"lost":{},"retry":{"tick":284,"life":2,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{},"action":"bankDeposit"}}}`.

## [e110c85b](https://github.com/notdiogenes/rs-sdk/commit/e110c85bf00c90b373a1ec2483c08896044a2500) · fail

[Run 260736282017514-replay-28542277986550-e110c85](../evidence/steel--deposit-260736282017514-replay-28542277986550-e110c85.json) recorded 0 passes, 0 expected blocks, 1 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `e88e802ff168e58bacbfb2171faf3465a359f265b8d149bc595af6fd1ae89b85`.

Parent digests `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`, `deposit` `34364659f8b5d5f26fff863904dd2c58e7bec5c30deec3887e1a510c933fb19e`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/tasks/falador-steel-cannonballs.ts)

### navigation-climb-after-conversion · Failed case

[N01](../test-reports/N01.md) · [Run 260736282017514-replay-28542277986550-e110c85](../evidence/steel--deposit-260736282017514-replay-28542277986550-e110c85.json) · Seed `28542277986550` · 14.44 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `navigation`. No verified handoff; checks none. First failure Navigation run failed, see task.log.

## [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · replay

[Run 239972587389935-replay-188410812781173-95f624d](../evidence/steel--deposit-239972587389935-replay-188410812781173-95f624d.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `b23707e97c49d8a4bccd066149045de2f0ad5ecf8a07349e5a8b5de6497ce160`.

Parent digests `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`, `deposit` `ac07d52347f7c45762bf884b80cd2f89d1038fe387d7f4657cd4e412385bfc5c`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/tasks/falador-steel-cannonballs.ts)

### navigation-climb-after-conversion · Diagnostic pass

[N01](../test-reports/N01.md) · [Run 239972587389935-replay-188410812781173-95f624d](../evidence/steel--deposit-239972587389935-replay-188410812781173-95f624d.json) · Seed `188410812781173` · 41.1 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `navigation`. steel at tick 17, deposit at tick 72; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"N01":{"origin":[2971,3373,1],"startTick":25,"stairs":[2971,3371],"descentTick":40,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2971,"z":3373,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":67}}}`.

## [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · replay

[Run 260736282017514-replay-28542277986550-95f624d](../evidence/steel--deposit-260736282017514-replay-28542277986550-95f624d.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 0.

Scope digest `b23707e97c49d8a4bccd066149045de2f0ad5ecf8a07349e5a8b5de6497ce160`.

Parent digests `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`, `deposit` `ac07d52347f7c45762bf884b80cd2f89d1038fe387d7f4657cd4e412385bfc5c`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/tasks/falador-steel-cannonballs.ts)

### navigation-climb-after-conversion · Diagnostic pass

[N01](../test-reports/N01.md) · [Run 260736282017514-replay-28542277986550-95f624d](../evidence/steel--deposit-260736282017514-replay-28542277986550-95f624d.json) · Seed `28542277986550` · 44.5 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `navigation`. steel at tick 18, deposit at tick 77; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"N01":{"origin":[2971,3373,1],"startTick":26,"stairs":[2971,3371],"descentTick":45,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2971,"z":3373,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":72}}}`.

## [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · pass

[Run 188450739975542](../evidence/steel--deposit-188450739975542.json) recorded 7 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 7.

Scope digest `b23707e97c49d8a4bccd066149045de2f0ad5ecf8a07349e5a8b5de6497ce160`.

Parent digests `steel` `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361`, `deposit` `ac07d52347f7c45762bf884b80cd2f89d1038fe387d7f4657cd4e412385bfc5c`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/tasks/falador-steel-cannonballs.ts)

### navigation-climb-after-conversion · Fresh pass

[N01](../test-reports/N01.md) · [Run 188450739975542](../evidence/steel--deposit-188450739975542.json) · Seed `108087709585207` · 44.04 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `navigation`. steel at tick 16, deposit at tick 70; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"N01":{"origin":[2971,3373,1],"startTick":24,"stairs":[2971,3371],"descentTick":38,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2971,"z":3373,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":65}}}`.

### full-inventory-across-bank · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 188450739975542](../evidence/steel--deposit-188450739975542.json) · Seed `75962038431945` · 34.4 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453, 25 × item 2353. Bank empty. Fixture group/mode `stock`. steel at tick 16, deposit at tick 47; checks handoff-1, handoff-2, slot-and-stock. Reloaded bag empty, bank 26 × item 2353. Fault proof `{"I01":{"freeSlots":0,"start":{"440":1,"453":2,"2353":25},"initialBank":{},"final":{},"endSlots":28,"xpBefore":7345,"xpAfter":7782,"ticks":[16,47]},"S01":{"freeSlots":0,"start":{"440":1,"453":2,"2353":25},"initialBank":{},"final":{},"endSlots":28,"xpBefore":7345,"xpAfter":7782,"ticks":[16,47]}}`.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 188450739975542](../evidence/steel--deposit-188450739975542.json) · Seed `271924008195743` · 30.56 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `clean`. steel at tick 15, deposit at tick 46; checks handoff-1, handoff-2. Reloaded bag empty, bank 1 × item 2353.

### navigation-blocked-walk · Fresh pass

[N02](../test-reports/N02.md) · [Run 188450739975542](../evidence/steel--deposit-188450739975542.json) · Seed `250428716705326` · 32.34 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `navigation`. steel at tick 14, deposit at tick 52; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"N02":{"engineStimulus":{"tick":21,"tile":[2974,3368,0],"target":[2974,3373],"result":"interrupted"},"engineRelease":{"tick":28,"tile":[2974,3368,0],"target":[2974,3373],"result":"open"},"observations":[{"tick":14,"x":2974,"z":3368},{"tick":15,"x":2974,"z":3368},{"tick":16,"x":2974,"z":3368},{"tick":17,"x":2974,"z":3368}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2974,"z":3368,"level":0},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":47}}}`.

### death-between-steps · Fresh pass

[C01](../test-reports/C01.md) · [Run 188450739975542](../evidence/steel--deposit-188450739975542.json) · Seed `127779966139446` · 125.81 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `pair-loss`. steel at tick 14, deposit at tick 283; checks native-death, handoff-1, handoff-2. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"C01":{"engine":{"tick":50,"attempt":1,"item":"bank-deposit","skull":false,"tile":[3011,3355,0],"modal":5292,"slot":0,"objectId":2353},"sent":{"tick":44,"life":1,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{},"action":"bankDeposit"},"dead":{"tick":46,"life":1,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{}},"respawn":{"tick":52,"life":2,"dead":false,"hp":10,"tile":[3223,3219,0],"bag":{"2353":1},"worn":{}},"lost":{},"retry":{"tick":281,"life":2,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{},"action":"bankDeposit"}}}`.

### action-stale-deposit · Fresh pass

[R02](../test-reports/R02.md) · [Run 188450739975542](../evidence/steel--deposit-188450739975542.json) · Seed `241842179031041` · 49.65 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `action`. steel at tick 13, deposit at tick 95; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"deposit","occurrence":1},"observations":[{"event":"freeze","tick":42,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"phase":"before"},{"event":"stale","tick":42,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"age":10351,"frames":26},{"event":"fresh","tick":69,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"age":6,"frames":27},{"event":"forward","tick":69,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"type":"bankDeposit","age":9},{"event":"freeze","tick":69,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"phase":"during"},{"event":"stale","tick":69,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"age":10063,"frames":25},{"event":"fresh","tick":95,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"2353":1},"xp":7782,"age":11,"frames":26}]}}`.

### action-retry-deposit · Fresh pass

[A01](../test-reports/A01.md) · [Run 188450739975542](../evidence/steel--deposit-188450739975542.json) · Seed `44441752635086` · 41.34 s

Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. Fixture group/mode `action`. steel at tick 15, deposit at tick 72; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"deposit","occurrence":1},"observations":[{"event":"no-effect","tick":44,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"type":"bankDeposit"},{"event":"rejection","tick":57,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"type":"bankDeposit"},{"event":"forward","tick":70,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7782,"type":"bankDeposit","age":2}]}}`.
