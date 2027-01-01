# In-game Duel Arena and Wilderness recordings

Open a fresh Fleet Desk **Browser** window for the player. Duel recording starts on the local scripted **FIGHT!** update, including manual duels and all PvP Assistant modes. The assistant still needs to be armed separately. The capture remains active after Stop. Look for **In-game duel saved** before leaving. The [private fight history](https://35-174-14-23.sslip.io/bots/activity?view=pvp&op=history) identifies **In-game Duel Arena**, **In-game Wilderness** and **PvP Arena** separately.

Each completed upload goes to a unique file under the dashboard runtime directory in `pvp-fights/duels` or `pvp-fights/wilderness`. Both wins and losses are retained, independently of Arena pruning. There is no automatic expiry for in-game records. Monitor disk usage and back up the exports. The Browser queues finished recordings in IndexedDB and retries every 15 seconds or on reopening the same player in that browser. A closed window cannot retry until reopened. Clearing local site data removes pending uploads. If browser storage is unavailable, keep the window open until saved. The recorder limits each fight to 6,000 observations and 64 manual inputs per frame. Excess events mark a recording incomplete. Upload limits are 2,048,000 compressed bytes and 24 MiB decoded.

## Wilderness

The [Browser recorder](../../duel-capture.ts) binds to one opponent by player slot, name and character instance. A manual attack or supported combat spell can start a recording. An incoming hitmark can start one when the attacker is the only player targeting you or you are facing one another. A fresh hitmark on your own target also qualifies. Extra players facing you no longer split that recording. A hitmark alone cannot identify its source.

Full Combat keeps the confirmed opponent when other players target you. If several players face you at the start, it waits for mutual targeting and a fresh hit or your manual selection. Recording continues after disarming. It ends on a result, disconnect, changed opponent, eight missing updates or eighteen updates without another hitmark. Look for **Wilderness fight saved**.

Open **Target diagnostics** on a new Wilderness entry in Fight History for highlights. The download includes a top-level `diagnostics` array. Each event has a kind, reason, millisecond timestamp (`at`) and zero-based observation tick. A null tick marks one of up to eight events preceding the recording. A slot identifies the watched or selected player. When available, `threats` counts players facing you, `targeting` reports whether the watched opponent is among them and `facing` is your client face value. These signals do not prove which player dealt damage. A watchdog stop includes the measured `gapMs`. A recording boundary and a disarm are separate events. Older uploads may lack diagnostics.

The [server kill message](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_combat.rs2#L232-L250) must name the recorded opponent for a win. A [local death message](../../../server/content/scripts/player/scripts/death.rs2#L36) records a loss. Lost contact alone leaves the result unconfirmed. Interrupted or incomplete fights remain available for review. Each frame includes the active assistant mode and model, plus the selected fight policy where applicable. Frontier Escape records v15. Frontier Deathmatch and Pursuit record v16.5.

Download individual fights or use **Wilderness only** for JSONL. The [private archive](../../duel-archive.ts) marks this source as `in-game-wilderness`, schema 1. The Arena and duel importers skip these records.

## Assistant models

Full Combat records the armed model on every duel frame, including Frontier and historical models. Observe, Defend, Retaliate and manual play use their mode labels. The optional decision text download is independent of automatic fight uploads. The archive accepts numeric version labels such as `v16.4` even when the Browser has a newer model list. When adding a controller, update the Browser selector, `versions` and `browserModels` together. The Browser tests check the labels and submit both outcomes for every controller.

## What the data establishes

- Source `in-game-duel`, schema 1. The private summary includes player and opponent names, date, Browser revision, model, rules, observed frame count, input counts and result. Keep raw exports private. Chat, credentials, unrelated players' names and raw packets are excluded.
- The client observes the marked opponent. It cannot supply their private inventory, clicks, intent, server damage rolls or exact hidden HP. Missing HP is null. The server victory component, opponent resignation text or local death message establishes a client-observed result. Loss of contact alone never labels a win. A local forfeit with no result message, disconnect, timeout, changed opponent, gaps or truncation stays review-only. This is authenticated client telemetry, not authoritative payout verification.
- Each frame is a decoded player update before the assistant acts. It includes positions, levels, carried and worn items, prayers, resources, spellbook, rules, displayed opponent equipment and combat signals. Compare successive hit cycles and values for new hitmarks. Compare subsequent worn slots, inventory, active prayers, animations and energy for observed effects. A sent request alone proves no damage or equipment change.
- The assistant records ordered requests with sent, blocked, skipped or proposed status and the available decision trace. Manual events between observations use compact arrays. Fight carries the slot, cast the slot and spell component, movement the destination and click type, item and inventory the menu action, item, slot and component, and component clicks the button ID. Native retaliation can occur without a click. The last observation precedes the lobby reset.
- Observations and outcomes come from one client. No account changes, weight updates, opponent commands or payouts are performed by the recorder.

## Import

Use **In-game duels only** in history, or pass one or more mixed JSONL downloads. The existing Arena importer skips in-game records. From the repository root, with private paths outside the checkout, run

```sh
python3 control/bench/pvp/duel_fights.py "$WORK/samples.jsonl" "$WORK/fights.jsonl"
```

The importer deduplicates IDs, skips review-only records, validates continuity and keeps each fight together. Each line contains an observation, sent requests, all dispatch statuses, separate manual inputs and a terminal flag. Reward is zero until the last row, then +1 for a win or −1 for a loss from the Browser player's perspective. Adjacent rows of the same fight supply the next observation. Player names, free-text decision logs and final outcome are excluded from observation features. Split evaluation by fight and preferably by opponent before training. This dataset does not automatically retrain or promote a model.

## Local verification

Run the following after installing dependencies and packing the engine. Use a fresh temporary directory for the optional simulation records. The simulation injects the verified result into the recorder. Client tests independently exercise decoded countdown, manual opening, victory and death packets.

```sh
bun test control/duel-capture.test.ts control/dashboard-pvp.test.ts control/dashboard-public-pvp.test.ts control/fleet-pvp-assistant.test.ts control/dashboard-browser-runtime.test.ts
(cd server/webclient && bun test src/bot/PvpAssistant.test.ts)
out=$(mktemp -d)
(cd server/engine && DUEL_CAPTURE_DIR="$out/duels" NODE_ENV=test bun test/sim/fleet-full-combat.sim.ts)
```
