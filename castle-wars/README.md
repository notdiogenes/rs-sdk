# Castle Wars in Fleet Desk

Open **Fleet → Monitor → Castle Wars** on the [authenticated dashboard](https://35-174-14-23.sslip.io/bots). The [public game](https://35-174-14-23.sslip.io/castle-wars/) has no management route. [Web integration](../control/dashboard-web.ts) · [Actions](management.ts) · [Panel](monitor.js)

## Existing VPS setup

After the [main checkout syncs](../control/install-github-sync.sh), run this once in SSH as the Fleet Desk service user.

```sh
bash ~/rs-sdk-sync/castle-wars/install.sh
```

The [installer](install.sh) checks the installed [Castle Wars unit](rs-castle-wars.service) and release checksum, installs a root-owned [manager](manager.py) and enables a private systemd socket owned by the web service user. It tests that socket and installs the package if the game is stopped. A running game is left alone. No Fleet Desk worker, game server or web proxy restart is required by this installer.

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
