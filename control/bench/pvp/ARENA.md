# Play against the PvP bot

## Public Arena

The standalone `/pvp` route opens the game screen directly without a Fleet Desk
login when **Fleet controls → Monitor → Public PvP** is On. The page starts or
resumes its independent disposable game world automatically; choose opponents,
safety, depth and Escape or Deathmatch as in Fleet Desk. **Leave arena** stops
only that guest world and does not automatically start another. The Monitor
toggle persists on disk. Turning it Off rejects new guest requests and stops
active guest worlds without removing saved fight records; private play is
independent. Upgrading an already public Arena keeps it On until disabled.
Another browser session has its own world, score, game channels and recorded
fights.

There is no fixed concurrent guest count. The existing 240 MiB admission
and 64 MiB emergency shutdown checks still protect fleet memory. The game
displays the active guest session count above the canvas. Monitor shows the
same count, live guest IP addresses (forwarded by the dedicated Nginx route),
session age, most recent activity and sampled fight details from existing
game state requests. The public aggregate endpoint returns only the count;
the individual records stay behind Fleet Desk authentication. Valid IP address
observations are retained privately alongside guest recordings, and history
shows the most recent address observed by the start of each fight, when available.
Address metadata expires with the session's last retained recording and is not
included in replay downloads or research exports. Starting worlds
reserve another 144 MiB of admission headroom while staging. Guests expire after 90 seconds without
requests or 30 minutes from creation. Guest recordings remain on disk for
authenticated Fleet Desk review; the public route does not expose history,
exports, Fleet Desk controls or private Arena start/stop. Guest fight directories
are separate from private matches and from the temporary game directory.

After the updated web service is running, expose the exact `/pvp` location
once from the sync checkout (works with the split bot runtime):

```sh
bash control/install-public-pvp.sh
```

The installer validates the nginx configuration and checks the signed-out
Arena (or its explicit offline response), authenticated history boundary and
public history denial. It reloads Nginx only; it does not restart the bot runtime. Local test:

```sh
bun test control/dashboard-pvp.test.ts control/dashboard-public-pvp.test.ts
python3 -B control/bench/pvp/fleet_public_smoke.py --capture
```

Original access-boundary qualification, before removing the fixed guest cap
(2026-12-30, Bun 1.3.14):
17 focused Bun tests passed, including the real dashboard router and web-only
revision checks; the two Arena handler modules passed strict TypeScript
checking. The packaged Chromium smoke rendered two independent guest worlds,
rejected a third guest, kept the second world Ready during the first guest's
combat and departure, and saved a 166-tick Bot escaped result. The completed
guest fight was listed and downloaded through authenticated history after
leaving; unauthenticated history and export returned 401. The archive test
also verified guest retention and recovery across a handler restart. The
existing Monitor-popup smoke reached Ready but timed out waiting for capture;
a direct signed-in browser diagnostic then confirmed Fight HTTP 200, combat
recording, a 166-tick Bot escaped result, and saved authenticated history.
The live VPS Nginx route was not changed during this local qualification.

## Fleet Desk on the VPS

