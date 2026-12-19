# Falador · load--finish

Verify the declared observable checkpoint or handoff in the normal controller and the reloaded save.

## [45273a81](https://github.com/notdiogenes/rs-sdk/commit/45273a815e8dcb0064fc2ff1298f19c4997ff365) · pass

[Run 135344698008548](../evidence/load--finish-135344698008548.json) recorded 10 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 10.

Scope digest `dfa485cefc1a073f2731299ce39affb72f01bac98faf915fc426846648eb1b1e`.

### transition-h01 · Fresh pass

[H01](../test-reports/H01.md) · [Run 135344698008548](../evidence/load--finish-135344698008548.json) · Seed `172747703676881` · 32.65 s

Fixture `{"start":"bank","product":"steel","inventory":{"440":1,"946":1,"1511":26},"bank":{"2353":1},"expected":[{"bag":{},"bank":{"2353":1,"440":1,"946":1,"1511":26}},{"bag":{},"bank":{"2353":1,"440":1,"946":1,"1511":26}}],"target":1,"group":"transition","skills":{"Fletching":1},"prior":"H01"}`. Handoffs: load at tick 36: {"tile":[3011,3355,0],"lifeId":1,"bag":{},"bank":{"440":1,"946":1,"1511":26,"2353":1}}, finish at tick 38: {"tile":[3011,3355,0],"lifeId":1,"bag":{},"bank":{"440":1,"946":1,"1511":26,"2353":1}}. Checks: handoff-1, handoff-2, production-pack. Saved reload: `{"saved-checkpoint":{"bag":{},"worn":{},"bank":{"2353":1,"440":1,"946":1,"1511":26},"tile":[3011,3355,0]}}`. Fault proof: `{"H01":{"prior":[{"kind":"check","name":"prior-held","scenario":"H01","tick":15,"pack":28,"options":["Make X","Make 10","Make 5","\\n\\n\\n\\n15 Arrow Shafts","Make X","Make 10","Make 5","\\n\\n\\n\\nShort Bow","Make X","Make 10","Make 5","\\n\\n\\n\\nLong Bow"],"state":{"tick":15,"revision":16,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-stopped","tick":19,"plan":"paused","task":"train-fletching","state":{"tick":19,"revision":20,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}}],"priorDispatched":["useItemOnItem"],"exit":0,"replacementFirstAction":"closeModal","replacementTick":25}}`. 

### clutter-27 · Fresh pass

[S01](../test-reports/S01.md) · [I01](../test-reports/I01.md) · [Run 135344698008548](../evidence/load--finish-135344698008548.json) · Seed `260734603223877` · 26.79 s

Fixture `{"group":"finish-pair","start":"bank","product":"cannonballs","mode":"","inventory":{"440":27},"bank":{"2":108,"4":1,"2353":1},"expected":[{"bag":{},"bank":{"2":108,"4":1,"2353":1,"440":27}},{"bag":{},"bank":{"2":108,"4":1,"2353":1,"440":27}}],"target":108}`. Handoffs: load at tick 13: {"tile":[3011,3355,0],"bank":{"2":108,"4":1,"2353":1,"440":27},"bag":{},"life":1}, finish at tick 15: {"tile":[3011,3355,0],"bank":{"2":108,"4":1,"2353":1,"440":27},"bag":{},"life":1}. Checks: handoff-1, handoff-2, terminal-stock. Saved reload: `{"saved-checkpoint":{"bag":{},"worn":{},"bank":{"2":108,"4":1,"2353":1,"440":27},"tile":[3011,3355,0],"reopenedTick":11}}`. Fault proof: `{"S01":{"item":2,"target":108,"banked":108,"credits":1,"bank":{"2":108,"4":1,"2353":1,"440":27},"life":1,"openingStock":108},"I01":{"slots":27,"deposited":{"440":27}}}`. 

### clutter-28 · Fresh pass

[S01](../test-reports/S01.md) · [I01](../test-reports/I01.md) · [Run 135344698008548](../evidence/load--finish-135344698008548.json) · Seed `219280485506927` · 22.24 s

Fixture `{"group":"finish-pair","start":"bank","product":"cannonballs","mode":"","inventory":{"440":28},"bank":{"2":112,"4":1,"2353":1},"expected":[{"bag":{},"bank":{"2":112,"4":1,"2353":1,"440":28}},{"bag":{},"bank":{"2":112,"4":1,"2353":1,"440":28}}],"target":108}`. Handoffs: load at tick 14: {"tile":[3011,3355,0],"bank":{"2":112,"4":1,"2353":1,"440":28},"bag":{},"life":1}, finish at tick 16: {"tile":[3011,3355,0],"bank":{"2":112,"4":1,"2353":1,"440":28},"bag":{},"life":1}. Checks: handoff-1, handoff-2, terminal-stock. Saved reload: `{"saved-checkpoint":{"bag":{},"worn":{},"bank":{"2":112,"4":1,"2353":1,"440":28},"tile":[3011,3355,0],"reopenedTick":11}}`. Fault proof: `{"S01":{"item":2,"target":108,"banked":112,"credits":1,"bank":{"2":112,"4":1,"2353":1,"440":28},"life":1,"openingStock":112},"I01":{"slots":28,"deposited":{"440":28}}}`. 

