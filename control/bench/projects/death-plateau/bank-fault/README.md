# Death Plateau missed or refused bread withdrawal

The [local plan](suite.json) enters the normal quest at a legal 10/1/51200 state, with nine bread, ten trout, one iron bar, and exactly one bread in the Catherby bank. It exercises two distinct outcomes in the actual [native inventory-button handler](../../../../../server/engine/src/network/game/client/handler/InvButtonHandler.ts). The private world guard is inherited from [the terminal observer](../../../dt_terminal.mjs). The accepted miss passes through the native handler's validation and suppresses its first script execution; the rejection makes the native visibility check fail. Both must preserve nine carried and one stored until the real retry, with no synthetic credit.

The ordinary controller must finish the supplies checkpoint on the same living account. The [observer](adapter.py) requires two exact SDK requests and one real transfer, no premature journal progress or extra debit, exact kit, closed interfaces, and the same saved progress and inventory after reload. Both separate cases are initially diagnostic and cannot count as a primary stage pass. [A01 scenario contract](../../../../../docs/agents/fleet-desk-bench-suite.md#mandatory-scenarios).

```sh
python3 -B control/bench/script-project/main.py run control/bench/projects/death-plateau/bank-fault/suite.json supplies "$(mktemp -d)/bank-miss" --engine . --lockstep --seed 228 --case withdraw-miss
```

Run `withdraw-rejected` separately. The two [offline tests](test_bank_fault.py) pass the runner's outcome contract and reject missing effects, wrong acceptance, changed initial stock, incomplete transfers and absent retry. No engine run yet. If the actual controller exits rather than reconcile and retry, preserve that failure before making a bounded shared fix and replay both cases (including a targeted native 400 ms check if the retry depends on observation timing).
