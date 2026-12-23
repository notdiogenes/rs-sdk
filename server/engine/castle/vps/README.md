# Castle Wars on rs-sdk-lite

The [installer](install.sh) targets the existing [Fleet Desk HTTPS site](../../../../control/install-github-sync.sh). Run once over SSH as the regular user with Bun and sudo. This is a separate checkout pinned at installation time. The Fleet Desk checkout and its sync remain independent.

```sh
git clone --depth 1 -b experiment/castle-wars-minimal https://github.com/notdiogenes/rs-sdk.git ~/rs-castle && bash ~/rs-castle/server/engine/castle/vps/install.sh
```

The installer checks the archive and service definition before starting the game, enabling the [public route](castle-wars.conf) and reloading nginx. It checks anonymous HTTPS responses at the real hostname over loopback and verifies the delivered game files. It stops if it finds an existing installation. After a successful install, open [Castle Wars](https://35-174-14-23.sslip.io/castle-wars/) and click **Play as guest**. There is no browser or game password. Each connection gets a new character. [Guest login](../../src/engine/World.ts)

The [service](rs-castle-wars.service) listens on loopback port 3731 and uses a separate dynamic user, one CPU core of quota, a 640 MiB memory ceiling and a private state directory. The guest server is capped at 16 players. Fleet Desk cookies and authorization headers are stripped by the [proxy](castle-wars.conf). Stop the game with `sudo systemctl stop rs-castle-wars` and inspect it with `sudo journalctl -u rs-castle-wars -n 40`.

## Update the existing installation

From the separate experiment checkout on the VPS, run the [updater](update.sh) when the game is empty.

```sh
cd ~/rs-castle && git pull --ff-only origin experiment/castle-wars-minimal && bash server/engine/castle/vps/update.sh
```

The updater verifies the [archive digest](runtime.sha256) and installed unit and preserves the game configuration. An inactive service stays stopped during both installation and rollback. The next start uses the verified package. An active service restarts only after a check for open game connections. The updater then verifies the running files, cache checksum and public client assets. Failed checks trigger a rollback. [Update procedure](update.sh)

## Local verification

Two Chromium sessions entered the game through nginx 1.26.3 using localhost and a test certificate. One guest name had an existing save and the other had an invalid save. Both files retained their original checksums after logout. [Local HTTPS checks](https-check.txt) · [Gameplay checks](../guest-checks.txt)

The sandbox could not initialize systemd verification. The installer verifies the unit on the VPS before changing services. Live installation and public reachability remain unverified.

## Rebuild the archive

After the [build](../build.sh), run this from the generated `castle/out` directory with GNU tar and update the [digest](runtime.sha256). This selection excludes player data, databases and keys. Installation copies the existing game configuration files from the same checkout.

```sh
tar -czf ../vps/runtime.tar.gz --sort=name --owner=0 --group=0 --mtime=@0 content engine/{LICENSE,app.js,start.ts,bzip2.wasm,view,client,data/pack,data/raw}
(cd ../vps && sha256sum runtime.tar.gz > runtime.sha256)
```