### stale-close · Fresh pass

[R02](../test-reports/R02.md) · [Run 135344698008548](../evidence/load--finish-135344698008548.json) · Seed `232336464679116` · 24.68 s

Fixture `{"group":"finish-pair","start":"bank","product":"steel","mode":"stale","inventory":{},"bank":{"2353":1},"expected":[{"bag":{},"bank":{"2353":1}},{"bag":{},"bank":{"2353":1}}],"target":1}`. Handoffs: load at tick 21: {"tile":[3011,3355,0],"bank":{"2353":1},"bag":{},"life":1}, finish at tick 23: {"tile":[3011,3355,0],"bank":{"2353":1},"bag":{},"life":1}. Checks: handoff-1, handoff-2, terminal-stock. Saved reload: `{"saved-checkpoint":{"bag":{},"worn":{},"bank":{"2353":1},"tile":[3011,3355,0],"reopenedTick":11}}`. Fault proof: `{"R02":[{"fault":"stale","label":"held-before","tick":13,"open":true,"life":1},{"fault":"stale","label":"released-before","tick":15,"open":true,"life":1,"priorTick":13},{"fault":"stale","label":"held-after","tick":17,"open":false,"life":1},{"fault":"stale","label":"released-after","tick":19,"open":false,"life":1,"priorTick":17}]}`. 

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 135344698008548](../evidence/load--finish-135344698008548.json) · Seed `109412807329192` · 18.23 s

Fixture `{"start":"bank","product":"steel","inventory":{},"bank":{"2353":1},"expected":[{"bag":{},"bank":{"2353":1}},{"bag":{},"bank":{"2353":1}}],"target":1}`. Handoffs: load at tick 10: {"tile":[3011,3355,0],"lifeId":1,"bag":{},"bank":{"2353":1}}, finish at tick 12: {"tile":[3011,3355,0],"lifeId":1,"bag":{},"bank":{"2353":1}}. Checks: handoff-1, handoff-2. Saved reload: `{"saved-checkpoint":{"bag":{},"worn":{},"bank":{"2353":1},"tile":[3011,3355,0]}}`. 

### close-rejected · Fresh pass

[A01](../test-reports/A01.md) · [Run 135344698008548](../evidence/load--finish-135344698008548.json) · Seed `167576148040802` · 28.5 s

Fixture `{"group":"finish-pair","start":"bank","product":"steel","mode":"rejected","inventory":{},"bank":{"2353":1},"expected":[{"bag":{},"bank":{"2353":1}},{"bag":{},"bank":{"2353":1}}],"target":1}`. Handoffs: load at tick 13: {"tile":[3011,3355,0],"bank":{"2353":1},"bag":{},"life":1}, finish at tick 27: {"tile":[3011,3355,0],"bank":{"2353":1},"bag":{},"life":1}. Checks: handoff-1, handoff-2, terminal-stock. Saved reload: `{"saved-checkpoint":{"bag":{},"worn":{},"bank":{"2353":1},"tile":[3011,3355,0],"reopenedTick":14}}`. Fault proof: `{"A01":[{"fault":"rejected","label":"injected","tick":13,"open":true,"life":1,"accepted":false},{"fault":"rejected","label":"retry","tick":25,"open":true,"life":1},{"fault":"rejected","label":"dispatch","tick":25,"open":true,"life":1,"action":"closeModal"}]}`. 

### transition-h02 · Fresh pass

[H02](../test-reports/H02.md) · [Run 135344698008548](../evidence/load--finish-135344698008548.json) · Seed `87452043196669` · 26.89 s

Fixture `{"start":"bank","product":"steel","inventory":{"440":1,"946":1,"1511":26},"bank":{"2353":1},"expected":[{"bag":{},"bank":{"2353":1,"440":1,"946":1,"1511":26}},{"bag":{},"bank":{"2353":1,"440":1,"946":1,"1511":26}}],"target":1,"group":"transition","skills":{"Fletching":1},"prior":"H02"}`. Handoffs: load at tick 39: {"tile":[3011,3355,0],"lifeId":1,"bag":{},"bank":{"440":1,"946":1,"1511":26,"2353":1}}, finish at tick 41: {"tile":[3011,3355,0],"lifeId":1,"bag":{},"bank":{"440":1,"946":1,"1511":26,"2353":1}}. Checks: handoff-1, handoff-2, production-pack. Saved reload: `{"saved-checkpoint":{"bag":{},"worn":{},"bank":{"2353":1,"440":1,"946":1,"1511":26},"tile":[3011,3355,0]}}`. Fault proof: `{"H02":{"prior":[{"kind":"check","name":"prior-held","scenario":"H02","tick":17,"pack":28,"options":["Make X","Make 10","Make 5","\\n\\n\\n\\n15 Arrow Shafts","Make X","Make 10","Make 5","\\n\\n\\n\\nShort Bow","Make X","Make 10","Make 5","\\n\\n\\n\\nLong Bow"],"state":{"tick":17,"revision":18,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-stopped","tick":21,"plan":"paused","task":"train-fletching","state":{"tick":21,"revision":22,"player":{"x":3012,"z":3355,"plane":0,"hp":10,"inCombat":false},"modal":-1,"dialog":true,"rejected":0,"questPoints":0}},{"kind":"check","name":"prior-delivered","releaseTick":33,"aborted":true,"connected":false,"success":true}],"priorDispatched":["useItemOnItem"],"exit":0,"replacementFirstAction":"closeModal","replacementTick":28}}`. 

