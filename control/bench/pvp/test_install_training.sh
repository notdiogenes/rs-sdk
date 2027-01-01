#!/usr/bin/env bash
# No sudo, downloads or active systemd manager required.
set -euo pipefail
installer=$(realpath "$(dirname "$0")/../../install-pvp-training.sh")
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
export HOME="$tmp" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL="$tmp/.gitconfig"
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
if [[ $1 == -c ]]; then exit 0; fi
set -eu
mkdir -p "$3/bin"
cat > "$3/bin/python" <<'PY'
#!/bin/bash
if [[ $1 == autonomous.py ]]; then echo "$*"; fi
PY
chmod +x "$3/bin/python"
EOF
chmod +x "$tmp/bin/"*
cd "$tmp/upstream"
mkdir -p server/{webclient,engine} control/bench/pvp
touch server/{webclient,engine}/bun.lock control/bench/pvp/autonomous.py
git add .
commit fixture
cd "$tmp"
bash "$installer"
cli="$HOME/.local/bin/rs-pvp"
data="$HOME/.local/share/rs-pvp"
grep -q 'enable --now rs-pvp-sync.timer' "$HOME/systemctl.log"
first=$(readlink "$data/current")
[[ $("$cli" run --cycles 1) == 'autonomous.py run --cycles 1' ]]
reject() { if "$@"; then echo "Unexpected success $*" >&2; exit 1; fi; }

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
    reject "$cli" prepare
    reject "$cli" run
    [[ $("$cli" status) == 'autonomous.py status' ]]
    [[ $("$cli" stop) == 'autonomous.py stop' ]]
) 8>"$data/trainer.lock"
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
echo "Training installer tests passed"
