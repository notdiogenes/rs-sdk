#!/usr/bin/env bash
# Download this file and run it as your regular Linux user.
set -euo pipefail
umask 077

die() { echo "$*" >&2; exit 1; }
usage() {
    cat <<'EOF'
bash install-pvp-training.sh [setup] [--manual] [--ssh]
  Set up an Oracle Linux 8–10, Debian or Ubuntu training host with automatic Python setup.
  --manual skips automatic polling. --ssh uses git@github.com.
rs-pvp sync           Fetch and fast-forward the separate main checkout
rs-pvp prepare        Sync, build and select a pinned training release
rs-pvp check          Simulate a small batch without changing search state
rs-pvp tune           Benchmark scheduler configurations on this release
rs-pvp research       Run the research queue through its last waiting study
rs-pvp rotate         Resume tuned Wilderness under the watchdog lock
rs-pvp run --auto     Resume with the winning profile from tune
rs-pvp run [options]  Train Wilderness [--workers N] [--cycles N]
rs-pvp pursuit status | stop  Inspect or pause pursuit research
rs-pvp portal         Install the training HTTPS portal on Oracle Linux 9
rs-pvp portal password  Change the portal password and invalidate sessions
rs-pvp progress       Show training results and VPS usage [--json | --history]
rs-pvp update-launcher  Install the launcher from the synced main checkout
rs-pvp status | stop  Inspect or stop the selected trainer
EOF
}

if [[ ${1:-} == --manual || ${1:-} == --ssh ]]; then set -- setup "$@"; fi
action=${1:-setup}
if [[ $# -gt 0 ]]; then shift; fi
case "$action" in
    -h|--help|help) usage; exit ;;
    setup|sync|prepare|portal|check|tune|run|research|rotate|pursuit|status|stop|progress|update-launcher) ;;
    *) usage >&2; exit 2 ;;
esac

home="$HOME/.local/share/rs-pvp"
mirror="$home/main"
launcher="$HOME/.local/bin/rs-pvp"
origin=
https=https://github.com/notdiogenes/rs-sdk.git
ssh=git@github.com:notdiogenes/rs-sdk.git
unit=rs-pvp-sync
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1

install_prerequisites() {
    local tool
    if command -v dnf >/dev/null; then
        local major python_pkg=python3.12
        major=$(source /etc/os-release && printf '%s' "${VERSION_ID%%.*}")
        # Oracle Linux 10 ships Python 3.12 as python3.
        if [[ $major == 10 ]]; then python_pkg=python3; fi
        local packages=(ca-certificates git openssh-clients unzip util-linux "$python_pkg" "$python_pkg-pip")
        # Keep an existing curl-minimal installation on cloud images.
        if ! command -v curl >/dev/null; then packages+=(curl); fi
        sudo dnf install -y "${packages[@]}"
        command -v "$python_pkg" >/dev/null || die "DNF did not provide $python_pkg."
    elif command -v apt-get >/dev/null; then
        sudo apt-get update
        sudo apt-get install -y ca-certificates curl git openssh-client python3 python3-venv unzip util-linux
    fi
    for tool in git curl unzip flock; do
        command -v "$tool" >/dev/null || die "Missing $tool. Install it and rerun setup."
    done
}

repo_git() { git -c core.hooksPath=/dev/null -C "$mirror" "$@"; }

pull_main() {
    if [[ ! -e "$mirror" ]]; then
        git -c core.hooksPath=/dev/null clone --single-branch --branch main --no-tags "${origin:-$https}" "$mirror"
    fi
    [[ ! -L "$mirror" && -d "$mirror/.git" && ! -L "$mirror/.git" ]] || die "Unexpected checkout at $mirror"
    local url changes
    url=$(repo_git config --local --get remote.origin.url)
    [[ "$url" == "$https" || "$url" == "$ssh" ]] || die "Unexpected origin at $mirror"
    [[ -z ${origin:-} || "$origin" == "$url" ]] || die "Existing checkout uses a different remote."
    changes=$(repo_git status --porcelain)
    [[ $(repo_git symbolic-ref --short HEAD) == main && -z "$changes" ]] || die "Expected clean main at $mirror"
    repo_git fetch --no-tags origin refs/heads/main
    repo_git merge-base --is-ancestor HEAD FETCH_HEAD || die "Local main has diverged. Inspect $mirror"
    repo_git merge --ff-only FETCH_HEAD
}

