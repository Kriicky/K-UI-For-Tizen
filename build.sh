#!/usr/bin/env bash
# Build (and optionally install) the K-Root Orbit Tizen widget.
#
#   ./build.sh                  package dist/K-UI.wgt
#   ./build.sh install <TV_IP>  package, install on the TV and launch it
#   ./build.sh run <TV_IP>      launch the already-installed app
#
# Environment:
#   TIZEN_PROFILE  security profile name from Tizen Certificate Manager
#                  (default: the active profile)
#   TIZEN_STUDIO   Tizen Studio install dir (default: ~/tizen-studio)
set -euo pipefail

cd "$(dirname "$0")"
APP_ID="KRootOrbit.Orbit"
FILES=(config.xml index.html style.css config.js script.js icon.png img sfx)

TIZEN_STUDIO="${TIZEN_STUDIO:-$HOME/tizen-studio}"
TIZEN="$(command -v tizen || true)"
[[ -z "$TIZEN" && -x "$TIZEN_STUDIO/tools/ide/bin/tizen" ]] && TIZEN="$TIZEN_STUDIO/tools/ide/bin/tizen"
SDB="$(command -v sdb || true)"
[[ -z "$SDB" && -x "$TIZEN_STUDIO/tools/sdb" ]] && SDB="$TIZEN_STUDIO/tools/sdb"

die() { echo "error: $*" >&2; exit 1; }

package() {
  rm -rf build && mkdir -p build/wgt dist
  cp -r "${FILES[@]}" build/wgt/

  if [[ -z "$TIZEN" ]]; then
    rm -f dist/K-UI-unsigned.wgt   # zip appends to an existing archive
    (cd build/wgt && zip -qr ../../dist/K-UI-unsigned.wgt .)
    echo "Tizen CLI not found: wrote an UNSIGNED dist/K-UI-unsigned.wgt."
    echo "The TV only installs signed packages. Install the Tizen Studio CLI,"
    echo "set up a Tizen certificate profile (see README.md), then run this"
    echo "script again."
    return 1
  fi

  local sign=()
  [[ -n "${TIZEN_PROFILE:-}" ]] && sign=(-s "$TIZEN_PROFILE")
  rm -f dist/K-UI.wgt
  "$TIZEN" package -t wgt "${sign[@]}" -- build/wgt >/dev/null
  local out
  out="$(ls build/wgt/*.wgt 2>/dev/null | head -1)"
  [[ -n "$out" ]] || die "tizen package produced no .wgt (is a certificate profile active?)"
  mv "$out" dist/K-UI.wgt
  echo "Built dist/K-UI.wgt"
}

connect() {
  [[ -n "$SDB" ]] || die "sdb not found"
  local ip="${1:-}"; [[ -n "$ip" ]] || die "usage: $0 install|run <TV_IP>"
  "$SDB" connect "$ip:26101" >/dev/null
  "$SDB" devices | grep -q "$ip" || die "TV at $ip not connected (is Developer Mode on with this PC's IP?)"
  SERIAL="$ip:26101"
}

case "${1:-}" in
  "")
    package ;;
  install)
    connect "${2:-}"
    package
    "$TIZEN" install -s "$SERIAL" -n K-UI.wgt -- "$PWD/dist"
    "$TIZEN" run -s "$SERIAL" -p "$APP_ID"
    ;;
  run)
    connect "${2:-}"
    [[ -n "$TIZEN" ]] || die "Tizen CLI not found"
    "$TIZEN" run -s "$SERIAL" -p "$APP_ID"
    ;;
  *)
    die "unknown command '$1'" ;;
esac
