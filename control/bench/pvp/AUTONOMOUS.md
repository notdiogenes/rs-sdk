# Autonomous PvP combat training

## Agent-led studies with manual review

Pause continuous training and wait for idle. Sync & update installs the [runner](research.py) and [queue](study_queue.py) without changing the pinned engine. Pick the study type and two, four or eight generations. Add up to twelve unfinished studies in execution order, then choose **Start queue**. One [dispatcher](elastic.py) owns the trainer lock and shares workers across studies. Automatic recovery stays disarmed. You can add more while running or remove waiting studies. Pause drains started batches. **Resume queue** continues interrupted work. A failure stops the queue for investigation. Standard Resume remains the separate continuous job.

The dispatcher admits studies in order. It allows one controller for every eight available workers rounded up, plus one to fill gaps, bounded by worker count. A twelve-worker host can run three studies concurrently. Each has a separate controller and output tree. A timing benchmark waits for earlier work and runs alone. Completion order can differ from queue order. The detail card follows the first running study. The queue shows individual progress and combined simulation ticks/s and fights/s for the pool.

The pool checks CPU and memory limits every three seconds. It reserves 2 GiB and budgets 2 GiB per additional engine. It lends free workers to ready batches, finishing assigned blocks before shrinking. Under sustained parallel training, four-minute windows compare neighboring worker counts by completed simulation ticks per elapsed second. Keep a change when ticks/s rises by more than 3%, otherwise return to the previous count. Fights/s is a secondary display metric and never selects a worker count. Changing workloads can affect these rates. Use the isolated replay for host comparisons. A saved block still contains eight openings. Practice uses compact requests of up to four openings with the current policies supplied on each request. Diverse, validation and independent evaluation engines remain specific to their own panel. The original study runner, input manifests, seeds and Referee are unchanged.

The dispatcher sums actual tick counts and fight counts in each newly published block. Both portal rates use the same elapsed wall time across all studies, including blocks from studies that recently finished. The rolling window covers up to five minutes since launch or resume. A benchmark runs alone and resets the window. A completed block contributes once, so rates can jump when several workers publish together. Work still in flight contributes when saved. The resource section shows the last completed scheduler measurement separately from the rolling rates.

The portal shows saved fights and percentages separately for practice, validation and independent evaluation. The validation count depends on how many distinct winners advance. A skipped stage has no planned fights. Use each completed task's Report link for its original results. The queue stores task order in `runs/research/queue.json` and each study keeps a separate directory. Consecutive tasks start from the unchanged Wilderness champion, each with its own seed reservation. Combat-only and intent-only studies use nine policies. The combined study uses 21. Practice is split evenly between levels 22 and 30 except in the level 30 repeat.

Study 001 asks whether jointly perturbing intent hides improvements. It verifies the existing Wilderness checkpoint, audits completed validation and Referee records, then runs eight generations of 64 openings at depth 30 against the parent and a distinct prior winner or frozen exploratory opponent. For both signs, compare all nonempty subsets of the original combat and intent proposal and the pursuit, spells and intent proposal. This yields 21 policies including the parent, 5,376 fights per generation and 43,008 practice fights. Tasks use at most four seeds to fit the 384-game simulator request limit. Saves still use eight. No tactical rewards or action targets.

Use **Download study JSON** or inspect matched comparisons in the signed-in portal. Each round lists scores and intent counts. Labels give the proposal family, sign and changed fields after the slash. `w` means pursuit. Each contrast measures the point change from adding the matching intent perturbation, paired by seed, seat and opponent. Improved and worse count whole seeds. Repeated signs, generations and subsets share data. Treat these as exploratory. Check for inactive specialists using intent counts. Historical failed checks can overlap.

Distinct generation winners face the unchanged protocol 4 screen against hunter, runner and incumbent in that order. At most one frozen candidate enters the [independent Referee](wilderness_combat_referee.py) on disjoint seeds. A pass saves evidence only. Study files stay under `runs/research/study-001`. No study writes to the champion, deployment or other ledgers. The prior run remains resumable.