activate() {
    local release
    release=$(readlink -e "$1") || die "Run setup first."
    export PATH="$release/bin:$release/venv/bin:$PATH"
    cd "$release/src/control/bench/pvp"
}

check() {
    "$1/venv/bin/python" - <<'PY'
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from autonomous import train, observer, PARENT

fields = observer.fields(4109000000, 1)
blocks = [fields[i] for i in (0, 1, 4)]
with TemporaryDirectory() as tmp, patch.object(train, "OUT", Path(tmp)):
    train.play(blocks, [PARENT])
    rows = train.ledger(blocks, [PARENT], None)
    print("Verified", len(rows[0]), "fights across Arena, Wilderness and Duel.")
PY
}

install_bun() {
    local dest=$1 arch
    local version=1.3.14
    mkdir -p "$dest/bin"
    if [[ $(bun --version 2>/dev/null || true) == "$version" ]]; then
        install -m 0755 "$(command -v bun)" "$dest/bin/bun"
    else
        case $(uname -m) in
            x86_64) arch=x64-baseline ;;
            aarch64) arch=aarch64 ;;
            *) die "Install Bun $version for this architecture first." ;;
        esac
        local name=bun-linux-$arch
        curl -fsSL --retry 3 "https://github.com/oven-sh/bun/releases/download/bun-v$version/$name.zip" -o "$dest/bun.zip"
        unzip -p "$dest/bun.zip" "$name/bun" > "$dest/bin/bun"
        chmod 0755 "$dest/bin/bun"
        rm "$dest/bun.zip"
    fi
    [[ $("$dest/bin/bun" --version) == "$version" ]] || die "Unexpected Bun version."
}

# Use a supported interpreter with venv support, even if python3 is older.
create_venv() {
    local target=$1 candidate managed
    local bootstrap="$home/bootstrap"
    for candidate in python3 python3.12 python3.13 python3.11 python3.14; do
        if command -v "$candidate" >/dev/null &&
            "$candidate" -c 'import ensurepip, sys, venv; sys.exit(not (3, 11) <= sys.version_info[:2] <= (3, 14))' 2>/dev/null; then
            echo "Creating trainer environment with $candidate"
            "$candidate" -m venv "$target"
            return
        fi
    done

    echo "Installing private Python 3.12 for training in $home"
    python3 -m venv "$bootstrap"
    "$bootstrap/bin/python" -m pip install --only-binary=:all: uv==0.13.15
    local uv="$bootstrap/bin/uv"
    export UV_PYTHON_INSTALL_DIR="$home/python"
    "$uv" python install --no-bin 3.12
    managed=$("$uv" python find --managed-python --no-project 3.12)
    "$managed" -m venv "$target"
}

prepare() {
    local rev release dir
    rev=$(repo_git rev-parse HEAD)
    release="$home/releases/$rev"
    if [[ ! -f "$release/ready" ]]; then
        mkdir -p "$release"
        if [[ ! -d "$release/src" ]]; then
            git -c core.hooksPath=/dev/null clone --local --no-checkout "$mirror" "$release/src"
            git -c core.hooksPath=/dev/null -C "$release/src" checkout --detach "$rev"
        fi
        [[ $(git -C "$release/src" rev-parse HEAD) == "$rev" ]] || die "Wrong revision in $release"
        install_bun "$release"
        create_venv "$release/venv"
        "$release/venv/bin/python" -m pip install --only-binary=:all: numpy==2.3.5
        export PATH="$release/bin:$PATH" PUPPETEER_SKIP_DOWNLOAD=true
        for dir in . server/webclient server/engine; do
            (cd "$release/src/$dir" && bun install --frozen-lockfile --ignore-scripts)
        done
        (cd "$release/src/server/engine" && BUILD_VERIFY=false bun run build)
    fi
    activate "$release"
    check "$release"
    touch "$release/ready"
    ln -sfnT "$release" "$home/next"
    mv -Tf "$home/next" "$home/current"
    echo "Selected $release"
}

