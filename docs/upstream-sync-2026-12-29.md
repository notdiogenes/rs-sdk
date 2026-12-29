# December 29 server and SDK sync

This merge brings [upstream through 79e9967c](https://github.com/MaxBittker/rs-sdk/compare/bcd171d8...79e9967c) into the Fleet Desk fork.

## Maps and saved positions

The [server migration](../server/content/scripts/login_logout/world_edition.rs2) moves old Zanaris positions 768 tiles west and 5,120 south. New test saves set world edition 1. Set varp 1004 to 0 only when replaying the migration. The new bank is at (2384, 4458) and the shed lands at (2452, 4472).

The December 29 grid uses the [toolkit builder](https://github.com/TestingPurposes/rs-stun-toolkit/tree/d57e22568948e060e876147d913d0ba5f10c0074/overlay/sdk/navgrid)
with the packed server's `worldmap.jag`, the SDK collision data and the SDK navigation grid’s
[`format.ts`](../sdk/navgrid/format.ts). Regenerate `upper-floor.json` with the toolkit's `extract-upper-floor.ts`
first. For the builder's `upper-air.ts`, import `collisionZones` from `./collision-tables`.
Compress the output with `gzip -n -9`. Run `bun tools/map/ExportNpcSight.ts` from
`server/engine` with `NODE_MEMBERS=true` to update projectile collision. Stage these
inputs before running `bash control/rebuild-planner-data.sh` and staging the generated
data for `bash control/build-native-release.sh`.

The [Fleet Desk map builder](../control/world-map/README.md) uses the merged world cache. The [native Lite catalog](../server/webclient/src/lite/native-catalog.ts) now exports NPC variants and interface models. Regenerate the native cache before running the [replay tests](../server/lite-rust/integration/README.md).

## Local combat tests

Run the following from `server/engine` after packing the game.

```sh
bun run sim --jobs 2 'ancient|barrows|desert-treasure|collision-data'
bun test test/prayer-drain.test.ts test/lockstep.test.ts
```

The [offline entry point](../server/engine/tools/lockstep/engine.ts) supplies deterministic game rolls for the disposable bench. Historical seeds used a different stream. The [prayer drain change](../server/PATCHES.md#L585-L592) also affects comparisons with earlier training runs.
