# Toolkit navigation data

The planner, navigation data, and teleport definitions in this directory are
adapted from [rs-stun-toolkit at 4e40de3](https://github.com/TestingPurposes/rs-stun-toolkit/tree/4e40de3dde02ea625455f36d954293bded63ea36/overlay/sdk/navgrid)
under the included MIT license. The compressed grid contains the upstream
`navgrid.bin` bytes. The planner also reads the SDK's collision data.

The v3 planner runs in a worker so its reachability index and temporary
collision edits stay separate from the shared SDK walker. Fleet Desk calls it
through `BotActions.travelTo`. The SDK can use a planned shortcut on a long
route or consult the toolkit when its existing travel planner finds no route.
The SDK still walks each leg, interacts with live objects and NPCs, and verifies
the landing before continuing. The essence mine continues to use its observed
portal landing flow.

The toolkit data includes both fixed portal sources, generic ladders,
hand-verified portals, gated transports, spellbook and jewellery teleports,
upper-floor geometry, scripted and gated doors, and directed edge evidence.
Equipment, inventory, skills and observed quest-journal entries are read from
the current bot state. Wilderness-only transport edges still require the
toolkit's explicit opt-in. A scattered landing triggers replanning from the
observed tile.
