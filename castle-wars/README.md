# Castle Wars in Fleet Desk

Open **Fleet → Monitor → Castle Wars** on the [authenticated dashboard](https://35-174-14-23.sslip.io/bots). The [public game](https://35-174-14-23.sslip.io/castle-wars/) has no management route. [Web integration](../control/dashboard-web.ts) · [Actions](management.ts) · [Panel](monitor.js)

## Existing VPS setup

After the [main checkout syncs](../control/install-github-sync.sh), run this in SSH as the Fleet Desk service user, including on hosts with an older manager.

```sh
bash ~/rs-sdk-sync/castle-wars/install.sh --shared-bun
```

The [installer](install.sh) checks the installed [Castle Wars unit](rs-castle-wars.service) and release checksum, installs a root-owned [manager](manager.py) and enables a private systemd socket owned by the web service user. It tests that socket and installs the package if the game is stopped. A running game is left alone. No Fleet Desk worker, game server or web proxy restart is required by this installer.

## Shared Bun

The [setup check](shared-bun.sh) finds the executable of the running Fleet Desk web service. A transient systemd service runs Bun under a dynamic user and checks its device and inode before installation. If the probe fails, the existing runtime selection stays in place. The [installer](install.sh) adds only a Castle Wars drop-in at `/etc/systemd/system/rs-castle-wars.service.d/60-fleet-bun.conf`. It mounts the executable read-only at the existing game path. The [game unit](rs-castle-wars.service) keeps its own user, process, resource limits and lifecycle. The original private executable remains on disk. [systemd bind mounts](https://man7.org/linux/man-pages/man5/systemd.exec.5.html)

The selection takes effect on the next game start. If the server is running, use **Restart** when players can disconnect. If it is stopped, use **Start** when ready. Check **Fleet → Monitor → Castle Wars** for **Shared Bun**. The [manager](manager.py) compares the running executables on status requests only. **Separate Bun** means the files differ. If the Fleet Desk executable has been moved or replaced, rerun setup once Fleet Desk is using the new file and restart only Castle Wars. The label is omitted when the check is unavailable. [Monitor](monitor.js)

To revert to the private copy, run the following command and use the same start or restart procedure.

```sh
bash ~/rs-sdk-sync/castle-wars/install.sh --private-bun
```

## Operations

| Control | Behavior |
| --- | --- |
| Start | Starts the installed game when stopped or failed. |
| Stop | Stops the game, including active sessions. Does not change startup at boot. |
| Restart | Requests confirmation before disconnecting current players. |
| Update | Installs the synced release while stopped and leaves the game stopped. |

[Monitor](monitor.js) samples service memory and CPU time every ten seconds while open. CPU is the change in CPU time divided by elapsed time, expressed as a percentage of one core. The first sample has no prior measurement. [Service metrics and action journal](manager.py)

Inspect recent actions on the VPS with `sudo journalctl -u 'rs-sdk-castle@*' -n 40`. For direct emergency shutdown use `sudo systemctl stop rs-castle-wars.service`. [Service unit](rs-castle-wars.service)

## Releases

The initial [package](runtime.tar.gz) and [digest](runtime.sha256) come from the [optimized guest build](https://github.com/notdiogenes/rs-sdk/tree/84f53027e3a78f7c50ae3ed1fed8e10a2c52dd60/server/engine/castle/vps). Keep development on the [experiment branch](https://github.com/notdiogenes/rs-sdk/tree/experiment/castle-wars-minimal/server/engine/castle). Publish the verified package and digest together in this directory on main. The manager stages regular files, retains the installed game configuration and restores the previous directory if the swap fails. Re-run setup after changes to the privileged manager or socket definition. [Update logic](manager.py)

Run the local checks from the repository root.

```sh
bun test castle-wars/management.test.ts
(cd castle-wars && sha256sum -c runtime.sha256 && python3 -B -m unittest -v)
```
