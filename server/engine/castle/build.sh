#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
(
    cd ../webclient
    bun install --frozen-lockfile
    CASTLE_ONLY=true bun run build
)
bun install --frozen-lockfile
BUILD_VERIFY=false bun run build
bun castle/build.ts
(cd castle/out/engine && CASTLE_ONLY=true GE_ENABLED=false bun ../../../test/fixtures/castlewars-end-death.ts)
