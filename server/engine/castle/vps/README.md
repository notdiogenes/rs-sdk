# Castle Wars on rs-sdk-lite

The [installer](install.sh) targets the existing [Fleet Desk HTTPS site](../../../../control/install-github-sync.sh). Run once over SSH as the regular user with Bun and sudo. This is a separate checkout pinned at installation time. The Fleet Desk checkout and its sync remain independent.

```sh
git clone --depth 1 -b experiment/castle-wars-minimal https://github.com/notdiogenes/rs-sdk.git ~/rs-castle && bash ~/rs-castle/server/engine/castle/vps/install.sh
```

The installer checks the archive digest and service definition, starts the game, installs a [password-protected route](castle-wars.conf), reloads nginx and checks HTTPS against the local listener with the real hostname. It compares the served cache checksum and JavaScript files with the installed versions. Success prints the browser password once. Use browser username **castle** at [the game URL](https://35-174-14-23.sslip.io/castle-wars/). Inside the game, select **Existing User** with a unique name and a disposable password per player. Anyone with the shared browser password can access a save by name. [Login worker](../../src/server/login/LoginThread.ts)

The [service](rs-castle-wars.service) listens on loopback port 3731 and uses a separate dynamic user, one CPU core of quota, a 640 MiB memory ceiling and a private state directory. The browser login is separate from Fleet Desk. Stop the game with `sudo systemctl stop rs-castle-wars` and inspect it with `sudo journalctl -u rs-castle-wars -n 40`.

## Local verification

On December 23, 2026, nginx 1.26.3 passed its syntax test with the same route using localhost, a local test certificate and a temporary password file. Chromium reached the lobby in two sessions using the unmodified extracted archive. A separate probe intercepting the HTML timed out. The unmodified browser run completed and produced two saves. The [test output](https-check.txt) covers the local reverse proxy and game. The local sandbox could not initialize systemd verification, so the [installer](install.sh) runs that check before changing the VPS. Live installation and public reachability remain unverified.

## Rebuild the archive

After the [build](../build.sh), run this from the generated `castle/out` directory with GNU tar and update the digest in [install.sh](install.sh). This selection excludes player data, databases and keys. Installation copies the existing game configuration files from the same checkout.

```sh
tar -czf ../vps/runtime.tar.gz --sort=name --owner=0 --group=0 --mtime=@0 content engine/{LICENSE,app.js,start.ts,LoginThread.js,OnDemandThread.js,bzip2.wasm,view,client,data/pack,data/raw}
sha256sum ../vps/runtime.tar.gz
```
