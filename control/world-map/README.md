# Fleet Desk world map

[RS World](https://maxbittker.github.io/rs-world/) builds its [world map](https://github.com/MaxBittker/rs-world/blob/55ed3839fbcff385a7dd1df9b306e15fe8333219/src/mapviewer/worker/RenderDataWorker.ts)
from the game cache. The offline [builder](build.mjs) runs the same
[MapImageRenderer.renderMinimapHd](https://github.com/MaxBittker/rs-world/blob/55ed3839fbcff385a7dd1df9b306e15fe8333219/src/rs/map/MapImageRenderer.ts)
with map functions enabled. It keeps the six-tile scene border during rendering
and crops it afterward. It renders each floor separately for Fleet Desk.

The [web handler](../dashboard-web.ts) serves lossless WebP images from this
directory. Each pack starts with a JSON index line followed by images in
index order. An image covers 256 × 256 tiles at four pixels per tile or
1024 × 1024 tiles at one pixel per tile for the overview. The index gives
the southwest tile. Rows run north to south. The [picker](../public-status-controls.js)
uses the same world coordinates for images, clicks and routes.
[Tile validation](../dashboard-travel-map.ts) uses the SDK game files and
navigation grid. The web service needs no external viewer or game feed.

## Rebuild

Use a separate [RS World checkout](https://github.com/MaxBittker/rs-world/tree/55ed3839fbcff385a7dd1df9b306e15fe8333219)
with its dependencies and Sharp installed. The checked-in images were built
with Bun 1.3.5, Sharp 0.35.6 and libwebp 1.6.0. From the SDK root, with the
viewer at `../rs-world`, run the following commands.

```sh
git -C ../rs-world checkout 55ed3839fbcff385a7dd1df9b306e15fe8333219
cache=../rs-world/caches/rs-sdk-289-f6c1bcd38d
mkdir -p "$cache"
for ext in dat idx0 idx1 idx2 idx3 idx4; do
    name=main_file_cache.$ext
    curl -fsSL "https://maxbittker.github.io/rs-world/caches/rs-sdk-289-f6c1bcd38d/$name" -o "$cache/$name"
done
bun control/world-map/build.mjs ../rs-world "$cache"
bun test control/dashboard-travel-runtime.test.ts control/dashboard-revision.test.ts
```

The builder checks the combined digest of all six files before rendering.
For a new [cache release](https://maxbittker.github.io/rs-world/caches/caches.json),
update the cache name, revision and digest together and review the map against
known coordinates before deploying. Commit the generated packs with the change.

See [RS World's license](LICENSE) and the [game content license](../../server/content/LICENSE).