During an active research session, run complementary trials in the cloud workspace and keep the VPS queue supplied. Sleep between checkpoints when both pools are occupied, then review new results and record decisions in [#235](https://github.com/notdiogenes/rs-sdk/issues/235). Keep distinct seed reservations and record the engine and parent digests. Report different parents separately. When the VPS queue empties the dispatcher exits. No scheduling service or automatic promotion is enabled.

## Wilderness combat · protocol 4

The dedicated runner uses [Wilderness self-play](wilderness.py). Both seats enter combat before a learned [selector](wilderness.ts.in) chooses how to continue. Each fighter can keep fighting, pursue, withdraw or re-engage. It chooses independently every six decisions after the initial exchange. Combat actions still respond every tick. Neither fighter sees the opponent's inventory, the simulator seed or the server logout clock.

The launcher retires PvP Arena, Duel Arena, fixed Deathmatch and separate pursuit training from the active lineup. Self-play uses one Wilderness start depth, level 30. Validation and independent evaluation also test level 22 to check transfer. The playable arenas, familiar Browser controls, older checkpoints and deployed model remain available. The [simulator](wilderness_sim.py) uses the trained combat, pursuit and spell weights and the v15 escape controller. The initial selector breaks ties in favor of combat. Mirrored weight changes explore switching decisions, combat mechanics, spells and pursuit. No action receives a tactical bonus. Both seats exclude the dragon longsword.

| Terminal outcome | Points |
| --- | ---: |
| Sole knockout | 100 |
| Personal escape | 35 |
| Mutual or unclaimed separation | 0 |
| Opponent escape | 0 |
| Timeout | −20 |
| Double knockout | −50 |
| Death | −100 |

An escape requires a living boundary crossing or a verified logout. For logout the simulator records which fighters chose withdrawal when the gap opened, verifies prior combat and eleven clear ticks, and requires server acceptance. Simply being the first eligible player to log out while chasing earns no escape points.

Each cycle reserves fresh, disjoint practice, validation, matched and direct seeds. Across eight generations, nine policies each see two opponents on both sides of 64 openings. The best point total advances, with fewer timeouts breaking ties. Validation compares distinct generation winners to the starting champion against a frozen hunter, a runner and the champion. It requires an advantage greater than one paired standard error without regression by depth, opponent, kit or timeout count.

The [independent Wilderness Referee](wilderness_combat_referee.py) evaluates a frozen candidate on 384 new matched seeds and 256 separate head-to-head seeds. It resamples whole seeds within depth. All six checks must pass for local retention. The checks require a positive lower bound on the paired point advantage, no loss by depth, opponent or kit, a direct advantage and no additional matched timeouts. A failed screen or qualification continues the search with the existing champion. Retention never deploys a model. The [six existing deployment checks](v164_equipment_referee.py) remain unchanged.

### Transition and recovery

Use **Sync & update** once. An existing rotation finishes the active cycle under its current protocol. Its [next child](wilderness_handoff.py) inherits the same trainer lock and loads Wilderness. An idle or paused trainer stays idle. For a new start choose **Wilderness · tuned + watchdog** and **Resume**, or choose a fixed worker count. Pause drains active batches and disables automatic recovery. Tune benchmarks Wilderness self-play. Resume loads the fastest verified worker count and task size, subject to available resources. The eight-seed checkpoint format stays fixed.

The first launch reads the last saved combat and pursuit champions, verifies their hashes and saves the starting policy in `runs/wilderness/state.json`. The older ledgers stay separate. Subsequent launches resume from the Wilderness state. Each stage pins inputs and validates completed record hashes. The portal shows Wilderness saves, decisions, terminal outcomes, validation and independent results. The archived weapon history remains available separately. A score screen and a rejected qualification are both completed research outcomes.

### Faster self-play

The [practice worker](wilderness_speed.py) reuses supply calculations for the same view and capabilities within one fighter decision. In a disposable engine copy, 15 integer and branch instructions use the bodies of the pinned server handlers directly. All other instructions keep the original dispatcher. If the pinned handlers or dispatcher change, the worker skips both optimizations. Practice also orders spells once and keeps only the first and last scoring frames. Fighter decisions and server updates still run each tick. Validation and independent qualification use their original simulator paths.

**Sync & update** installs the helper for new practice workers. A running coordinator can keep its original revision while its next self-play pool loads the update. The portal reports the optimizations after an optimized worker completes a batch in the displayed generation. The indicator is independent of the saved-fight count. To change the scheduler, pause gracefully, wait for idle, choose Tune and then Resume with the watchdog. Keep the current checkpoint and pinned release.

### Local verification

A shortened simulator run used one generation with 16 practice seeds starting at 3300700000, then 16 validation seeds starting at 3300700208. The 576 practice fights recorded 79 personal escapes, 11 opponent escapes and 876 switches from withdrawal to combat or pursuit. The winner recorded 46 kills and three escapes in 96 validation starts. The baseline recorded 43 kills and zero escapes in its 96 matched starts. The winner failed the paired standard error threshold and lost points against the runner and on the competing kit. The screen retained the incumbent.

A separate Referee exercise used frozen variant 1, with 16 matched seeds starting at 3300700400 and 16 direct seeds starting at 3300700608. It passed only the timeout check across 256 fights. The 1,024 fights above tested the simulator and scoring. They do not establish a policy improvement. In a separate handoff test the legacy pursuit launcher drained two 288-fight batches on pause and reported 576 saved fights.

The [trainer tests](test_wilderness.py) include an optional 64-fight replay. From this directory with the simulator built, run `PVP_WILDERNESS_REPLAY=1 python3 -m unittest test_wilderness`. The replay checks all three decisions on both sides, returns from withdrawal and server-accepted logout evidence. Local checks passed for 79 trainer tests including both simulator replays, 23 portal tests, the installer and 55 progression tests run with explicit file paths.

### Northern map regression

The [server](../../../server/engine/src/engine/GameMap.ts) loads the entire northern map square selected by [DEEP](../../../server/engine/tools/lockstep/arena-map.ts). The original guard stopped at row 3759 inside that square. A simulator replay starting at the cycle 59 failure positions (3113, 3759) and (3113, 3760) on seed 4140241819 reproduced the error. With the [Wilderness-only guard](wilderness_sim.py), the two seats completed in 159 and 225 ticks. A separate probe at rows 3775 and 3776 still raised the map error. The regression test starts from the reported positions, without recreating the earlier actions or the VPS weights. Legacy records and the pinned server remain unchanged.

## Dedicated training VPS

Save [install-pvp-training.sh](../../install-pvp-training.sh) to disk on Oracle Linux 8–10 or a Debian or Ubuntu host with system Python 3.8+. Automatic sync uses a systemd user session. Run as a regular user with sudo and GitHub read access.

```sh
bash install-pvp-training.sh
export PATH="$HOME/.local/bin:$PATH"
rs-pvp status
rs-pvp run --cycles 1
```

Setup installs system prerequisites through DNF or apt, clones main, prepares Bun and a Python virtual environment, installs locked dependencies, builds the engine and verifies 12 temporary fights. Only the last command starts training. Use `rs-pvp check` to repeat the simulator test. Use `--workers N` within the host budget or leave the worker count unset for the tuned limit, with a two-worker default before tuning. If the launcher isn't on your PATH after login, use `~/.local/bin/rs-pvp`.

On Oracle Linux 8 and 9 (including 9.8), setup installs Git, `python3.12` and `python3.12-pip` through DNF before cloning. On Oracle Linux 10 it requests `python3` and `python3-pip`. If Git was missing during an earlier attempt, download the updated installer and rerun setup as the same user.

If the default Python is incompatible, setup looks for Python 3.11–3.14 with virtual environment support. If none is available, it uses a private copy of `uv` to install Python 3.12 under `~/.local/share/rs-pvp/python`. The system Python stays in place. If an older installer stopped at `Need Python 3.11+`, download the current script and rerun it with your original options.

Use `--ssh` on first setup for an SSH remote. The default is HTTPS. Configure unattended Git access for the timer. Setup enables user lingering so polling continues after logout. Check polling with `systemctl --user status rs-pvp-sync.timer` and `journalctl --user -u rs-pvp-sync.service`. For a manual installation, pass `--manual` and use `rs-pvp sync`. To disable an existing timer, run `systemctl --user disable --now rs-pvp-sync.timer`.

Every five minutes the timer fast-forwards only `~/.local/share/rs-pvp/main`. It needs no inbound webhook. The launcher uses `~/.local/share/rs-pvp/current`, which points to `releases/<commit>`. Repeating setup retains the selected release. Run `rs-pvp stop` and wait for the trainer to exit before using `rs-pvp prepare` to build and select the latest main. A new commit starts a separate search. Previous releases retain their dependencies and run history on disk. Each release retains its own state. Use the selected release and the launcher lock for Wilderness.


## Private training portal on Oracle Linux 9

Use the dedicated training server and the same Linux account as the trainer. Choose a separate hostname pointing to that server, or enter its public IPv4 address to use a dashed `sslip.io` hostname. Allow inbound TCP 80 for certificate validation and renewal, and TCP 443 for the portal in Oracle Cloud. Keep 8765 private. The commands below can run in a second SSH session during training.

```sh
export PATH="$HOME/.local/bin:$PATH"
rs-pvp sync &&
  bash "$HOME/.local/share/rs-pvp/main/control/install-pvp-training.sh" update-launcher &&
  rs-pvp portal
```

[Setup](../../install-pvp-portal.sh) asks for the training hostname and a new password twice, then uses sudo to install Nginx, configure HTTP and HTTPS in active firewalld, enable lingering and arrange certificate renewal. If needed, it requests permission to enable the host-wide SELinux web network connection setting. It uses system Certbot when available, otherwise a dedicated environment in `/opt/rs-pvp-certbot`. Complete Certbot's prompts. Setup tests that anonymous progress requests return 401 and prints the HTTPS URL. Repeating setup restarts the portal, preserving the password and running jobs.

The [portal](portal/server.py) stores the scrypt salt and verifier in `~/.config/rs-pvp-portal/credential` with mode 0600. Enter the password only at the terminal prompts and the HTTPS login form. Sessions persist in owner-only `sessions.sqlite` across restarts, indexed by a digest of the browser token. Like Fleet Desk, the portal has no server-side session timeout. Progress refreshes and authorized controls renew a 400-day browser cookie. Clearing cookies, losing the browser profile or cookie expiry requires another sign-in. Sign out to revoke the current browser session. Use `rs-pvp portal password` to rotate the password and invalidate sessions. If sharing access with an assistant, send the HTTPS URL and sign in personally in its browser when prompted.

For an installed portal run `rs-pvp sync && rs-pvp portal update`. This restarts only the portal, preserving jobs, password and HTTPS configuration. Sign in once after upgrading from the old memory-only sessions.

The dashboard refreshes every three seconds during updates, every five seconds during tuning and every 30 seconds otherwise. It shows host activity separately from the last saved search phase. Tune benchmarks the release and returns to idle. Use Resume with tuned settings or a fixed worker count to run continuously. Pause lets the trainer finish active blocks. Web jobs run independently as user services. The update control accepts no command, branch or path arguments. The selected training release stays pinned.

For diagnostics use `journalctl --user -u rs-pvp-portal.service` or `journalctl --user -u 'rs-pvp-job@*.service'`. To take the portal backend offline, run `systemctl --user disable --now rs-pvp-portal.service`. Test authentication and controls locally with `python3.12 -m unittest discover -s control/bench/pvp/portal` from the repository root.

### Updating training

Choose **Sync & update** to install the launcher and portal together. Follow the transition instructions above. For command-line installations use `rs-pvp sync && rs-pvp update-launcher && rs-pvp portal update`.

### Live tuning diagnostics

Use a second SSH session as the training user. Keep the original terminal open if it launched the job.

```sh
rs-pvp sync && rs-pvp portal update
```

Reload the browser tab. This updates only the portal from the synced checkout. It leaves the running tuner, selected release, checkpoints and saved profile in place. Skip `prepare`. For future terminal runs, install the launcher with `rs-pvp update-launcher` once the current tune finishes. This adds an owner-only `~/.local/share/rs-pvp/current/tuning.log` replaced at the start of each tune. The runner fingerprint stays the same in this update.

The panel reads the current trial number and configuration from that log or the training account's `rs-pvp-job@tune.service` journal. It counts complete simulator batches under the tuner's temporary directory and ignores partial files. The count advances in steps. A run launched from an older terminal launcher may show only elapsed time, batch counts and trial speed until the profile is saved. Unavailable logs or a separate temporary directory can limit the live view. The saved profile supplies completed results even when logs are missing.

Throughput is completed fights divided by seconds in this trial. Estimated time remaining uses current throughput for unfinished fights and average completed trial time for future trials, using the announced trial count. The first trial supplies the initial estimate. Low memory can reduce the number of trials. Two minutes without a completed batch or new trial triggers an advisory. Check the launch terminal or `journalctl --user -u rs-pvp-job@tune.service -n 50` for details.

The leaderboard ranks timings, shows percentage throughput change from the original scheduler, and compares each trial's ordered fight digest to the baseline. A failed comparison stops tuning without replacing the saved profile. The tuning test uses temporary fights and never adds to training totals. Portal-launched tuning returns to idle. Choose **Wilderness · tuned + watchdog** and **Resume** to use the saved concurrency limit.

## Archived protocols 1–3

The following sections document earlier experiments, controls and recovery procedures for their original revisions. Use the protocol 4 instructions above on current installations.

### Cycle history and release review

**Sync & update** installs the launcher and refreshes the portal. A running rotation starts a fresh child after each completed cycle. Leave healthy rotation running. The portal shows the installed revision, active worker revision when available and pinned simulator separately. Older workers can report an unknown revision. For a standalone run, **Pause** drains active batches. Once idle, resume the same mode and worker settings to load the installation. A deliberate pause disarms recovery. [Launcher](../../install-pvp-training.sh) · [Rotation](rotation.py) · [Portal](portal/server.py)

Open **Load history → Inspect cycle → Download JSON** while signed in. Record the displayed original bundle SHA-256. The [export](portal/server.py) checks the summary, model digest, validation winner and six original checks. The synced repository contributes a separate confirmation table. Sync pulls from GitHub. It never publishes a checkpoint or changes a deployment.

Run the [offline checker](confirm_breakthrough.py) from this directory with the simulator built, using the exact downloaded file and checksum. Include each prior champion in roster order with an additional `--earlier EXPORT SHA256` argument.

```sh
python3 confirm_breakthrough.py "$export_file" "$bundle_sha256" --workers 2
```

The checker reserves one fixed 704-seed panel per cycle from 19 through 115 within the range 4131500000–4131599999. It resumes its own ledger under `runs/confirmation`. The same candidate and roster must pass all six checks again before version review. Keep research evidence under `breakthroughs/cycle-NNNNNN/`. Preserve the original bundle separately. [Cycle 19](breakthroughs/cycle-000019/README.md) documents the first confirmation.

### Combat training in protocol 3

The weapon leg of [rotation](rotation.py) and standalone weapon training use [protocol 3](mechanics.py) from the next fresh cycle after the launcher loads. An interrupted cycle finishes with its recorded protocol. The launcher preserves the original seven rows, adds 18 zero rows in memory for older policies and records the controller digest in `search.json`. All-zero extensions keep the inherited behaviour. The [controller](mechanics.ts.in) runs in the temporary simulator copies used by both seats. The installed engine, saved champions and deployed fighter stay unchanged.

The controller uses the fighter's observations and previous primary order to score these decisions.

- Move onto the opponent's tile, close the gap, step away or wait.
- Attack in melee or at range, request a hold spell or request a damage spell. The existing supply checks determine the available spells.
- Eat or defer a meal, select a protection prayer and adjust the ranking of available defensive equipment.
- Use or save special energy with an equipped plain or poisoned dragon dagger, whip or granite maul.

Practice rotates all seven nonempty combinations of dagger, whip and maul. Dagger variants alternate. The kits retain their other supplies, including any other melee weapons. Some Standard kits start with three nature runes so Snare is available without Entangle. The held-out kit generator stays separate. Each generation has one control, one pair varying all active rows, two pairs varying rotating decision groups and a final pair around a previous validation winner or the current policy. A pair uses opposite changes around the same weights. No action earns a bonus.

After the independent Referee runs, the launcher reconstructs the starting kits and checks their digests against the matched combat records. Expand **Kits, paired intervals and timeouts** for comparisons with patched v16.5 by spellbook and weapon availability. The groups overlap. Walk-under and Snare counts report fights with requests. The portal counts the walk-under request when a fighter next to a rooted opponent asks to move onto that opponent's tile. These diagnostics do not enter training or any of the six checks. An exact equipment list or a comparison against the preceding champion needs a separate matched benchmark.

### Protocol 3 verification

A local one-generation run from the initial self-play policy used three workers, one field job each and eight seeds per fragment. The nine policies completed 1,728 practice fights. Patched v16.5, the starting policy and the challenger won 410, 412 and 411 of 768 validation starts respectively. The job completed all 4,032 fights, recorded `screened-out` and advanced to cycle 1. The challenger did not qualify for independent testing.

In a separate parity run, the stock simulator and scheduled runner produced identical records across 432 fights in Arena, Duel and Wilderness. The ledger digest was `7fcaf47ac7d21c6c600140bd9b972c150d32efe897bf1f2c703765933810d475`. A separate Referee smoke test included 384 matched fights, 32 direct fights and 128 frozen fights. The frozen fights recorded zero new mechanics events. Reconstructing 5,760 matched rows from the [Cycle 19 confirmation](breakthroughs/cycle-000019/confirmation.json) yielded 12 overlapping diagnostic groups with all six verdicts unchanged. These checks verify execution and reporting. A performance gain across loadouts remains unproven.

### Search protocol 2

[Protocol 2 cycles](search_protocol.py) freeze `search.json` before the first input. Older partial cycles retain their schedule. Each 10-block energy rotation covers all five energy settings for each weapon omission and both opponent assignments. A mirrored pair crosses active rows from a validation winner with the current policy. Two unchanged generations double that pair's step. The original dragon-longsword exclusion, pinned release, tuning profile and independent Referee stay in effect. [Weapons](near_misses.py) · [Pursuit](pursuit_entry.py)

### Upgrade a pinned search

Use the training account in a second SSH session. These two commands update launcher files while the current run continues.

```sh
export PATH="$HOME/.local/bin:$PATH"
rs-pvp sync && bash "$HOME/.local/share/rs-pvp/main/control/install-pvp-training.sh" update-launcher
```

Switch schedulers at a clean pause. Run `rs-pvp stop` and wait for the original trainer to exit. Confirm `rs-pvp status` shows `paused` or that the run completed. Then run the following from the session where you want training to continue.

```sh
rs-pvp tune && rs-pvp run --auto
```

Keep the existing release selected throughout. **Skip `rs-pvp prepare`** because selecting a different commit starts a separate search. The launcher uses the current release's interpreter, engine and saved autonomous search. The trainer checks the source and model fingerprints, honors the saved round count, and reuses complete batches. Both commands acquire the existing exclusive launcher lock. Tuning prints benchmark results to the terminal. The progress dashboard continues showing the saved search during tuning.

Subsequent resumes need only `rs-pvp run --auto`. Options such as `--cycles 1` follow `--auto`. To switch back, pause, wait for exit, then use the original command, e.g. `rs-pvp run --workers 6`. Retune after changing the runner or release.

### How tuning works

[The Wilderness runner](run_wilderness.py) gives each configuration an untimed warm-up. Two timed rounds reuse those same workers with fresh policies. Each round has 64 openings, nine policies, one opponent and both seats. The opponent changes between rounds. Each trial times 2,304 fights including simulation, saving and receipt validation. It reports fights and ticks per second, with warm-up shown separately. Live practice still plays both opponents in every round. Compare complete live rounds and the five-minute rate with the calibration result.

The tuner uses disposable directories and a separate seed range. All configurations must produce identical ordered fight records across warm-up and both timed rounds before the fastest profile can replace the previous one. The first trial uses eight workers where possible with eight seeds per task. On a 12-vCPU host the tuner compares eight through twelve workers at both four and two seeds per task and tests eight workers at one seed per task.

[The worker limit](wilderness_capacity.py) considers CPU affinity, ancestor cgroup quotas and available memory. It allows up to 64 independent seeds, budgets 2 GiB for each engine and reserves another 2 GiB. The next available worker gets the next task. For two- and four-seed limits, the scheduler can split late tasks further to avoid leaving workers unassigned in the final group. It saves complete eight-seed batches in original order and drains started batches on pause. Validation and the independent Referee keep their original batch boundaries.

Practice workers stay alive across the eight generations within a cycle. When multiple matchups use the same weights or intent arrays, the practice schedule serializes them once and the simulator restores private copies before map selection. Each batch supplies its own combat, spell and intent policies. The coordinator releases practice workers before validation, independent refereeing, a new cycle or exit.

The portal samples host and job utilization each second and offers the last 24 hours as authenticated JSON. A busy Bun process used at least half a logical CPU in the latest interval. Completed self-play round rates exclude resumed partial rounds. Compare those rates with the five-minute saved-fight rate, which includes phase transitions. Calibration fights never count toward training progress.

### Local engine profile

In a built checkout with the training dependencies, run `python3 profile_wilderness.py` from `control/bench/pvp`. It uses temporary practice worlds, the initial policy and one worker. It repeats the same 36 warm-up and 288 measured fights with timing enabled and checks every receipt against the control run. The output gives elapsed seconds for each run, timed engine milliseconds, total simulation ticks and the shares spent on both fighters’ decisions and on the script interpreter. Nested script calls count once. The timers add overhead. Use the VPS trial table to compare worker settings.

### Historical rotation and automatic recovery

Choose **Weapons + pursuit rotation** and **Resume** on the portal after a graceful pause. [Rotation](rotation.py) runs one complete tuned weapon cycle, then one pursuit and spell cycle. The two jobs share one trainer lock. They keep separate seed reservations, champions, progress and qualification results. Pursuit uses up to three workers with two field processes apiece, based on the saved scheduler profile. The coordinator records the active cycle in `runs/rotation.json`. It uses each learner's committed cycle number to recover even if the process exits during a handoff.

**Pause** disables automatic recovery and lets active batches finish. The CLI equivalent for alternating cycles is `rs-pvp rotate`, with `rs-pvp stop` to drain. Only starting rotation in the portal arms the [systemd user timer](../../install-pvp-portal.sh). Its first check runs after 45 seconds and subsequent checks run every 30 minutes. The [watchdog](portal/server.py) can resume an idle rotation. It checks both fight totals and stage timestamps before restarting an active rotation. That requires unchanged readings about 30 minutes apart and an active rotation service at least 30 minutes old. Updates defer checks, and release changes, other portal modes and explicit pauses disarm recovery. It never changes the release or the Referee rules. Inspect the last check and recovery attempts in the portal or run `systemctl --user list-timers rs-pvp-watch.timer`.

### Three-weapon lineup

The [launcher](training_lineup.py) removes dragon longsword (1305) from inventories and worn equipment for both seats. It checks the final fixtures, including native kits, before simulation. The old ordinary and special policy rows stay in place for checkpoint compatibility and receive no mutations. In reconstructed kits where the longsword supplied the only melee option, the replacement alternates between poisoned dragon dagger and abyssal whip. Historical replay files and Browser policies stay unchanged.

- Fresh weapon cycles and pursuit cycles write `lineup.json`. A weapon cycle already in progress finishes under its original rules to preserve identical starts and checkpoint hashes. The new lineup applies to every fresh cycle, including validation and independent qualification.
- In each 16-seed weapon practice block before protocol 3, ten seeds include poisoned dragon dagger (1231), abyssal whip (4151) and granite maul (4153), and two include each possible pair. Half the seeds vary starting special energy across 0, 25, 50, 75 and 100 over successive blocks. The other half retain their original energy. Held-out starts keep their own distribution.
- The earlier lineup compares the incumbent with four opposing pairs of variations. One explores all active choices, one takes smaller steps, one varies a single rotating option and one explores around a previous validation winner when available. Wins and timeouts determine selection. No weapon, special or spell earns a bonus. All [six combat checks](v164_equipment_referee.py#L215-L229) and [opponent and head-to-head coverage](rs_pvp_referee.py) remain in force.

### Local rotation test with the original schedule

A fresh one-generation weapon cycle with the installed two-worker launcher ran 1,728 self-play fights and 1,152 validation fights. There were zero longsword equip requests, special requests or observed longsword ticks across those 2,880 records. Self-play logged 804 whip, 306 maul and 105 poisoned dagger special button requests. These count attempts across all policies and can include multiple requests in one fight.

| Validation wins | PvP Arena | Duel | Wilderness | Total |
| --- | ---: | ---: | ---: | ---: |
| Patched v16.5 | 67 | 71 | 66 | 204/384 |
| Starting champion | 70 | 73 | 66 | 209/384 |
| Challenger | 68 | 76 | 67 | 211/384 |

The challenger screened out on Arena. The coordinator moved to pursuit automatically. A pause and resume preserved the first completed pursuit batch and the weapon state byte for byte. To repeat the smoke test, use an isolated prepared release with a fresh ledger and saved tuning. Initialize a one-round ledger by calling `autonomous.run(autonomous.ROOT, 1, 1, 0, lambda: True)` from the benchmark directory, then run `rs-pvp rotate`. The earlier [pursuit benchmark](PURSUIT-SEARCH.md) predates the loadout change and used the original kits.

### Autonomous pursuit and spell selection

**Pursuit + spells** is a separate, continuous research mode. Sync & update installs it without switching jobs, changing the release, or resetting the tuned weapon search. No job is queued by the update. When the trainer is idle, select **Pursuit + spells → Resume**. Standalone pursuit launches two simulation workers, each with two field jobs. Weapon tuning is specific to the weapon scheduler. The shared launcher lock allows just one active trainer or tuner. Pause drains active pursuit batches. To return to the weapon search, wait for idle and select **Tuned settings → Resume**.

The equivalent CLI commands are `rs-pvp pursuit`, `rs-pvp pursuit status`, and `rs-pvp pursuit stop`. Add `--workers 1` through `--workers 6` or `--cycles N` to the pursuit launch to change concurrency or bound the run. `rs-pvp progress --json` reports both searches. The `pursuit` field is null until the first pursuit run. Its fight totals, validation, retained specialists and Referee checks are separate. The resumable ledger lives in `runs/pursuit` in the selected release.

### What the search learns

The [search](pursuit_search.py) starts with the patched v16.5 hunter. Only its 96 pursuit weights and 67 [spell and attack coefficients](pursuit_spells.ts.in) can change. The latter start at zero, which leaves the hunter's original order intact. The simulator scores retaining the order, melee, ranged, and legal individual spells from the first eligible decision. It observes elapsed time, movement, distance, visible health, overhead and freeze state, available equipment and spells. The normal contact, cooldown, spellbook, rune, equipment, immunity, area and line-of-sight restrictions still apply. The policy receives no hidden server timers. An ice damage spell can remain legal while the target is immune to another freeze.

Every generation compares the incumbent with three pairs of opposing random changes, covering spells, pursuit and both. Selection maximizes terminal knockouts with fewer timeouts breaking ties. First casts, freeze timing, routes, damage and gear choices earn no reward. The portal measures opening requests on the first observed frame and records the first server-observed immobilization separately. Mean timings include only fights that reached the corresponding event. A request during immunity can still deal damage.

- Eight generations in protocol 2 (four in the original schedule) rotate frozen v15.3 and v16.3 runners across both seats, PvP Arena and Wilderness at levels 22 and 30. Each hunter gets 64 starts per generation. Duel has no escape objective.
- Fresh validation compares distinct winners with both the current specialist and the initial hunter, using 512 starts per entry in protocol 2 and 256 in the original schedule. A candidate must beat both in total knockouts, match or improve each venue and level, and add no timeouts.
- Freeze the selected weights before independent testing. Each hunter gets 512 matched starts against v15.3 and v16.3 plus 768 separate starts against the v15 Escape policy used by Browser. Both hunters chase the same runners. The six **pursuit retention** checks require a positive lower bound on the paired 97.5% knockout difference, no venue or level decline, no opponent decline, no kit category decline, an advantage against the v15 runner, and no additional timeouts on either panel. Apply them against both the original and retained hunters when distinct.
- A pass updates only the research checkpoint. [All six combat promotion checks](v164_equipment_referee.py#L215-L229), [expanded opponent coverage](rs_pvp_referee.py) and the weapon champion stay independent. No specialist changes Frontier, Browser or the weapon breakthrough counter.

Each cycle reserves 1,024 seeds starting at `4132000000 + cycle * 1024`, below the weapon search. Production cycles are 0–2798. The [local benchmark](PURSUIT-SEARCH.md) uses a separate directory and reservation 2799. The runner verifies source fingerprints, the retained checkpoint and completed stage hashes on resume.

### Monitor a running search

On a VPS with the older launcher, open a second SSH session as the training user. Leave the trainer running. Update only the launcher and its reader from the synced checkout.

```sh
export PATH="$HOME/.local/bin:$PATH"
rs-pvp sync &&
  bash "$HOME/.local/share/rs-pvp/main/control/install-pvp-training.sh" update-launcher &&
  rs-pvp progress
```

This leaves the selected release, training process and checkpoints in place. Skip `prepare` for this update. For an installed portal, update both the progress reader and the page in a second SSH session, then refresh the browser. Only the portal service restarts.

```sh
rs-pvp sync && rs-pvp update-launcher && rs-pvp portal update
```

- `rs-pvp progress` reads the selected search. Use `watch -n 30 rs-pvp progress` to refresh. Ctrl+C in the monitoring session exits the viewer.
- `rs-pvp progress --history` lists every breakthrough cycle and candidate ID. The default shows the latest five.
- `rs-pvp progress --json` includes full IDs, win counts, percentages, six check results when available and all breakthroughs.

The [reader](progress.py) counts completed cycles from summaries and saved fights from completed stages and published batches. The portal and CLI show fights per second over the last 60 seconds and five minutes. Each rate divides fights published within its window by the full 60 or 300 seconds, including idle time. Counts change in batches, so a quiet minute can show zero while the five-minute average stays positive. JSON exposes the short rate as `fps_60s` and keeps `fps` for five minutes. CPU and RAM cover the entire Linux host. The phase timestamp is the trainer's last update.

Validation shows the cycle's starting champion and any selected challenger against patched v16.5 on matched starts. The latest Referee panel may come from an earlier cycle. Its head-to-head row compares direct play. Each change is the right-hand rate minus patched v16.5 in percentage points. A positive change alone does not pass qualification. Check all six verdicts and the breakthrough history.

### Commands

From this directory on a prepared Linux machine with the repository's Python, NumPy, Bun and lockstep simulator dependencies available, run one trainer per checkout.

```sh
python near_misses.py run
python autonomous.py status
python autonomous.py stop
```

The default run repeats until stopped. A subsequent run resumes the same search. Use `--cycles N` to bound a run to N more completed cycles, including an in-progress one. Use `--until-pass` to stop on the next breakthrough. The first run accepts `--rounds 1..32` (default 8). The chosen value is fixed on resume. Use `--workers 1..6` (default 2) to cap concurrent simulation batches. Each field batch can use two Bun jobs. Higher concurrency requires more memory.

### Decisions

1. The [trainer](selfplay_train.py) compares the current policy with four pairs of opposing random weight changes. The [population launcher](near_misses.py) rotates one of those pairs through previous validation winners when available. Each generation starts with 1,728 full fights on 96 new seeds, rotating opponents between the current policy and the cycle's checkpoint history. Most wins advances, with fewer timeouts breaking ties. No action labels or weapon bonuses enter fitness.
2. Each distinct generation winner and a mean of the last four generations enter validation alongside patched v16.5 and the cycle's starting champion. Each policy gets 768 matched starts across all three venues in protocols 2 and 3 and 384 in the original schedule. Both newer protocols require a positive improvement exceeding one paired standard error against each control and no decline in any kit group. The paired unit is the seed. An eligible candidate must beat **both** controls on total wins, avoid losses in every venue relative to either control, and add no timeouts. The highest eligible win count advances, then fewer timeouts. A failed screen skips qualification.
3. The [expanded Referee](rs_pvp_referee.py) uses 704 fresh seeds and at least 7,808 fights. All six checks must pass. These cover the two positive paired lower bounds for Duel and all combat, no venue loss, no kit-group loss, a direct-play win advantage and no extra combat timeouts. A rejection leaves the previous local champion unchanged.
4. The next cycle uses a new seed reservation. Repeated screening can produce chance successes. Treat any breakthrough as a candidate for independent confirmation before a release.

### Expanded Referee

The expanded schedule applies only to independent qualification. Self-play, validation, the two frozen Escape and Pursuit roles and the [six promotion checks](v164_equipment_referee.py#L215-L229) retain their previous rules.

| Comparison | Starts per model | Opponents |
|---|---:|---|
| Matched combat | 192 per venue per rival | v15.3, v16, v16.3, historical v16.4, patched v16.5 and each distinct earlier autonomous breakthrough |
| Direct | 256 per venue, 768 total | Challenger and patched v16.5 face each other |
| Frozen Escape and Pursuit | 256 combined | Original v15.3 and v16.3 controls |

Both models face the same matched opponents, including a patched v16.5 mirror for the baseline. With five rivals, each model gets 2,880 matched starts. Each additional champion adds 576 per model. The direct comparison uses separate seeds and is excluded from the venue totals. The CLI and portal show results by matched opponent. Per-opponent results are diagnostic. The original gate still applies to the aggregate, venue, kit, direct and timeout metrics.

The launcher records the roster and checkpoint digests in `referee-plan.json` before self-play. A changed plan stops resume. Only previously promoted policies enter the archive. Referee scores never guide mutations. Every extra training block stays beyond the reserved qualification seeds. Legacy cycles use their original 416 seeds, 3,200 fights and 192 direct starts per model.

### Near-miss population

The launcher looks back 16 completed cycles and keeps the four most recent distinct validation winners, excluding the current champion and patched v16.5. It verifies the validation files, policy digests and eligibility before reuse. Only validation winners qualify as parents. A screened-out policy cannot enter. The code reads the candidate written before independent testing and ignores Referee records, verdicts and per-check results.

Each generation still contains nine policies. The current policy and three mutation pairs keep their existing slots. The fourth pair uses the same seeded changes around one rotating parent. With no eligible parents, the original four pairs run unchanged. No weapon, action, opponent, loadout or venue receives an added reward. A variant has to win self-play, win fresh validation against both controls and pass all six independent checks to replace the local champion.

The **Near misses** line on the portal and in `rs-pvp progress` reports the number of available parents, the active source cycle during self-play and how often either of the two variants won a completed generation this cycle. These counts measure self-play selection only. The JSON `population` object also lists source cycles. A legacy cycle has no population line. Use the launcher or `python near_misses.py run` to resume a population cycle.

### Recover a failed Inactive side generation

If training is **Idle** with `Inactive side`, update the launcher and portal as the training account. Keep the pinned release and saved rounds. Skip `prepare`, `tune` and deleting batches.

```sh
rs-pvp sync && rs-pvp update-launcher && rs-pvp portal update
```

Refresh the portal and choose **Tuned settings → Resume** once, or use `rs-pvp run --auto` from SSH. Check `rs-pvp progress`. An active recovery shows **extra starts** and the venue missing decisions. The next generation indicates that scoring completed. The portal also displays the trainer's last error on failure.

The [self-play check](selfplay_train.py) requires positive weapon sequence selection counts on both sides in each venue. Fights can finish without reaching the [weapon selection conditions](../../../server/engine/tools/lockstep/context-weapons.ts). If the validated generation has a zero count, the [launcher](near_misses.py) keeps every fight, adds eight seeds to each of the six self-play blocks and retries the original check and scoring on the combined sample. Each extension adds 864 fights across the same nine policies and both sides, balanced across the three venues. No action is forced. Validation and the independent Referee retain their original seeds and checks.

Extra starts come from the unused end of the current cycle's reservation. A generation stops with an error after three unsuccessful extensions or if the reservation has insufficient room. Other errors propagate immediately. Each `coverage-N` directory keeps the prior batch hashes and its own simulation manifest for resuming. Completed batches are hard-linked into the round for normal scoring, counting and checkpoint verification. The round result records the pre-extension counts and added seeds under `coverage`.

### State and recovery

The ignored `runs/autonomous/` directory holds the entire search. Keep it with its checkout. `status.json` records the last reported phase and UTC time. `state.json` holds the current local champion, the next cycle index and the last breakthrough index when available. Each numbered cycle contains:

- `population.json` with the parent rotation and digests for cycles started by the population launcher.
- `round-*/result.json` with the winner, weights and decisions, plus compressed fights and an input manifest.
- `validation/result.json` with the scores. `summary.json` records the outcome as `screened-out`, `rejected` or `breakthrough`.
- For promising candidates, `candidate.json` and `referee/result.json` with qualification checks and execution data.
- For a pass, `breakthrough.json` with the complete candidate and summary.

A stop request allows active batches to finish and pauses before scheduling more work. A failed batch exits with an error. After fixing the cause, use the same run command to reuse completed batches. The runner checks the starting model, source fingerprints, manifests and completed stage records. Restore the matching revision if a source check fails. Run history is retained locally and will grow with each cycle. Keep the state and evidence together when archiving.

Run `python -m unittest test_autonomous test_near_misses test_search_protocol test_mechanics` for the pipeline tests.


### Paired equipment transfer studies

Studies 004/005 use the combat-transfer and intent-transfer queue presets. Each
two-round replicate freezes the original incumbent, the identical nine policies,
two identical opponents (incumbent and a seeded exploratory rival), and the
same 64 depth-balanced starts and both seats. The first round uses the normal
practice generator; the second uses the existing diverse equipment generator
on those **training seeds only**. No validation or Referee seeds are used in
either panel. The proposals are not chained across replicates. Each replicate
records all eight candidate-versus-parent effects, scores, outcomes, intent
counts, policy/opponent hashes, winner agreement, and reversed gains. A
four-pair study has 18,432 practice fights. In this diagnostic, a generation
counts one panel, not one evolutionary step. Each panel winner independently
enters the existing fresh validation if distinct from the incumbent; the
Referee and all six checks are unchanged. Equipment family labels such as
`unseen` are generator names, not proof that a kit is unknown to the learner.
No actions or intent choices are prescribed. Even a study with no candidate
passing validation answers whether the observed practice gains transfer to
diverse equipment conditional on the sampled opponents. Do not claim that
this isolates changes in opponent distribution or proves causality beyond
the paired simulated conditions.

### Cross-host replay benchmark

Select **Wilderness replay benchmark** in the research queue. The task times
three `run_wilderness.trial((3,1,8), parent, 16)` runs and one additional run
with the tuner's worker count (capped at current capacity). Use
`wilderness.initial(Path(empty_temp_dir))` for the parent on both hosts.
This excludes local training ledgers. Each trial starts fresh workers,
warms up on 128 fights then times two 1,152-fight level 30 Wilderness rounds
with policy changes, both seats and up to eight seeds per task.
Check the parent hash, ordered warm + timed receipt digest and total ticks
before comparing medians. Record the extra trial separately. It measures
the configured worker count, not the maximum possible throughput.
Only trial summaries persist. Pause takes effect at the trial boundary.
The benchmark leaves the tuning profile, model and qualification unchanged.

### Comparing equipment selection rules over time

Each **four equipment selection rules** preset runs four training branches.
All begin from the same champion. Every generation draws eight proposals
per distinct parent, using the same random directions across branches.
Test all nine policies on both equipment panels, with the same 64 new
starts, two seats, depths 22 and 30, incumbent and a new exploratory rival.
Branches with identical parents share panels. The four rules select by

- **practice** — best score on normal practice equipment
- **diverse** — best score on the diverse equipment generator
- **pooled** — best sum over the two panels
- **both** — largest minimum improvement over the branch parent, breaking
  ties by summed improvement. Keep the parent if no proposal improves both.

Combat and intent runs isolate their respective weights. Joint runs use
the original Wilderness population with intent-only, combat plus intent,
and pursuit/spells plus intent perturbations. No action is prescribed.
The training roster and opening seeds are common within a generation.
Each study has a separate seed reservation. Comparisons between different
studies are replications or exploratory cross-family comparisons.

For eight generations the minimum is 16 panels, the maximum 58 (first
generation shared, then at most four pairs for each of seven generations).
Each panel is 2,304 fights. The progress bar counts completed generations.
After training, deduplicate checkpoints from generations 2, 4 and 8.
Score all on one separate validation panel against hunter, runner and
incumbent, then send at most one eligible candidate to the unchanged
independent Referee. If all checkpoints equal the incumbent, report a
zero change and skip redundant evaluation. No study promotes a policy.

For review, use the final-generation validation point difference from the
incumbent as the primary comparison. Compare within-study differences by
selection rule across fresh replicates. Include ties and stalled branches.
Checkpoints 2 and 4, by-depth, opponent, kit and behavior breakdowns are
diagnostic. A validation win can still fail independent qualification.
The study tests selection rules; it does not isolate opponent diversity.

### Pooled selection with rotating opponents

Studies 016–018 compare intent, combat and joint proposals respectively.
Each is a separate paired experiment. Both branches use the same pooled
point sum and timeout tiebreak from Studies 007–015. They share a starting
policy, proposal directions, 64 new openings per generation, both seats,
both equipment panels and depths 22 and 30. Each has nine policies including
its own parent. After a split, mutations are relative to that branch's parent.

Half the fights in each branch are against the incumbent. For the other half
the [opponent study](opponents.py) draws four independent perturbations of
the incumbent with the same generator and distribution as the original
exploratory rival. All four are frozen before either branch plays.

- **single** uses the first draw on all 64 openings.
- **rotation** uses each draw on eight openings at each depth. The assignment
  is identical across both seats, both equipment panels and all proposals.

Each branch plays 4,608 fights per generation. Eight generations cost
73,728 training fights per study. The number of opponents changes without
increasing the incumbent weight or the per-branch fight budget. Check
`exploratorySlotByBlock` for assignments and `effects[].byOpponent` for
individual score changes. Rival 9 is the incumbent and 10–13 are draws
0–3. Individual draw totals cover different numbers of starts across arms.

The primary measure is generation 8 validation points for rotation minus
single within each study, retaining ties and stalled parents. Report both
deltas against the incumbent. Inspect generations 2 and 4, per-opponent
and per-depth losses, timeouts and kit effects as diagnostics. One run per
family is exploratory. A positive result warrants replication on fresh
seeds before changing the selection default.

The original runner still validates distinct checkpoints together only
after training. Only one eligible frozen policy per study can reach the
independent Referee on separate starts. Neither validation nor the verdict
feeds the training branches. There are no tactical targets or reward
changes. The new presets require the elastic dispatcher. Each new manifest
pins the opponent module in addition to the existing runner and simulator.

For the complementary [cloud pilot](opponent_pilot.py), run
`python opponent_pilot.py runs/opponent-pilot intent --workers 5` from the
pinned simulator with current helpers on the import path. Repeat for
`joint` and `combat`. Use a separate directory without training ledgers.
Reservations 991–993 are outside the VPS queue. This pilot rescores the
same 16-opening matrix four ways with a single draw and once with rotation
by opening modulo four. Test all distinct selections and the parent on
32 fresh openings with four new draws plus the parent, both seats and
equipment panels. Report matchups separately. This sensitivity test uses
the clean benchmark parent and has no path to qualification.

## Pre-contact Wilderness study

Choose **Wilderness openings** in the research queue. The [engagement study](engagement.py) runs alone on the pinned simulator. It never promotes a policy. The launcher verifies the VPS 020 seed 2 monolith or reconstructs its action weights on cloud reservation 991 using [the same replay](continuation.py). Each host runs two independent seed schedules. Each schedule trains the Cartesian product of the [four rewards](rewards.py) and three opening rules. Only the first order is constrained. No opening action or immobilization changes the reward.

- Learned uses the network throughout. Attack-first prioritizes the highest ranked available attack or damage spell without immobilization. Freeze-first prioritizes the highest ranked available immobilizing spell, reverting to learned play if none is offered.
- Each practice generation samples one of each encounter per level (22 and 30) in both seats. Each cell compares the parent and four mirrored proposals with shared perturbations. The maximum sum of its assigned reward wins, with parent first on ties. Twelve generations cost 1,200 practice fights per cell and seed. All fights stop at 600 ticks if still undecided.
- The attacker and target start before contact with automatic retaliation off. Openings vary equipment, spellbooks, rune availability, approach and distance (2, 3, 5, 7 or 10 tiles). Both seats use the same lane. An immediate runner or a runner delayed by 1–4 ticks requests eight southbound moves and switches to the escape specialist. A logout target requests the actual client logout on decision 0, 1 or 2 and flees on denial. A counterattacker requests 2–6 moves before fighting. A willing fighter fights from the first decision. Scripts specify orders, not their success. These equally weighted scenarios describe a test distribution, not player frequencies.
- An accepted early logout or eleven separated ticks before contact with a confirmed target logout counts as the target escaping. After contact the existing escape rules apply. Raw compressed receipts retain the target as trial and the candidate as rival. The score view reverses outcome, HP and healing to the attacker's perspective. Double KOs count toward deaths, separate from confirmed solo kills.
- Fresh paired evaluations at generations 0, 4 and 8 use 40 openings in both seats, with 12 trained arms and the frozen original. Generation 12 uses 160 new openings in both seats and adds eight same-weight replays forcing attack-first or freeze-first on the four unrestricted finalists. This separates changing just the first decision from learning under a fixed opener. Evaluation never selects parents. Each host saves 28,800 practice, 6,240 validation and 13,440 final fights. The final panel is a comparative test, with no promotion decision.
- Read review.json for the schedule, digests, selection totals, timing, checkpoint counts and scenario breakdowns. Each character in a final paired string counts the two seats' attacker kills for one seed in ascending order. Keep those seats and all policies together for paired resampling. The audit counts first freeze orders even when they miss. Held means the server observed immobilization by tick four. Early logouts count only successful scheduled requests. Throughput divides newly published simulation ticks by elapsed panel time, excluding cached results.

Attack-first also falls back to the network when the action menu offers no non-freezing offense. A ranged kit outside weapon range can still have Ice Blitz available. The revised validation checks the actual offered actions. On resuming the original study, validation-revision.json records the audit change alongside the immutable original manifest. The action ranking, random seeds, rewards, and serialized fight data are unchanged.

### Single-network openings against the incumbent

Choose **Monolith · unrestricted supplies, learned supplies and learned HP openings vs incumbent** to run [the three-policy study](monolith.py). The archived VPS 020 seed 2 policy starts all three arms. Cloud study 996 reconstructs it with the [verified replay](continuation.py). Freeze the local champion and report its hash on each host. Compare within host, separately for each independent seed. This study leaves the champion and deployment unchanged. [Runner](monolith.py)

The 14 action rows share the [same observation history](learning.py) throughout each fight. One new input equals one on the first policy decision and zero thereafter. Its 14 coefficients start at zero. They remain zero for unrestricted supplies. The opening-aware supplies and HP margin arms train them alongside the usual action and withdrawal weights, with five times the perturbation scale on this one-use input. No opening priority or freeze bonus applies. The [withdrawal output](architecture.py) only controls leaving. [Selection and inputs](monolith.py) · [Rewards](rewards.py)

Each of two seeds uses 12 generations of 5 proposals per arm, 20 new pre-contact starts in both seats and 2,400 training fights per arm. The [five encounter types](engagement.py) are balanced at levels 22 and 30. Generations 0, 4, 8 and 12 use disjoint pre-contact, conventional and direct evaluation panels. Intermediate panels give each policy 80 encounters and 192 matched fights against hunter, runner and incumbent. Each candidate plays 64 direct fights in both roles and seats. Final panels quadruple these counts. The direct report orients both roles toward the candidate. The six [referee checks](wilderness_combat_referee.py) use the original point system. Only practice outcomes guide training. [Plan and timings](monolith.py)

### Concurrent monolith seeds

The [dispatcher](elastic.py) starts two independent seed controllers for each [monolith study](monolith.py). Each waits for its own practice results before selecting the next generation. Both borrow slots from the same CPU and memory budget. Adjacent monolith studies may overlap. Other queued studies wait for the monolith group to finish. Benchmarks remain exclusive. Training slots refresh the combat and action weights on every batch. Evaluation engines are private to their panel.

The dashboard shows both seeds under one study number. Each controller records progress under its own seed directory. The dispatcher publishes the combined report in seed order. Completed panel timings count overlapping seconds once. The pool's live rate uses completed batches over a rolling wall-clock window. A pause lets active blocks finish. A resume checks the saved manifests and reuses completed blocks.

A four-worker cloud replay compared the serial launcher at 965575d83101 with this scheduler. The test used study 996's first two generations for both seeds, a ten-start opening check and sixteen direct starts per seed with the first challenger in both roles. The serial run took 113.76 seconds and the parallel run took 81.90 seconds, measured from queue preparation to dispatcher exit. Both produced 326,280 ticks, 2,688 identical fight records and identical selections in all four rounds. A partial replay regenerated only 240 missing fights and matched the same records. These numbers cover the small cloud replay. [Study 996 schedule](monolith.py) · [Scheduler regression tests](test_elastic.py)

### Overnight monolith

Choose **Overnight monolith** to run [four independent seeds](overnight.py) concurrently in the shared pool. The job takes priority over waiting and paused research. It drains active blocks at eight hours or stops after 64 generations per seed, whichever comes first. The queue then stays stopped. A manual resume after expiry gives the unfinished work a new window. No champion or deployment changes.

The [trainer](monolith.py) verifies Study 020 seed 2 against the archive and measures the identical starting policies at generation zero. All three branches use a single action network including its first decision, the same supplies reward and paired perturbations. Each proposal gets 120 fights, balanced across both seats and levels 22 and 30.

| Branch | Five readiness scenarios | Conventional fights vs frozen incumbent | Starting preference |
| --- | ---: | ---: | --- |
| readiness | 120 | 0 | Learned opener |
| mixed | 60 | 60 | Learned opener |
| mixed-freeze | 60 | 60 | Add 2 to the trainable first-decision weight for freeze spells before generation one |

The first 60 encounters use common starts across all 15 proposals. Each readiness panel is balanced across immediate retreat, delayed reaction, logout, retreat then counterattack and willing combat. The mixed branches share their conventional starts. The freeze weight can change in either direction. The simulator never forces the spell.

Each seed retains all generation winners. Every eight generations, fresh starts measure readiness, matched opponents and direct incumbent duels. The final evaluation uses four times the usual sample. The report indexes the highest observed kill fractions by branch and scenario for review. These exploratory rankings never select the next parent. The full budget is 460,800 training fights plus 52,224 validation fights and 9,216 referee fights. The live meter uses completed worker receipts. The panel meter counts overlapping wall time once.

### Exploration batch

Choose **Batch after overnight** with the overnight job paused at the front of the queue, then resume. One queue transaction adds four linked studies, in order, immediately after that job. The [dispatcher](elastic.py) starts each study after its predecessor finishes, shares the original overnight deadline across all four, and stops before older work. An incomplete study remains paused when the deadline expires. No batch job promotes a challenger, writes the candidate or champion, or changes Frontier.

All [follow-ups](explore.py) use four independent schedules, a learned opener in the same network, and the same validation and referee rules as the overnight study. For each seed, the first three studies start all arms at the generation 64 mixed policy with the higher sum of winning practice rewards over generations 57–64. Ties favor mixed without the initial preference. Only training scores enter that choice. The fourth study continues all three original trajectories.

| Order | Generations per seed | Comparisons | Fights at full budget |
| --- | ---: | --- | ---: |
| Mutation steps | 32 | Original, half-scale twice as often, adaptive | 271,360 |
| Radical mutations | 32 | Original, fourfold jumps, action row resets | 271,360 |
| Opponents | 16 | Incumbent, archived winners, self-play | 145,920 |
| Extension | Up to 128 more | Continue the original three arms until the deadline | Up to 1,024,000 |

Each arm has 600 training fights per generation. The ordinary step compares a parent with four mutations over 120 fights each. The small-step arm runs two consecutive selections of five proposals on 60 fights each. Across those steps all arms have identical starts, with 60 opening encounters and 60 conventional fights per proposal slot. The order of readiness-heavy and combat-heavy halves alternates by generation and seed. This compares the combined effect of step size, update frequency and sample size.

Adaptive steps double both perturbation scales every two consecutive generations that keep the parent, up to 8×. Accepting a mutation restores the original scales. The radical comparison uses a separate control and new seeds. One arm quadruples both scales. The other redraws all 33 coefficients of one or five action rows with mirrored Gaussian values and leaves all other coefficients untouched. Each comparison retains the original parent as an option. Per-step proposal archives and score vectors preserve rejected alternatives for later analysis.

The opponent comparison keeps the conventional training target fixed within each generation. One arm always faces the incumbent, one rotates through earlier Study 025 generation winners, and one plays its own pre-mutation parent. All use the same readiness distribution. Every eight generations and at baseline, paired evaluations use fresh starts against the frozen reference lineup and direct incumbent duels. The final scheduled evaluation uses four times the sample. Every result stays in research for manual review.

The report records first actions, escapes, fights with at least one target freeze, positive non-poison hit damage during recorded target freezes, and wins in fights with a freeze. It reports the net hit damage per simulated second (0.6 seconds per tick) over the measured fights. A kill in a fight with a freeze need not be caused by that freeze. Spell availability is instrumented only for the single-network opener.