enable_sync() {
    local units="$HOME/.config/systemd/user"
    mkdir -p "$units"
    cat > "$units/$unit.service" <<'EOF'
[Unit]
Description=Fast-forward the RS SDK training mirror

[Service]
Type=oneshot
Environment=GIT_TERMINAL_PROMPT=0
Environment="GIT_SSH_COMMAND=ssh -o BatchMode=yes"
ExecStart=%h/.local/bin/rs-pvp sync
TimeoutStartSec=4min
EOF
    cat > "$units/$unit.timer" <<'EOF'
[Unit]
Description=Poll RS SDK main every five minutes

[Timer]
OnStartupSec=5min
OnUnitActiveSec=5min

[Install]
WantedBy=timers.target
EOF
    sudo loginctl enable-linger "$(id -un)"
    systemctl --user daemon-reload
    systemctl --user start "$unit.service" || die "Check unattended Git credentials and journalctl --user -u $unit.service"
    systemctl --user enable --now "$unit.timer"
}

# Publish the reader first, then atomically replace the shell entry point.
# The installed helpers live outside the selected release and training directory.
install_launcher() (
    local source=$1 staging
    [[ -f "$0" && -f "$source" ]] || die "Run the installer from a saved file and sync main first."
    staging=$(mktemp -d "$HOME/.local/bin/.rs-pvp.XXXXXXXX")
    trap 'rm -rf -- "$staging"' EXIT
    install -m 0600 "$source" "$staging/rs-pvp-progress.py"
    install -m 0700 "$0" "$staging/rs-pvp"
    install -m 0600 "$(dirname "$source")/speed.py" "$staging/rs-pvp-speed.py"
    install -m 0600 "$(dirname "$source")/wilderness_handoff.py" "$staging/rs-pvp-near-misses.py"
    install -m 0600 "$(dirname "$source")/rs_pvp_referee.py" "$staging/rs_pvp_referee.py"
    install -m 0600 "$(dirname "$source")/wilderness_handoff.py" "$staging/rs-pvp-pursuit.py"
    git -C "$(dirname "$source")" rev-parse --short=12 HEAD > "$staging/rs-pvp-revision"
    install -m 0600 "$(dirname "$source")/pursuit_spells.ts.in" "$staging/pursuit_spells.ts.in"
    for helper in mechanics.ts.in mechanics.py training_lineup.py rotation.py search_protocol.py pursuit_search.py pursuit_entry.py wilderness_capacity.py run_wilderness.py research.py elastic.py architecture.py learning.py continuation.py rewards.py engagement.py monolith.py overnight.py explore.py evolution.py opponents.py study_queue.py wilderness_speed.py speed.py wilderness.py wilderness_sim.py wilderness_combat_referee.py wilderness.ts.in; do
        install -m 0600 "$(dirname "$source")/$helper" "$staging/$helper"
        mv -Tf "$staging/$helper" "$HOME/.local/bin/$helper"
    done
    mv -Tf "$staging/pursuit_spells.ts.in" "$HOME/.local/bin/pursuit_spells.ts.in"
    mv -Tf "$staging/rs-pvp-pursuit.py" "$launcher-pursuit.py"
    mv -Tf "$staging/rs_pvp_referee.py" "$HOME/.local/bin/rs_pvp_referee.py"
    mv -Tf "$staging/rs-pvp-near-misses.py" "$launcher-near-misses.py"
    mv -Tf "$staging/rs-pvp-speed.py" "$launcher-speed.py"
    mv -Tf "$staging/rs-pvp-progress.py" "$launcher-progress.py"
    mv -Tf "$staging/rs-pvp" "$launcher"
    mv -Tf "$staging/rs-pvp-revision" "$launcher-revision"
)

if [[ $action == portal ]]; then
    exec bash "$mirror/control/install-pvp-portal.sh" "$@"
fi

if [[ $action == update-launcher ]]; then
    [[ -x "$launcher" && -L $home/current ]] || die "Run setup first."
    if [[ "$0" -ef "$launcher" ]]; then
        exec bash "$mirror/control/install-pvp-training.sh" update-launcher
    fi
    source_dir=$(dirname "$(realpath "$0")")
    install_launcher "$source_dir/bench/pvp/progress.py"
    echo "Updated the launcher. Run $launcher progress"
    exit
fi

if [[ $action == setup ]]; then
    [[ $EUID != 0 ]] || die "Run as your regular user with sudo."
    manual=false
    for arg in "$@"; do
        case "$arg" in
            --manual) manual=true ;;
            --ssh) origin=$ssh ;;
            *) usage >&2; exit 2 ;;
        esac
    done
    install_prerequisites
    mkdir -p "$home/releases" "$HOME/.local/bin"
