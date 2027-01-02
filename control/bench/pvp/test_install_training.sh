#!/usr/bin/env bash
# No sudo, downloads or active systemd manager required.
set -euo pipefail
installer=$(realpath "$(dirname "$0")/../../install-pvp-training.sh")
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
export HOME="$tmp" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL="$tmp/.gitconfig"
export real_python=$(command -v python3)
export PATH="$tmp/bin:$PATH"
mkdir "$tmp/bin"
git init -q -b main "$tmp/upstream"
git config --global user.email "test@example.invalid"
git config --global user.name test
git config --global url."$tmp/upstream".insteadOf https://github.com/notdiogenes/rs-sdk.git
commit() { git -C "$tmp/upstream" commit -q --allow-empty -m "$1"; }
commit first
cat > "$tmp/bin/sudo" <<'EOF'
#!/bin/bash
exit 0
EOF
cat > "$tmp/bin/systemctl" <<'EOF'
#!/bin/bash
echo "$*" >> "$HOME/systemctl.log"
if [[ $2 == start ]]; then exec "$HOME/.local/bin/rs-pvp" sync; fi
EOF
cat > "$tmp/bin/bun" <<'EOF'
#!/bin/bash
case "$1" in
    --version) echo 1.3.14 ;;
    install) [[ $2 == --frozen-lockfile ]] ;;
    run) [[ $2 == build && $BUILD_VERIFY == false && ! -f "$HOME/fail" ]] ;;
    *) exit 1 ;;
esac
EOF
cat > "$tmp/bin/python3" <<'EOF'
#!/bin/bash
if [[ $1 == -c ]]; then
    [[ ${0##*/} == "${COMPATIBLE:-python3}" ]]
    exit
fi
set -eu
echo "${0##*/} $*" >> "$HOME/python.log"
mkdir -p "$3/bin"
if [[ $3 == */bootstrap ]]; then
    cat > "$3/bin/python" <<'PIP'
#!/bin/bash
set -eu
[[ $* == '-m pip install --only-binary=:all: uv==0.13.15' ]]
cat > "$(dirname "$0")/uv" <<'UV'
#!/bin/bash
set -eu
case "$*" in
    "python install --no-bin 3.12")
        mkdir -p "$UV_PYTHON_INSTALL_DIR"
        cp "$(command -v python3)" "$UV_PYTHON_INSTALL_DIR/managed" ;;
    "python find --managed-python --no-project 3.12")
        echo "$UV_PYTHON_INSTALL_DIR/managed" ;;
    *) exit 1 ;;
esac
UV
chmod +x "$(dirname "$0")/uv"
PIP
    chmod +x "$3/bin/python"
    exit
fi
cat > "$3/bin/python" <<'PY'
#!/bin/bash
if [[ $1 == -I && $2 == -B && $3 == */rs-pvp-progress.py ]]; then
    exec "$real_python" "$@"
fi
if [[ $3 == */elastic.py ]]; then echo "study"; exit; fi
if [[ $3 == */run_wilderness.py ]]; then
    if [[ $4 == tune ]]; then echo tune; exit; fi
    echo "wild ${*:4}"
    exit
fi
if [[ $3 == */rs-pvp-pursuit.py ]]; then echo "chase ${*:4}"; exit; fi
if [[ $3 == */rs-pvp-speed.py ]]; then
    echo "${*:4}"
    exit
fi
if [[ $1 == autonomous.py ]]; then echo "$*"; fi
PY
chmod +x "$3/bin/python"
EOF
chmod +x "$tmp/bin/"*
for version in 11 12 13 14; do ln -s python3 "$tmp/bin/python3.$version"; done
cd "$tmp/upstream"
mkdir -p server/{webclient,engine} control/bench/pvp
cp "$installer" control/
cp "$(dirname "$installer")/bench/pvp/"{progress,speed,research,elastic,architecture,learning,continuation,rewards,engagement,monolith,overnight,explore,evolution,opponents,study_queue,run_wilderness,wilderness_capacity,wilderness_speed,wilderness,wilderness_sim,wilderness_combat_referee,wilderness_handoff,rs_pvp_referee,training_lineup,rotation,mechanics}.py control/bench/pvp/
cp "$(dirname "$installer")/bench/pvp/"{mechanics.ts.in,wilderness.ts.in,pursuit_search.py,pursuit_entry.py,search_protocol.py,pursuit_spells.ts.in} control/bench/pvp/
touch server/{webclient,engine}/bun.lock control/bench/pvp/autonomous.py
git add .
commit fixture
cd "$tmp"
bash "$installer"
cli="$HOME/.local/bin/rs-pvp"
data="$HOME/.local/share/rs-pvp"
grep -q 'enable --now rs-pvp-sync.timer' "$HOME/systemctl.log"
first=$(readlink "$data/current")
[[ $("$cli" run --cycles 1) == 'wild run --cycles 1' ]]
[[ $("$cli" tune) == tune ]]
[[ $(stat -c %a "$first/tuning.log") == 600 ]]
grep -q '^Started [0-9]' "$first/tuning.log"
grep -qx 'tune' "$first/tuning.log"
[[ $("$cli" run --auto --cycles 1) == 'wild run --cycles 1' ]]
reject() { if "$@"; then echo "Unexpected success $*" >&2; exit 1; fi; }

