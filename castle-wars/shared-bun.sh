# Sourced by install.sh. The permanent Bun copy remains available for fallback.
fleet_bun_path() {
    local pid exe
    pid=$(systemctl show rs-sdk-public-status.service --property=MainPID --value) || return 1
    [[ $pid =~ ^[1-9][0-9]*$ ]] || return 1
    exe=$(readlink "/proc/$pid/exe") || return 1
    # No unit specifiers, shell syntax, deleted binaries or stale paths.
    [[ $exe =~ ^/[A-Za-z0-9_./+-]+/bun(-[A-Za-z0-9_.-]+)?$ &&
       -f $exe && -x $exe && $exe -ef /proc/$pid/exe ]] || return 1
    printf '%s\n' "$exe"
}

prepare_shared_bun() {
    local dest=$1 output=$2 exe binding identity observed
    exe=$(fleet_bun_path) || {
        echo 'Cannot identify the running Fleet Desk web service Bun executable.' >&2
        return 1
    }
    identity=$(stat -Lc '%d:%i' "$exe") || return 1
    binding="BindReadOnlyPaths=-$exe:$dest"
    # Check the exact file as a transient dynamic user, with the same home
    # restrictions as the game. Do not launch a game or change Fleet Desk.
    observed=$(sudo systemd-run --quiet --wait --pipe --collect \
        -p DynamicUser=yes -p ProtectSystem=strict -p ProtectHome=yes \
        -p NoNewPrivileges=yes -p PrivateTmp=yes -p PrivateDevices=yes \
        -p RestrictAddressFamilies=AF_UNIX -p RuntimeMaxSec=15 -p "$binding" \
        -- "$dest" --no-env-file --no-install -e \
        'const s = require("node:fs").statSync("/proc/self/exe", {bigint: true}); console.log(s.dev + ":" + s.ino)') || return 1
    if [[ $observed != "$identity" || $(fleet_bun_path) != "$exe" ||
          $(stat -Lc '%d:%i' "$exe") != "$identity" ]]; then
        echo 'Bun sharing check failed or Fleet Desk changed during setup.' >&2
        return 1
    fi
    printf '[Service]\n%s\n' "$binding" > "$output"
    echo "Verified Fleet Desk Bun $exe ($identity) in the isolated service."
}
