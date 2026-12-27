# Play against the frozen melee bot

Run one private match in the standard browser client. The [launcher](arena.py)
starts a disposable [trimmed world](../../../server/engine/tools/lockstep/manual.ts)
and a separate [Lite opponent](arena-bot.mjs). The engine runs at its
normal 400 ms tick. No Fleet Desk, gateway, account credentials or training
job are needed. The launcher binds only to 127.0.0.1.

## Start locally or on a VPS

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
For a remote host, run this in a **local** terminal, replacing USER and VPS
with your SSH destination. Use the same port on both ends. If you change
8790, also pass that number to the launcher with `--port`.

```sh
ssh -N -L 127.0.0.1:8790:127.0.0.1:8790 USER@VPS
```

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
   does not award a win. A disconnect ends the round separately.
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

The final Chromium run used four fresh pairs under one launcher. Both
fighters passed the starting stats, inventory and equipment checks each
time. The bot averaged 401.24 ms between decisions in the knockout round.

| Browser test | Kit | Bot safety | Recorded result |
| --- | --- | ---: | --- |
| Click south on minimap | Random | 100 | Escaped at tick 2 |
| Close browser tab | Steel | 100 | Player disconnected at tick 1 |
| Leave browser in combat | BIS | 0 | Bot won by KO at tick 178 |
| Rematch after KO and move south | BIS | 50 | Escaped at tick 8 |

The VPS tunnel and remote latency remain untested. The local test used
Bun 1.3.14 and a standard client build with the browser bot SDK disabled.