### close-accepted · Fresh pass

[A01](../test-reports/A01.md) · [Run 135344698008548](../evidence/load--finish-135344698008548.json) · Seed `224947690429436` · 24.46 s

Fixture `{"group":"finish-pair","start":"bank","product":"steel","mode":"accepted","inventory":{},"bank":{"2353":1},"expected":[{"bag":{},"bank":{"2353":1}},{"bag":{},"bank":{"2353":1}}],"target":1}`. Handoffs: load at tick 11: {"tile":[3011,3355,0],"bank":{"2353":1},"bag":{},"life":1}, finish at tick 25: {"tile":[3011,3355,0],"bank":{"2353":1},"bag":{},"life":1}. Checks: handoff-1, handoff-2, terminal-stock. Saved reload: `{"saved-checkpoint":{"bag":{},"worn":{},"bank":{"2353":1},"tile":[3011,3355,0],"reopenedTick":10}}`. Fault proof: `{"A01":[{"fault":"accepted","label":"injected","tick":11,"open":true,"life":1,"accepted":true},{"fault":"accepted","label":"retry","tick":23,"open":true,"life":1},{"fault":"accepted","label":"dispatch","tick":23,"open":true,"life":1,"action":"closeModal"}]}`. 

### transition-fresh · Fresh pass

[clean](../test-reports/clean.md) · [Run 135344698008548](../evidence/load--finish-135344698008548.json) · Seed `215113063765461` · 19.01 s

Fixture `{"start":"bank","product":"steel","inventory":{"440":1,"946":1,"1511":26},"bank":{"2353":1},"expected":[{"bag":{},"bank":{"2353":1,"440":1,"946":1,"1511":26}},{"bag":{},"bank":{"2353":1,"440":1,"946":1,"1511":26}}],"target":1,"group":"transition","skills":{"Fletching":1},"prior":"fresh"}`. Handoffs: load at tick 18: {"tile":[3011,3355,0],"lifeId":1,"bag":{},"bank":{"440":1,"946":1,"1511":26,"2353":1}}, finish at tick 20: {"tile":[3011,3355,0],"lifeId":1,"bag":{},"bank":{"440":1,"946":1,"1511":26,"2353":1}}. Checks: handoff-1, handoff-2, production-pack. Saved reload: `{"saved-checkpoint":{"bag":{},"worn":{},"bank":{"2353":1,"440":1,"946":1,"1511":26},"tile":[3011,3355,0]}}`. 

### close-death · Fresh pass

[C01](../test-reports/C01.md) · [Run 135344698008548](../evidence/load--finish-135344698008548.json) · Seed `101999582044955` · 205.41 s

Fixture `{"group":"finish-pair","start":"bank","product":"steel","mode":"death","inventory":{},"bank":{"2353":1},"expected":[{"bag":{},"bank":{"2353":1}},{"bag":{},"bank":{"2353":1}}],"target":1}`. Handoffs: load at tick 11: {"tile":[3011,3355,0],"bank":{"2353":1},"bag":{},"life":1}, finish at tick 474: {"tile":[3011,3355,0],"bank":{"2353":1},"bag":{},"life":3}. Checks: handoff-1, handoff-2, terminal-stock. Saved reload: `{"saved-checkpoint":{"bag":{},"worn":{},"bank":{"2353":1},"tile":[3011,3355,0],"reopenedTick":11}}`. Fault proof: `{"C01":{"deaths":[{"tick":16,"attempt":1,"item":"bank-close","skull":false,"tile":[3011,3355,0],"modal":5292},{"tick":251,"attempt":2,"item":"bank-close","skull":false,"tile":[3011,3355,0],"modal":5292}],"firstClose":{"tick":11,"life":1,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{},"worn":{},"bank":{"2353":1},"action":"closeModal"},"recoveries":[{"down":{"tick":13,"life":1,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{},"worn":{}},"up":{"tick":19,"life":2,"dead":false,"hp":10,"tile":[3219,3219,0],"bag":{},"worn":{}},"nextClose":{"tick":246,"life":2,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{},"worn":{},"bank":{"2353":1},"action":"closeModal"}},{"down":{"tick":248,"life":2,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{},"worn":{}},"up":{"tick":254,"life":3,"dead":false,"hp":10,"tile":[3220,3219,0],"bag":{},"worn":{}},"nextClose":{"tick":472,"life":3,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{},"worn":{},"bank":{"2353":1},"action":"closeModal"}}]}}`. 