reject "$cli" pursuit --cycles 1
commit second
"$cli" sync
[[ $(git -C "$data/main" rev-parse HEAD) == "$(git -C upstream rev-parse HEAD)" ]]
[[ $(readlink "$data/current") == "$first" ]]
touch "$tmp/fail"
reject "$cli" prepare
[[ $(readlink "$data/current") == "$first" ]]
rm "$tmp/fail"
(
    flock 8
    rm "$HOME/.local/bin/rs-pvp-near-misses.py"
    "$cli" update-launcher
    cmp "$HOME/.local/bin/rs_pvp_referee.py" "$data/main/control/bench/pvp/rs_pvp_referee.py"
    cmp "$HOME/.local/bin/rs-pvp-near-misses.py" "$data/main/control/bench/pvp/wilderness_handoff.py"
    report=$("$cli" progress --json)
    grep -q '"cycles": 0' <<<"$report"
    grep -q '"fps_60s": 0.0' <<<"$report"
    "$cli" progress | grep -q '0.00 fights/s over 60s.*0.00 fights/s over 5 min'
    [[ $(readlink "$data/current") == "$first" ]]
    [[ ! -e "$first/src/control/bench/pvp/runs" ]]
    reject "$cli" prepare
    reject "$cli" run
    reject "$cli" tune
    reject "$cli" run --auto
    reject "$cli" pursuit
    reject "$cli" rotate
    reject "$cli" research
    for helper in mechanics.ts.in mechanics.py training_lineup.py rotation.py search_protocol.py pursuit_search.py pursuit_entry.py wilderness_capacity.py run_wilderness.py research.py elastic.py architecture.py learning.py continuation.py rewards.py engagement.py monolith.py overnight.py explore.py evolution.py opponents.py study_queue.py wilderness_speed.py speed.py wilderness.py wilderness_sim.py wilderness_combat_referee.py wilderness.ts.in; do
        cmp "$HOME/.local/bin/$helper" "$data/main/control/bench/pvp/$helper"
    done
    [[ $("$cli" pursuit stop) == 'chase stop' ]]
    cmp "$HOME/.local/bin/pursuit_spells.ts.in" "$data/main/control/bench/pvp/pursuit_spells.ts.in"
    cmp "$HOME/.local/bin/rs-pvp-pursuit.py" "$data/main/control/bench/pvp/wilderness_handoff.py"
    [[ $("$cli" status) == 'autonomous.py status' ]]
    "$cli" stop
    [[ -f "$first/src/control/bench/pvp/runs/rotation.stop" ]]
) 8>"$data/trainer.lock"
echo "{}" > "$first/tuning.json"
reject "$cli" research extra
[[ $("$cli" research) == study ]]
"$cli" stop
[[ -f "$first/src/control/bench/pvp/runs/research/STOP" ]]
[[ $("$cli" research) == study ]]
[[ ! -f "$first/src/control/bench/pvp/runs/research/STOP" ]]
rm "$first/tuning.json"
"$cli" --manual
[[ $(readlink "$data/current") == "$first" ]]
"$cli" prepare
[[ $(readlink "$data/current") != "$first" && -d "$first" ]]
touch "$data/main/untracked"
reject "$cli" sync
rm "$data/main/untracked"
git -C "$data/main" commit -q --allow-empty -m local
reject "$cli" sync
git -C "$data/main" remote set-url origin "$tmp"
reject "$cli" sync
git config --global --add url."$tmp/upstream".insteadOf git@github.com:notdiogenes/rs-sdk.git
mkdir "$tmp/ssh"
HOME="$tmp/ssh" bash "$installer" --manual --ssh
[[ $(git -C "$tmp/ssh/.local/share/rs-pvp/main" config remote.origin.url) == git@github.com:notdiogenes/rs-sdk.git ]]
[[ ! -e "$tmp/ssh/systemctl.log" ]]
mkdir "$tmp/versioned" "$tmp/older"
HOME="$tmp/versioned" COMPATIBLE=python3.12 bash "$installer" --manual
grep -q '^python3.12 -m venv .*/venv$' "$tmp/versioned/python.log"
HOME="$tmp/older" COMPATIBLE=none bash "$installer" --manual
grep -q '^managed -m venv .*/venv$' "$tmp/older/python.log"
# Simulate Oracle Linux images. Git must be installed before the first clone.
real_git=$(command -v git)
export real_git
touch "$tmp/bin/dnf"
chmod +x "$tmp/bin/dnf"
cat > "$tmp/bin/git" <<'GIT'
#!/bin/bash
[[ -f "$HOME/git-installed" ]] || exit 127
exec "$real_git" "$@"
GIT
chmod +x "$tmp/bin/git"
cat > "$tmp/bin/sudo" <<'SUDO'
#!/bin/bash
[[ $* == "dnf install -y "*" git "* ]] || exit 1
echo "$*" >> "$HOME/packages"
touch "$HOME/git-installed"
SUDO
sed 's|source /etc/os-release|source "$HOME/os-release"|' "$installer" > "$tmp/ol.sh"
for version in 8.10 9.8 10.0; do
    host="$tmp/ol-$version"
    mkdir "$host"
    printf 'ID=ol\nVERSION_ID="%s"\n' "$version" > "$host/os-release"
    python_pkg=python3.12
    if [[ $version == 10.0 ]]; then python_pkg=python3; fi
    HOME="$host" COMPATIBLE="$python_pkg" bash "$tmp/ol.sh" --manual
    grep -Fq "git openssh-clients unzip util-linux $python_pkg $python_pkg-pip" "$host/packages"
    grep -Fq "$python_pkg -m venv " "$host/python.log"
done
echo "Training installer tests passed"
