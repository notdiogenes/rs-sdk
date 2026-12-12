This directory contains the Rust library sources of [rsmod-pathfinder at e405953](https://github.com/MaxBittker/rsmod-pathfinder/tree/e40595327de0b7e4419c23b205fba87e1df20b69). The upstream license is in LICENSE.md.

Two local changes allow the route planner and walker to use independent searches. CollisionFlagMap stores zones in Arc and copies on mutation. The owner of the upstream static map calls shared_snapshot once after loading the world and before accepting queries. The planning thread only accesses its own snapshot and search workspace.