Open [Fleet Desk](https://35-174-14-23.sslip.io/bots) and select **Fleet controls → Monitor → PvP arena → Play PvP**.
This opens one game tab and starts the private service if it is stopped.
Choose an opponent, safety, starting location and rules, then click **Fight**.
Combat unlocks after the three-second countdown and fighter checks.
Right-click the opponent to attack.

Change settings during play to prepare the next fight. **Quick restart** ends
the current fight without scoring it. **Rematch** starts the next one with
the same settings, or choose **Fight with new settings** after editing.
**Auto-rematch** leaves the result visible for two seconds before starting
another round while the tab is visible. **Skip rematch countdown** removes
the three-second delay on resets. Both controls start off.

The session counts knockout wins, knockout losses, either player's escapes,
and draws for double knockouts. A shared escape counts once. Disconnects and quick restarts are unscored. [Session counters](../../../server/engine/tools/lockstep/manual.ts)
**Restart world** is for recovery after a disconnect. It clears the score,
restarts the engine and reloads the tab. **Stop arena** shuts down the service.

### Training capture and fight history

The Fleet Desk Browser also saves [in-game Duel Arena fights](DUEL-CAPTURE.md) to this private history. Choose **In-game duels only** for a separate export. The Arena recorder and importer below apply to the standalone arena.

In a newly opened Arena, look for **Training capture ready** below Session score. The label changes to **Recording for training** when combat starts. After a KO, escape or draw, check for **Fight saved**. Quick restarts and disconnects are discarded. **Fight history** opens a private [results page](https://35-174-14-23.sslip.io/bots/activity?view=pvp&op=history) with damage, DPS, accuracy, protection counts, finishing HP and Prayer. Each attack breakdown counts protection by the defender. Download one fight or all retained fights in JSON Lines format. The history stays available after stopping the Arena. [Recorder](../../../server/engine/tools/lockstep/arena-record.ts) · [Dashboard](../../dashboard-pvp.ts)

The signed-in archive is in the dashboard runtime directory under `pvp-fights`. It keeps up to 64 private fights within 32 MiB. Guest sessions write to separate directories under `pvp-fights/guests`; each active writer retains up to 64 fights within 32 MiB, and the completed guest archive is pruned to the same limit when a guest ends or the web service starts. The authenticated history shows the latest 64 private and 64 guest fights and labels guest entries. Capture stops after 750 ticks or 3 MiB per fight. No chat, login data, names or raw network packets are included. Frame zero is the start of combat. Frame t contains observations for the human (0) and bot (1), hitmarks received, and decoded combat inputs processed before frame t+1. A handled input does not guarantee a resolved attack. The roll log records attempts and protection, while DPS uses delivered type-1 hitmarks and 400 ms ticks. An incomplete roll audit leaves a review-only record. [Roll instrumentation](../../../server/engine/tools/lockstep/combat-audit.ts) · [Hitmarks](../../../server/engine/tools/lockstep/pvp.ts)

Keep exports in private scratch storage. From this directory, build a training archive and optionally run the [opponent forecast trainer](opponent.py) in a fresh output directory.

```sh
python3 human_fights.py "$WORK/human.npz" "$WORK/arena-fights.jsonl"
python3 opponent.py "$WORK/forecasts" --human "$WORK/human.npz"
```

The [importer](human_fights.py) deduplicates fight IDs and includes completed Goondelf-kit fights with human inputs and an attack roll. It rebuilds 33 features from the bot's own view. Labels cover human meals, prayer and hitmarks. Retreat intent and dagger specials are masked. Features and targets restart each fight. Human data enters training only. The simulator test panel and deployed weights remain unchanged. The packaged check exercises a quick restart, a KO, shutdown, archive retrieval and duplicate import. [Browser test](fleet_smoke.py)

### Match settings

**Tribrid v15 · Stride · Frontier** opens at level 30 with safety 50. Level 22 is also available. The [Arena launcher](arena.py) and [browser Full Combat](../../../server/webclient/src/bot/stride-stable-candidate.ts) use the same [frozen checkpoint](stride-stable/model.json) for Escape and Deathmatch. Select v14 · Break Contact to play against the previous model. See the [qualification results and release decision](STRIDE-NEXT.md).

**Escape.** Cross the southern boundary or, at levels 22 and 30, hold at least 12 tiles of separation for 11 consecutive ticks after combat lock clears. Renewed combat or a shorter gap resets the count. The playable Arena checks each fighter separately and keeps both connected for rematches. The local Referee also checks that the engine accepts the measured fighter’s logout. [Round rules](../../../server/engine/tools/lockstep/manual.ts) · [Qualification runner](../../../server/engine/tools/lockstep/pvp.ts)

At safety 50, survival earns 0.50 and disengagement earns another 0.50. A fighter who survives a KO receives 0.50 in Escape. An escaping fighter receives 1.00. A death earns zero. Only KO results affect the win and loss counters. For opponents offering other safety settings, the survival weight is safety divided by 100. The remaining weight goes to disengagement. [Score calculation](../../../server/engine/tools/lockstep/arena-rules.ts) · [Fight history](../../dashboard-pvp.ts)

**Deathmatch** ends on knockout. Leaving the ring returns the fighter to their starting position. [Ring rules](../../../server/engine/tools/lockstep/arena-rules.ts)

**Next opponent**, **Current opponent** and **Fight history** use the same [roster](arena-roster.json).
Each fighter has a family, a two-digit version and a codename. **Frontier** marks the current
release, Tribrid v15 · Stride. The marker moves with the release. Recorded opponent IDs
stay the same. Elo depends on the selected rules and safety. The two power ratings below it cover escape and deathmatch
across both starts. Each pool averages 1500. See [tournament results](RATINGS.md)
for the matchup counts. Current opponent shows the active round.

**[Tribrid v15 · Stride](STRIDE-NEXT.md)**, **[Tribrid v14 · Break Contact](ALIGNED-ARENA-REFEREE.md)**, **[Tribrid v13 · Ice Pursuit](ICE-PURSUIT-V13.md)**, **[Tribrid v12 · Barrage Timing](TIMED-CLOSE.md)**, **[Tribrid v11 · Frozen Range](FROZEN-RANGE-V11.md)**, **[Tribrid v10 · Interceptor](INTERCEPTOR-V10.md)** and **Tribrid v09 · Staff Feint** use [Goondelf's observed equipment](ADAPTIVE-SARA.md) on both sides.
Select one of these opponents to unlock Level 22 or choose Level 30. Safety stays at 50 for both Escape and Deathmatch.
The power fields show dashes because the existing ratings cover level 1 and other safety settings.
Against Stride, Break Contact, Ice Pursuit, Barrage Timing and Frozen Range, both fighters switch between an abyssal whip and an Ancient staff. They use Ancient Magicks, identical Ice Barrage rune supplies and two sharks each. See the [equipment replay and Timed qualification](TIMED-V12.md). The other options retain the standard spellbook.
Switch back to Pursuit to use its original equipment and settings.

Opening Rush, Depth Switch, KO Pressure and Pursuit use the same tribrid kit and Entangle runes as Feint Switch.

| Next opponent | What to try |
|---|---|
| **[Tribrid v15 · Stride](STRIDE-NEXT.md)** | Try Escape after making contact, then compare pursuit with Break Contact. |
| **[Tribrid v14 · Break Contact](ALIGNED-ARENA-REFEREE.md)** | Compare the Escape scores at levels 22 and 30. Switch to Deathmatch for KO-only scoring. |
| **[Tribrid v13 · Ice Pursuit](ICE-PURSUIT-V13.md)** | Play Escape against Ice Pursuit. Switch to Deathmatch to face the same behavior as Barrage Timing v12. |
| **[Tribrid v12 · Barrage Timing](TIMED-CLOSE.md)** | Compare Escape against Ice Pursuit and Barrage Timing at the same level. |
| **Tribrid v11 · Frozen Range** | Try protecting against melee during a freeze. Watch when the bot steps out of whip range and when it closes again. |
| **Tribrid v10 · Interceptor** | In Escape, try one two-tile step south, then two southward moves totaling at least three tiles within four ticks. Watch when Interceptor commits to Entangle and closes the gap. |
| **Tribrid v09 · Staff Feint** | Use Charge and Saradomin Strike at range. Watch for a staff display before a whip attack. Test a southward retreat in Escape. |
| **Tribrid v08 · Pursuit** | Choose Level 30, Escape and safety 50. Run south early to trigger [reserved Entangle](PURSUIT-V8.md), or fight first to test the conventional chase. All other settings use Feint Switch. |
| **Tribrid v07 · KO Pressure** | Choose Deathmatch to face [Population Red g2-alt1](BENCHMARK.md#results-at-safety-50), the highest win rate in the v1 Deathmatch field. |
| **Tribrid v06 · Depth Switch** | Try the same opening at both levels. [Depth Blue](DEPTH.md) selects a different learned policy at each location. |
| **Tribrid v05 · Opening Rush** | Choose Level 30 and Escape. [Rush](RUSH-GATE.md) checks your opening on tick 3 and can switch to pressure. It uses Feint Switch in the other settings. |

At safety 50 Opening Rush, Depth Switch and KO Pressure match the [frozen fighters](benchmark-v1/manifest.json).
At safety 0 and 100 these three combine their tactics with the selected safety's eating
and retreat settings. Deathmatch disables retreat. The [release data](arena-releases-model.json)
for those three opponents is generated locally with `python3 arena_releases.py` and checked by
[the Arena tests](test_arena_ratings.py). Pursuit uses the [Feint Switch opening and a visible movement trigger](PURSUIT-V8.md). Its first two net tiles south must occur by tick 10 to reserve the next Entangle. [The release tests](test_pursuit_v8.py) compare all 12 settings. Fleet needs no training libraries.

For **[Tribrid v04 · Feint Switch](FRONTIER.md)**, choose it under **Next opponent**
and start a fight. It opens with Entangle tactics, can switch to Whip Feint
pressure and keeps queued Entangle recovery. Both players receive Entangle
runes. To practice the matchup, keep your whip equipped, select Fire Wave and
click the bot. Try several quick casts, then try alternating with melee.
[Spell data](../../../server/content/scripts/skill_combat/configs/magic/magic_combat_spells.dbrow) · [Timing](../../../server/engine/tools/lockstep/timing.ts)

A [running arena](fleet_launch.py) uses the files copied when it started.
After a sync, finish the current game, close its tab,
choose **Stop private arena**, then **Play PvP** to load the new files.

Choose **Tribrid v03 · Whip Feint** for [whip pressure, dart displays and
Entangle recovery](STYLE.md). Its safety 50 escape policy matches the selected
checkpoint. Other settings use the corresponding safety's base policy and the
selected round rules. Both players receive Entangle runes.

**Tribrid v02 · Entangle** also gives both players Entangle runes.
Select **Model choice** or force a tactic for practice. Forced drills are unrated. **Hug cover** requires
level 30. Select Entangle and click the bot to attempt a freeze.
See the [level 30 checks and safety 50 results](SAFETY50.md) and [original tactics study](FIELD.md).
**Stop arena** ends the match and removes temporary saves and traces.
Closing the game tab leaves the service running. Reopen it and select **Restart world** to reconnect.

Select **Tribrid v01 · Zamorak Flames** for the original safety 50 setup. Both players receive the same
[kit](loadouts.py) including a whip, dragon dagger(p), Zamorak book, cape,
black dragonhide body, dragon platelegs, two sharks, rune darts, Mystic
robes, a Zamorak staff and runes. Both have 99 Ranged and Magic. Cast
Charge once, wear the staff and Mystic robes, select Flames of Zamorak
and click the opponent. Equip darts for ranged. Switch protection
prayers as the opponent changes weapons.

The [tribrid bot](TRIBRID.md) combines learned risk decisions with
rules for choosing combat styles. **Melee v02 · Tick Timing** restores the
[generation-four melee bot](TICK.md) and mixed melee guest. **Melee v01 · BIS Duel** selects the prior approved arena bot with its
original BIS gear on both seats. This choice is specific to the manual arena and leaves the
existing default selection for local and SSH matches intact.

The private [web handler](../../dashboard-pvp.ts) requires the dashboard session. The [public guest handler](../../dashboard-public-pvp.ts) instead admits only guest gameplay operations within that guest session.
It starts a [private local process](fleet_launch.py) only on demand.
A web service restart stops this temporary game. The dashboard sends
game and map data over authenticated HTTP using the existing activity route or the dedicated guest cookie on `/pvp`.
No new public port or separate systemd unit is needed; public access uses the exact Nginx location. After changing engine,
opponent or seeding code, rebuild the engine and standard client below and run
`bash control/bench/pvp/pack-fleet.sh` with Bun 1.3.14 and GNU tar on Linux.
For a controller-only change, use `bash control/bench/pvp/pack-fleet.sh --engine-only` to preserve the published game data and client. Check the package with `python3 control/bench/pvp/fleet_smoke.py --break-contact-only` and repeat with `--capture`. Commit the resulting fleet-pack parts and checksum together. Runtime files
are extracted in a private temporary directory after verification.

## Local launcher

Run one private match in the standard browser client. The [launcher](arena.py)
starts a disposable [trimmed world](../../../server/engine/tools/lockstep/manual.ts)
and a separate [Lite opponent](arena-bot.mjs). The engine runs at its
normal 400 ms tick. No Fleet Desk, gateway, account credentials or training
job are needed. The launcher binds only to 127.0.0.1.

## Start from your computer over SSH

Use the [GitHub sync checkout](../../README.md#optional-fleet-desk-dashboard)
at `~/rs-sdk-sync` on a Linux host with Bash, Git, Bun 1.3.14, Python 3.9+,
flock, tar and sha256sum. Your local computer needs the matching Git
revision, Bash, Git, tar, Bun and SSH with an existing login for that
host. Run this in the local repository, substituting your normal SSH
destination or configured SSH alias.

```sh
bash control/bench/pvp/connect.sh USER@VPS
```

Leave the terminal open. When it prints the address, open
[http://127.0.0.1:8790/](http://127.0.0.1:8790/) in one browser tab.
Click **Fight** after you see **Ready**. Stop the game and tunnel with
Ctrl+C in the terminal. Closing only the browser ends the round.

- [connect.sh](connect.sh) checks for a prepared release. On first use it
  builds game data from your local committed version in a temporary
  directory and streams the pack over SSH. It uses the remote checkout
  for runtime code and verifies the transferred bytes before unpacking.
  Uncommitted changes are excluded. If sync has not reached that revision,
  wait for the sync service before retrying.
- [host.sh](host.sh) installs dependencies from the lockfiles, builds the
  standard client and caches the result under the user's XDG cache
  directory in `rs-sdk-arena`. It runs one foreground arena per user.
  It leaves the sync checkout, fleet services, firewall and Nginx alone.
  The next matching launch skips the build and transfer.
- Both ends use 127.0.0.1 port 8790. Users with local access to that
  interface can operate the match. Use a private machine and leave the
  listener on loopback.
- The shared-host launcher checks Linux MemAvailable before setup and
  play. Below 1,024 MiB it defers the session. This startup check leaves room for other processes
  based on the local samples below. It reserves no memory. If there
  is too little memory, use the local mode below.

## Fleet Arena CPU

[Issue #237](https://github.com/notdiogenes/rs-sdk/issues/237) tracks local measurements and the idle and combat targets. Run the real packaged client against the loopback Fleet Desk server on Linux with Bun 1.3.14, psutil, Python Playwright and Chromium.

```sh
python3 -B control/bench/pvp/fleet_cpu.py --pin --chromium /path/to/chromium
```

The optional `--pin` binds the server tree to two logical CPUs and runs Chromium and the driver on the remaining CPUs. The default 60-second Ready and disconnected windows can be changed with `--idle-seconds`. Run builds, profilers and the memory regression suite separately. The benchmark prints JSON lines and checks the same world, round progression and disconnect. It measures three ten-second fights after countdowns, using quick restarts in the same world. Each complete window must advance at 400 ms per tick within a two-tick allowance. An early KO invalidates that window. The summary weights complete windows by elapsed time. Use `--fights N` to change the default of three. The benchmark allows up to two extra attempts.

Each percentage is the process's user plus system CPU seconds divided by twice the elapsed seconds, multiplied by 100. One busy core measures 50%. The additional cost is the combined dashboard, launcher and engine percentage minus the warm Stopped dashboard baseline. The browser and production bots are outside this measurement. Keep the raw readings when comparing runs on shared hosts. Negative differences can occur when the baseline exceeds a later sample.

The [Fleet clock](../../../server/engine/tools/lockstep/arena-clock.ts) holds the world callback between rounds. Login, Fight and Rematch wake it. A five-second heartbeat keeps a connected client alive and drains ignored inputs. Combat uses the original 400 ms tick. The [launcher](arena.py) sleeps on a pipe until the packaged engine signals readiness, reset or restart. The client requests arena assets on demand and pauses input under the Ready and result overlays. Closing the page requests a channel close. The dashboard still expires abandoned channels.

### Local CPU results on 2026-12-28

Both runs used the nine-opponent package, default tribrid opponent, Chromium and `--pin`. The dashboard baseline was 24 seconds long. Ready started ten seconds after login. Ready and tab-closed windows lasted one minute each. Values after Stopped are additional percentage points over that row's baseline.

| Fights | Stopped CPU | Ready | Combat mean | Combat median | Combat range | Tab closed |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 3 | 0.60% | 1.54 | 13.03 | 6.98 | 6.37–25.75 | 2.40 |
| 9 | 0.89% | 4.19 | 16.56 | 9.91 | 4.86–38.60 | 5.47 |

The two runs missed the 1-point idle and sub-10-point mean combat targets. Seven of twelve combat windows were below 10 points. All twelve passed the cadence check, and the launcher recorded zero additional CPU ticks throughout the measured Ready, combat and closed intervals. These local samples cannot establish performance on the VPS.

## Fleet arena memory

The Monitor toggle checks for 240 MiB available at startup and stops this
arena if Linux MemAvailable falls below 64 MiB during its two-second checks.
The game tab displays the shutdown reason and stops polling when the
service stops. Close that tab before opening another match from Monitor.
These thresholds are operating margins. The separate SSH launcher retains its
original threshold.

The Fleet build uses the [Castle Wars guest optimizations](https://github.com/notdiogenes/rs-sdk/blob/84f53027e3a78f7c50ae3ed1fed8e10a2c52dd60/server/engine/castle/LOCAL-PERF.md).
The packaged engine uses Bun's default heap and JIT settings. It
maps the private script archive, reads a frame delay table and discards
served assets from the in-process cache. The opponent uses the same
[observations and input packets](../../../server/engine/tools/lockstep/duel-client.ts)
as the direct benchmark. Only the human needs a network connection.
The [launcher](arena.py) seeds both seats at both locations before the
world starts. A rematch reloads pristine saves, rebuilds the decision
state and retires temporary round data after the next handoff.
The standalone and SSH launchers still use Lite.

### Measuring a packaged session

From the checkout root on Linux, use Bun 1.3.14 and Python with
Playwright, Chromium and psutil installed. Pass `--chromium PATH` for a
custom Chromium binary.

```sh
python3 -B control/bench/pvp/fleet_smoke.py --count 3 --switches 120 --memory-log /tmp/arena.jsonl
```

The [browser check](fleet_smoke.py) exercises three manual rematches, an
automatic rematch, a change to Feint Switch, a KO and another rematch. It then
cycles through the ten rated opponents, three safety levels, two locations and
both rule sets before explicit recovery and shutdown. It checks each
new round ID, world, score and selected settings. Click timings end at
the first countdown frame.

The [sampler](fleet_memory.py) reads Linux smaps_rollup for the loopback
dashboard and its descendants with a 120 ms pause between samples. It
subtracts the median prelaunch dashboard reading from each summed sample.
Pss_Anon measures anonymous memory. RSS also counts file-backed mappings
and can count shared pages multiple times. Chromium runs separately and
is excluded. Sampling can miss brief spikes. The test runs the Arena
without the 15 production bots.

### CPU-optimized package on 2026-12-28

The nine-opponent test used `--count 3 --switches 9` and collected 479 live
samples. Added Pss_Anon measured 136.1 MiB at the median with the engine
running and peaked at 169.4 MiB during world recovery. At the peak the
engine used 140.0 MiB, the launcher 15.7 MiB and the dashboard 13.7 MiB
above its baseline. At exactly 240 MiB available before launch, that peak
would leave only 6.6 MiB above the 64 MiB stop threshold if other usage
stayed constant. The admission check does not reserve memory.

The three manual escape rematches reached the countdown after 152, 61
and 51 ms. The same run passed automatic rematch, Feint Switch deathmatch,
post-KO rematch, all nine opponent switches, restart with a zeroed score
and Stop. The earlier 72-switch measurements below used the small heap
with JIT disabled and a different workload. See [#237](https://github.com/notdiogenes/rs-sdk/issues/237)
for CPU measurements and test limitations.

### Earlier memory comparison on 2026-12-28

One completed run per package used the same workload above. Both retained
the same world across 79 fight starts, then reset the score on explicit
world restart and stopped. The 72 settings switches are short starts.
Only the Feint Switch deathmatch runs to KO. These figures include launch and
recovery for peaks. Medians use samples with the engine present.

| Added memory in MiB | [Original](https://github.com/notdiogenes/rs-sdk/commit/6315b5334c95451950be047179f73586ea1af7ea) | In-process opponent |
| --- | ---: | ---: |
| Median Pss_Anon | 185.8 | 107.5 |
| Peak Pss_Anon | 218.7 | 113.1 |
| Peak PSS | 243.2 | 141.8 |
| Peak RSS | 337.3 | 175.6 |

The original peak in anonymous memory included both Lite and a seeding
process. Neither ran alongside the engine in the revised samples. Median
added dashboard Pss_Anon fell from 32.7 to 7.1 MiB. The [handler](../../dashboard-pvp.ts)
reclaims buffers between rounds and below 96 MiB available, at most once
every 20 seconds during play. The emergency stop still takes precedence.
At the first and last fight starts the revised package added 107.9 and
107.0 MiB of anonymous memory (median within 600 ms of the fight event).

| Click to countdown in ms | Original | In-process opponent |
| --- | ---: | ---: |
| Escape rematches | 89, 186, 211 | 156, 133, 155 |
| Change to Feint Switch | 199 | 126 |
| Post-KO rematch | 98 | 493 |

The small timing sample includes a slower post-KO rematch. The original
run recovered from a transient state response error. The revised run
logged transient HTTP errors only after the explicit world restart began.
An earlier baseline attempt stopped at a 503 after the KO rematch and an
intermediate build timed out waiting for a KO. The table uses completed runs.

The original 240 MiB launch requirement budgeted 144 MiB for the Arena, 32 MiB for
variation and the existing 64 MiB reserve. Starting with 244 MiB available,
subtracting the sampled peak Pss_Anon leaves about 131 MiB. This estimate
holds other workloads constant. File cache, kernel allocations, temporary
storage and changes in fleet usage can affect actual Linux MemAvailable.
A local browser run cannot establish capacity with 15 live bots.

### Earlier Lite build

One local 400 ms run on 2026-12-27 sampled Linux VmRSS at roughly 100 ms
intervals for 20 seconds after five seconds at Ready (182 samples).
The server averaged 142.97 MiB, the Lite opponent 67.66 MiB and the
Python launcher 19.99 MiB. Castle Wars recorded 139.43 MiB for its server
alone in a two-guest lobby. Both measurements exclude browser memory.
These are separate runs with different clients. RSS can count shared pages
more than once. Across launch, Ready and a nine-tick escape, sampled
combined Pss_Anon peaked at about 172 MiB (each process rounded down to
whole MiB before summing). A separate short escape run reached 177 MiB.
These samples exclude Fleet Desk itself and do not bound sustained combat.

## Start entirely locally

Use a dedicated checkout on the machine that will host the match. Select
the arena commit linked in [issue 235](https://github.com/notdiogenes/rs-sdk/issues/235)
and run the following from the repository root with Bun 1.3.14 and Python
3.9 or later. Use the [local build setup](../../../docs/agents/quest-development.md#bring-up-a-playable-local-account)
if you need a fresh pack.

```sh
set -e
bun install --frozen-lockfile
(cd server/engine && bun install --frozen-lockfile && BUILD_VERIFY=false bun run build)
(cd server/webclient && bun install --frozen-lockfile && BUILD_MODE=standard bun run build:dev)
python3 control/bench/pvp/arena.py --group bis --safety 50
```

For subsequent sessions use just the Python command. Leave it running.
Open [http://127.0.0.1:8790/](http://127.0.0.1:8790/) in one browser tab.
Use the numeric loopback address shown. The arena checks the host and
origin. Keep the listener private. Anyone on that loopback interface can
operate the match.

## Play a round

1. Wait for **Ready**, then click **Fight**. Your character starts west
   of the bot, three tiles apart. Right-click the opponent and select
   Attack. Use inventory and prayers through the usual client controls.
2. Both fighters start at 99 Attack, Strength, Defence and HP, with 70
   Prayer, two sharks and the selected gear. Knockout ends the round.
   Either fighter can run south below world Z 3520 to escape. An exit
   does not award a win. If still in combat, keep moving south until
   the arena confirms the crossing. A disconnect ends the round separately.
3. Select the next equipment group and bot safety, then click **Rematch**
   or **Fight with new settings**. **Quick restart** also works in combat.
   The [launcher](arena.py) prepares pristine saves and a fresh policy.
   At the next available tick the [engine](../../../server/engine/tools/lockstep/manual.ts)
   replaces the fighters while keeping the same slots, sockets and world.
   The [bot](arena-bot.mjs) resets its decision state and verifies its kit.
   The countdown overlaps preparation. If preparation runs longer, combat
   stays locked until the fighters and bot are ready.
4. Stop with Ctrl+C. The launcher removes the disposable saves and keeps
   private records in the temporary directory printed at start. Engine and bot
   logs stay in the first round directory. Each round has a manifest, referee events and, once
   fighting, Lite observations and actions. Keep those records local.
   A different folder is created on each launcher run.

## Promoted policies

The [arena selector](arena_model.py) reads the approved policies once per
launcher session. Restart the launcher after updating the checkout. The
private round manifest stores the source, generation and exact policy.
The [Lite bot](arena-bot.mjs) reads that copy on each fresh round.

| Loadout | 0 · Aggressive | 50 · Balanced | 100 · Conservative |
| --- | --- | --- | --- |
| Steel | Tempo | Tempo | Cover |
| BIS | Tempo | Tempo | Cover |
| Random gear | Tempo | Balance | Cover |

[Tempo](tempo-model.json) is the first [0 and 50 challenger](TEMPO.md).
[Balance](balance-model.json) is the second safety-50 selection for random
gear. [Cover](cover-model.json) supplies all [safety-100 selections](SAFETY.md).
The BIS plan at 100 was unchanged. The former random-100 fallback has been
replaced. The [former model](league-model.json) stays frozen for replay.

The challengers use [Monte Carlo reinforcement learning](mobile.py) to
select from a fixed set of tactics and learn retreat choices. A shared
[controller](../../../server/engine/tools/lockstep/tactics.ts) turns those
choices into game actions. The earlier studies used scripted opponents,
prior learned policies, and a scripted baseline. The bot uses this round's
opponent name and [visible Lite inputs](lite-policy.mjs). There is no
training during a player match.

## Learned opponents

[Local BIS safety-50 comparison](arena_league.py), 2026-12-27. Each policy
played the same five distinct learned opponents on seeds 1100001–1100128
in both seats. The pool contains the former three safety settings and the
promoted 0 and 50, including mirror matches. The unchanged 100 appears once.

| BIS 50 policy | Wins / 1,280 | Survived / 1,280 |
| --- | ---: | ---: |
| Promoted RL | 262 | 1,220 |
| Former RL | 216 | 1,203 |
| Script | 155 | 1,132 |

The [paired results](arena-league.json) give a +3.59 percentage point
win change versus the former RL policy (95% seed bootstrap +0.94 to
+6.41). The survival change was +1.33 points (−0.86 to +3.44).
Against safety 100, the opponent exited first in 192 fights and the
promoted bot in 64. No knockouts occurred. These are simulator results.

## Verify the release

With the [local setup](README.md#reproduce), run from the repository root.
Use a fresh output directory and add `--case bis-50` to replay one case.

```sh
set -e
out=$(mktemp -d)
b=control/bench/pvp
export RS_BENCH_LITE_CACHE_DIR="$out/cache"
python3 "$b/arena_model.py" "$out/replay"
python3 "$b/arena_league.py" "$out/league"
cmp "$b/arena-league.json" "$out/league/arena-league.json"
python3 -m unittest discover -s "$b"
```

On 2026-12-27 both Lite worlds matched the direct simulator over 2,371
frames. Seeds 841–849 covered all nine slots with the promoted bot in
the browser opponent's seat. Seed 850 covered the steel response to a
whip. The first BIS-50 session stalled during login. A fresh replay on the
same seed completed all 234 frames.

## Browser check

The optional [smoke test](arena_smoke.py) requires Python Playwright and
Chromium on the **test machine** only. Run it after the build, with the
launcher stopped or a different port. Use `--chromium /path/to/chromium`
to supply an installed executable.

```sh
python3 control/bench/pvp/arena_smoke.py --port 8791
```

The smoke test controls the standard browser via clicks. It tries a minimap
escape, closes a tab in combat, lets a duel play out and starts a further
match. It checks both starting saves and the Lite action log. Combat rolls
vary. A real opponent can respond differently. This is a local integration
test and supplies no win-rate estimate against humans.

### Persistent world benchmark on 2026-12-28

Run `python3 control/bench/pvp/fleet_smoke.py --chromium /path/to/chromium`
to exercise the packaged service through the real Monitor controls and HTTP
bridge on loopback. The test supplies a local dashboard session. Only the
initial launch and explicit recovery should load a world.

Six local Chromium rematches after escaping at Level 1 against Tribrid Classic
at safety 50 used one world and one tab. Times in milliseconds follow the
order of play. The first timing column measures from the click event to the first
animation frame displaying the server-acknowledged countdown. The two server
intervals start at request acceptance, calculated from the countdown deadline.
The three-second countdown overlaps fighter preparation.

| Rematch | Click to countdown | Both fighters verified | Combat unlocked |
| ---: | ---: | ---: | ---: |
| 1 | 205 | 383 | 3374 |
| 2 | 235 | 439 | 3112 |
| 3 | 362 | 546 | 3204 |
| 4 | 273 | 270 | 3133 |
| 5 | 126 | 599 | 3225 |
| 6 | 815 | 719 | 3273 |
| Median | 254 | 492.5 | 3214.5 |

The same local run also recorded an automatic rematch after escape seven,
a 38 ms quick restart into Feint Switch at Level 30 in Deathmatch, and a 6,151 ms
click-to-countdown delay after a KO at tick 113. That last rematch verified
both fighters 1,373 ms after server acceptance and unlocked combat after
3,304 ms. The browser delay exceeded the one-second target. The run ended
with one loss, seven escapes and a successful recovery and shutdown.
A fresh browser run with `--count 1` measured 276 ms after escape,
438 ms on the switch to Feint Switch and 336 ms after KO. The long KO delay
did not repeat. These samples exclude initial startup, full recovery and VPS latency.

### Local results on 2026-12-27

The promoted release completed five local Chromium rounds. Random 100
escaped at tick 2, steel 100 disconnected at tick 1, BIS 0 won by KO at
tick 151, and the player escaped BIS 50 at tick 8 and random 50 at tick 4.
The test checked each round's policy against the release and both fighter
saves. The BIS-50 bot attacked on the first decision.

The initial four-round Chromium run used four fresh pairs under one launcher. Both
fighters passed the starting stats, inventory and equipment checks each
time. The bot averaged 401.24 ms between decisions in the knockout round.

| Browser test | Kit | Bot safety | Recorded result |
| --- | --- | ---: | --- |
| Click south on minimap | Random | 100 | Escaped at tick 2 |
| Close browser tab | Steel | 100 | Player disconnected at tick 1 |
| Leave browser in combat | BIS | 0 | Bot won by KO at tick 178 |
| Rematch after KO and move south | BIS | 50 | Escaped at tick 8 |

The local test used
Bun 1.3.14 and a standard client build with the browser bot SDK disabled.

### Hosting measurements and checks

On 2026-12-27 the first local game pack reached 1,661,224 KiB maximum
child RSS. That is why the SSH launcher builds it on the player's machine.
The local Chromium sample below sums Linux RSS for the launcher, engine
and Lite process every 200 ms, excluding the browser. Shared pages can
appear more than once. These samples are neither a reservation nor a
VPS measurement.

| Local cold start | Indexed map squares | Entries | Sampled peak |
| --- | ---: | ---: | ---: |
| Full Lite index | 542 | 1,848,289 | 699 MiB |
| Arena Lite index | 2 | 6,650 | 609 MiB |

Run `bun control/bench/pvp/check-map.mjs` after packing to compare terrain
flags and four object layers for all 81,920 tile and level combinations.
The level 30 route uses five squares (48,54 through 48,58) with 11,181 entries.
The edge start still uses the two-square index measured above.
The check covers a fresh index and a disk cache reload. Normal Lite sessions
continue to use the full index. The arena requires both map metadata CSVs
in addition to the packed maps.

A local stand-in for the SSH transport exercised the cold and cached
commands. The Chromium player escaped at tick 7 and tick 8 respectively.
A second launch was blocked while the first held the lock. Hangup stopped
the processes and removed both saves. These checks do not verify remote
SSH access, available host memory or latency.

With the two-square index, a repeat of the four-round browser test
recorded a random escape at tick 2, a steel disconnect at tick 1, a BIS
knockout at tick 128 and a BIS rematch escape at tick 8. The focused
suites passed 37 Bun tests and 21 Python tests. The webclient typecheck
still reports its existing BodyInit error in crc-redeploy.test.ts at line 82.
