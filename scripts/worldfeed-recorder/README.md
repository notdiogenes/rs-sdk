# Goondelf Worldfeed recorder

Standalone read-only spectator capture for overnight recording. This is not
a Fleet Desk activity and does not launch or control a game client.

## OCI VPS: one-command install / update

From an existing checkout on the VPS:

```bash
git pull --ff-only
sudo bash scripts/worldfeed-recorder/install.sh
```

Requires Linux with systemd, Python 3.10+ with venv support, and outbound access
to PyPI and the Worldfeed endpoint. If the VPS default Python is older, select
an installed compatible interpreter:

```bash
sudo env PYTHON_BIN=python3.11 bash scripts/worldfeed-recorder/install.sh
```

The installer installs the pinned dependency in an isolated venv under
`/opt/goondelf-recorder/`, enables and restarts only
`goondelf-recorder.service`, and preserves existing captures.
No cron job is needed. The service runs until explicitly stopped and starts
again after reboot. It reconnects with backoff while the endpoint is unavailable.

```bash
sudo systemctl status goondelf-recorder
sudo journalctl -u goondelf-recorder -f
sudo ls -lh /var/lib/goondelf-recorder/
sudo du -sh /var/lib/goondelf-recorder/
```

The first connection and subject slot are printed in the journal, followed by
a status report every minute. An offline target is normal; the recorder keeps
the full roster subscription and resubscribes when the subject appears.

## Authenticated training portal access (existing OCI installation)

Run as the training account (opc), **without** prefixing the command with sudo:

```bash
bash ~/.local/share/rs-pvp/main/scripts/worldfeed-recorder/enable-portal.sh
```

The setup script uses sudo only for the required filesystem ACL and persistent
read-only bind mount. The source directory stays where it is; existing and
future JSONL segments remain in the recorder's own state directory. Only the
named portal user receives access; a root-owned parent directory restricts
traversal. It does not restart the recorder, pause training, copy the captures,
or add public Nginx routes. It updates and briefly restarts the training portal
itself, preserving its existing password and sessions. Then it checks that
unauthenticated requests to both capture endpoints receive HTTP 401.

Sign into the existing training portal and open **Goondelf capture browser**
or navigate to `/captures` while authenticated. The browser shows total on-disk
JSONL byte counts, every hourly segment, page/cursor navigation, exact tick
and record-type filtering, and downloads of the original JSONL files.
Filtering scans a bounded range per request; use Next to continue scanning a
file even if no matching records appear on a page. Live files may grow between
requests; refresh the list for the current byte count. A download is the file
length at opening, and may end with an incomplete row if written concurrently.
For full postprocessing, download the relevant segments. No synthetic
observations are added.

Portal tests: `cd control/bench/pvp/portal && python3 -m unittest -v test_captures`.
They cover the actual HTTP handler's authenticated/unauthenticated routes,
read-only download, bounded pagination, malformed queries and symlink rejection.
The privileged mount and ACL setup needs verification on OCI itself.

## Stop and export

```bash
sudo systemctl stop goondelf-recorder
sudo tar -czf /tmp/goondelf-overnight.tar.gz -C /var/lib/goondelf-recorder .
sudo chown "$(id -u):$(id -g)" /tmp/goondelf-overnight.tar.gz
```

Copy the archive to your workstation with SCP. Use
`sudo systemctl start goondelf-recorder` to resume recording, or
`sudo systemctl disable --now goondelf-recorder` to stop and disable it.
No capture deletion is automatic. Check free space before a long capture.

## Foreground run for development

```bash
cd scripts/worldfeed-recorder
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python recorder.py --output /tmp/goondelf-capture
```

Use Ctrl-C to end the capture. Optional arguments: `--player`,
`--url`, `--size` (default 384), `--recenter` (default 64).

## Data format and coverage

Source: [worldfeed.ts](../../server/engine/src/web/worldfeed.ts).
The recorder subscribes to the v2 Worldfeed at
`wss://rs-sdk.maxbittker.com/worldfeed`. The source sends one area frame per
game tick and a world-wide roster at ten-tick intervals.
It follows the subject using per-tick position updates, with a 384 × 384
tile subscription and a 64-tile recentering threshold. If the subject leaves
the subscribed region, roster updates provide the next known position.
Teleports, feed resets, reconnects, and visibility changes may still leave
gaps. Missing observations are never represented as known actions.

Hourly UTC JSONL segments preserve all inbound feed frames within the
subscription, all outbound messages and local diagnostic markers. Each line
is [UTC timestamp, elapsed monotonic seconds from first area tick of this
connection or null, direction, parsed message]. This mirrors the four-field
December 29 stream format; the local marker types are extended. Connection
boundaries, tick discontinuities, resets, subject slots and visibility
changes are explicitly marked. Elapsed time restarts after reconnect.
An initial feed reset is normal.

The recorder does not invent private inputs, inventory, action labels,
or gaps in historical data. Public text inside the feed is untrusted game
data. Raw captures are not committed to Git.

## Tests

```bash
.venv/bin/python -m unittest -v test_recorder
.venv/bin/python replay_archive.py /path/to/capture1.zip /path/to/capture2.zip
bash -n install.sh
```

The integration test starts a real loopback WebSocket server and exercises
the network client, subscription, raw recording, movement, loss of
visibility, relocation, a skipped tick, reset and reconnection.
Archive replays verify the decoder against original summary counts; archives
are not included in the repo.

Qualification on 2027-01-01 (local environment, not OCI):
- Unit and loopback WebSocket integration tests: 2 passed.
- Archive replay: 1,502 ticks / 1,489 visible; 1,501 ticks / 1,464 visible;
  zero tick discontinuities in both.
- A 22-second local live endpoint run: subject acquired, 384-tile area
  subscribed; 46 consecutive area ticks (621031–621076), zero missing,
  visibility true, clean end marker.
- Installer shell syntax validated. The actual root-level systemd install
  was not executed in the local test environment.

