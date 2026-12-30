# Fleet Desk Full Combat in the Duel Arena · #235

**Eight local duels reached knockout. Full Combat won six.** One seed per setup against a fixed attacker tests execution. These results do not estimate a win rate against people or Reversal. [Game results](full-combat/duel-arena.jsonl) · [Simulation](../../../server/engine/test/sim/fleet-full-combat.sim.ts) · [Separate Wilderness study](EFFICIENCY.md)

## Using Full Combat

1. Open the bot's **Browser** window. For a window on an older revision, choose **Return to VPS**, then reopen **Browser**. [Loaded revision](../../fleet-browser-game.js)
2. Turn off autocast. Select **PvP Assistant → Full Combat → Arm** for each duel. Native Auto Retaliate is optional in a duel. Challenge and accept manually. Full Combat uses the Deathmatch policy and the gear and supplies already on the character. [Controls](../../dashboard-browser-api.ts) · [Mode selection](../../fleet-pvp-assistant.ts)
3. One player must open after **FIGHT!**. Two armed assistants will wait. The assistant responds to a new incoming hit, including a zero, with the assigned player visible in the same ring. A cast animation alone cannot start it. [Session](../../../server/engine/tools/lockstep/combat-session.ts) · [Client tests](../../../server/webclient/src/bot/PvpAssistant.test.ts)
4. Click **Stop** or type **stop** as the entire public chat draft without pressing Enter. This ends new requests. Already sent attacks, active prayers, queued movement and native retaliation remain under game control. [Stop handling](../../fleet-pvp-assistant.ts) · [Input loop](../../../server/webclient/src/client/Client.ts)

The controller runs the original Arena decisions on the matching Goondelf kit and applies the trained Deathmatch settings to mixed gear. It can request weapon, body and leg switches, Rapid, dragon dagger specials, prayer, food, movement, Fight and single-target spells including Ice Blitz. It excludes area spells such as Ice Barrage. The activity list records requests and blocked actions. [Model](../../../server/engine/tools/lockstep/full-combat.ts) · [Settings](../../../server/engine/tools/lockstep/efficiency-options.ts) · [Dispatch](../../../server/engine/tools/lockstep/duel-combat.ts)

In the Wilderness, [separate retaliation checks](WILDERNESS.md) apply. In a duel, Full Combat disarms if the bound opponent disappears or changes, the duel ends, a conflicting target or modal appears, or the session loses its connection. Fun weapons duels are unsupported. The game remains responsible for accepting each action. [Controller](../../../server/engine/tools/lockstep/duel-combat.ts) · [Connection handling](../../fleet-pvp-assistant.ts)

## Local results

The [simulation](../../../server/engine/test/sim/fleet-full-combat.sim.ts) runs challenge, acceptance, countdown and combat with no stakes and native retaliation off. Both fighters start with 99 Attack, Strength, Defence and HP. The opener reissues Fight every four ticks. Each defender has two sharks. Damage columns use hit updates. Attack and cast columns count requests. [Recorded rows](full-combat/duel-arena.jsonl)

| Defender | Opener | Result | Ticks | Dealt | Taken | Sharks used | Attacks | Casts |
|---|---|---|---:|---:|---:|---:|---:|---:|
| Bronze dagger and Wind Bolt, no melee, food or prayer | Shortbow | Loss | 125 | 60 | 100 | 0 | 0 | 24 |
| Dragon dagger, no magic, movement, prayer or specials | Scimitar | Win | 73 | 99 | 124 | 2 | 22 | 0 |
| Shortbow, no magic or melee | Shortbow | Win | 106 | 100 | 73 | 2 | 38 | 0 |
| Scimitar, darts and Wind Bolt | Shortbow | Win | 179 | 100 | 125 | 2 | 0 | 40 |
| Ancient staff and Ice Blitz, no melee | Shortbow | Win | 58 | 99 | 23 | 0 | 0 | 10 |
| Dragon dagger, no magic or movement | Scimitar | Win | 47 | 99 | 16 | 0 | 24 | 0 |
| Goondelf | Shortbow | Win | 47 | 99 | 27 | 0 | 12 | 2 |
| Shortbow, no magic | Scimitar | Loss | 136 | 97 | 140 | 2 | 45 | 0 |
| **Total** | | **6 wins** | **771** | **753** | **628** | **8** | **141** | **76** |

The first Assistant request followed the first received hit in every row. Goondelf's kit produced 23 observed weapon changes and two ticks with a body or leg change. The unrestricted hybrid chose Wind Bolt for all 40 offensive requests. The shortbow against the scimitar moved once and lost with 97 damage dealt. [Observations](full-combat/duel-arena.jsonl)

## Verification

The local simulation uses the browser's duel controller with a game adapter that supplies visible observations and calls server handlers. It checks opponent identity, first contact, supply consumption, equipment changes, Rapid, movement, special energy, selected restrictions and the winner screen. The eight rows reproduced byte for byte on replay. [Simulation](../../../server/engine/test/sim/fleet-full-combat.sim.ts) · [Winner and recovery checks](../../../server/engine/test/sim/duelists.ts)

The webclient tests separately check the start signal, Fight and Wind Bolt packets, lost or conflicting targets, the magic tab, collision, interrupted switches and unsent stop. A local Chromium check exercised the controls at 320, 390 and 830 pixels with a simulated client. No live account or VPS duel was used. [Webclient tests](../../../server/webclient/src/bot/PvpAssistant.test.ts) · [Browser bundle test](../../dashboard-browser-runtime.test.ts)

From a checkout with the engine cache built, run the focused checks and compare the JSON lines with the [saved results](full-combat/duel-arena.jsonl).

```sh
bun test control/fleet-pvp-assistant.test.ts control/dashboard-browser-runtime.test.ts
(cd server/webclient && bun test src/bot/PvpAssistant.test.ts)
(cd server/engine && bun test test/full-combat.test.ts test/pvp-duel.test.ts)
(cd server/engine && NODE_ENV=test bun test/sim/fleet-full-combat.sim.ts)
```
