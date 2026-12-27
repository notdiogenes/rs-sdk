# Play against the frozen melee bot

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
   Prayer, two sharks and a two-handed switch. Knockout ends the round.
   Either fighter can run south below world Z 3520 to escape. An exit
   does not award a win. If still in combat, keep moving south until
   the arena confirms the crossing. A disconnect ends the round separately.
3. Select the next equipment group and bot safety, then click **Rematch**.
   **New round** also lets you abandon the active round. The server
   restarts, the page reloads and the launcher creates fresh characters
   and a fresh policy instance. If you closed the tab, reopen the same
   address and click **Rematch**.
4. Stop with Ctrl+C. The launcher removes the disposable saves and keeps
   private records in the temporary directory printed at start. Each
   round has a manifest, engine and bot logs, referee events and, once
   fighting, Lite observations and actions. Keep those records local.
   A different folder is created on each launcher run.

The settings are the [frozen selections](league-model.json). Choose
`low` for steel, `bis` for the whip and granite maul preset, or `random`
for independently sampled kits. Safety 0 takes the most risk, 50 is
balanced and 100 prioritizes survival. The interface labels the fixed
fallback for random gear at 100. See [evaluation and limitations](LOADOUTS.md).
The bot uses the opponent name from this round and the shared
[Lite policy inputs and actions](lite-policy.mjs). It does not train on
your matches.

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

### Local results on 2026-12-27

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
flags and four object layers for all 32,768 tile and level combinations.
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