elif [[ $action == rotate || $action == research ]]; then
    exec 8>"$home/trainer.lock"
    flock -n 8 || die "A run or build is already active."
    selected=$(readlink -e "$home/current") || die "Run setup first."
    activate "$selected"
    [[ -s "$selected/tuning.json" ]] || die "Run rs-pvp tune first."
    if [[ $action == research ]]; then
        [[ $# == 0 ]] || die "Use the installed research plan."
        mkdir -p runs/research
        rm -f runs/research/STOP
        exec "$selected/venv/bin/python" -I -B "$HOME/.local/bin/elastic.py"
    fi
    rm -f runs/rotation.stop runs/wilderness/STOP
    exec "$selected/venv/bin/python" -I -B "$HOME/.local/bin/run_wilderness.py" run
elif [[ $action == pursuit ]]; then
    cmd=run
    case ${1:-} in
        status|stop) cmd=$1; shift ;;
        *) die "Standalone pursuit retired. Use rs-pvp run." ;;
    esac
    selected=$(readlink -e "$home/current") || die "Run setup first."
    activate "$selected"
    exec "$selected/venv/bin/python" -I -B "$launcher-pursuit.py" "$cmd" "$@"
elif [[ $action == tune || $action == progress || $action == run || $action == status || $action == stop || $action == check ]]; then
    if [[ $action == run || $action == tune ]]; then
        exec 8>"$home/trainer.lock"
        flock -n 8 || die "A run or build is already active."
    fi
    selected=$(readlink -e "$home/current") || die "Run setup first."
    activate "$selected"
    if [[ $action == stop ]]; then
        mkdir -p runs
        touch runs/rotation.stop
        if [[ -d runs/research ]]; then touch runs/research/STOP; fi
        if [[ -d runs/wilderness ]]; then touch runs/wilderness/STOP; fi
        if [[ -d runs/autonomous ]]; then touch runs/autonomous/STOP; fi
        if [[ -d runs/pursuit ]]; then touch runs/pursuit/STOP; fi
        exit
    fi
    if [[ $action == status && -f runs/wilderness/status.json ]]; then
        exec "$selected/venv/bin/python" -I -B "$HOME/.local/bin/wilderness.py" status
    fi
    if [[ $action == run ]]; then
        if [[ ${1:-} == --auto ]]; then shift; fi
        rm -f runs/rotation.stop runs/wilderness/STOP
        exec "$selected/venv/bin/python" -I -B "$HOME/.local/bin/run_wilderness.py" run "$@"
    fi
    if [[ $action == tune ]]; then
        # Mirror one run even for terminal launches without a user journal.
        printf 'Started %s\n' "$(date +%s.%N)" >"$selected/tuning.log"
        exec > >(exec 8>&-; tee -a "$selected/tuning.log") 2>&1
        exec "$selected/venv/bin/python" -I -B "$HOME/.local/bin/run_wilderness.py" "$action" "$@"
    fi
    if [[ $action == progress ]]; then
        exec "$selected/venv/bin/python" -I -B "$launcher-progress.py" "$@"
    fi
    if [[ $action == check ]]; then
        check "$selected"
        exit
    fi
    exec "$selected/venv/bin/python" autonomous.py "$action" "$@"
fi

exec 9>"$home/sync.lock"
flock -w 90 9 || die "Another sync is in progress."
pull_main
if [[ $action == setup ]]; then
    install_launcher "$mirror/control/bench/pvp/progress.py"
fi
if [[ $action == sync ]]; then exit; fi

exec 8>"$home/trainer.lock"
flock -n 8 || die "Stop training before preparing a release."
if [[ $action == setup && -L $home/current ]]; then
    selected=$(readlink -e "$home/current")
    activate "$selected"
    check "$selected"
    echo "Keeping $selected. Use rs-pvp prepare for a new revision."
else
    prepare
fi
exec 9>&-
exec 8>&-
if [[ $action == setup && $manual == false ]]; then
    enable_sync
fi
printf 'Ready. Training has not started.\n  %q status\n  %q run --cycles 1\n  %q stop\n' "$launcher" "$launcher" "$launcher"
