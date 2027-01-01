#!/bin/sh
# Render the calculator offscreen at the watch size into docs/*.png.
# Host only: uses the software Qt Quick backend and stub qml-asteroid types.
#
# The OS fonts (Noto Sans incl. ExtraCondensed) come from the AsteroidOS
# asteroid-fonts repo. Point CALC_FONT_DIR at a checkout of it; if unset, the
# read-only local download mirror is cloned into a temp dir.
set -eu

BASE=$(cd "$(dirname "$0")/.." && pwd)
REPO=$(cd "$BASE/.." && pwd)
UI=${BOLIDE_UI_DIR:-$REPO/meta-bolide/recipes-bolide/bolide-ui}
MIRROR=$REPO/asteroid/build/downloads/git2/github.com.AsteroidOS.asteroid-fonts.git

TMP=$(mktemp -d "${TMPDIR:-/tmp}/bolide-calc-render.XXXXXX")
trap 'find "$TMP" -depth -delete' EXIT

FONTS=${CALC_FONT_DIR:-}
if [ -z "$FONTS" ]; then
    [ -d "$MIRROR" ] ||
        { echo "set CALC_FONT_DIR to an asteroid-fonts checkout" >&2; exit 1; }
    git clone --quiet "$MIRROR" "$TMP/fonts"
    FONTS=$TMP/fonts
fi

cat > "$TMP/fonts.conf" <<EOF
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>
  <dir>$FONTS</dir>
  <cachedir>$TMP/fc-cache</cachedir>
</fontconfig>
EOF

mkdir -p "$TMP/qml/org/bolide/ui" "$BASE/docs"
cp "$UI"/files/* "$TMP/qml/org/bolide/ui/"
cp -r "$UI/theme" "$TMP/qml/org/bolide/theme"

FONTCONFIG_FILE="$TMP/fonts.conf" \
QT_QPA_PLATFORM=offscreen QT_QUICK_BACKEND=software \
QML2_IMPORT_PATH="$TMP/qml:$UI/tests/mock-qml:$BASE/tests/qml/stubs" \
    qmltestrunner -input "$BASE/tests/qml/tst_screenshots.qml"
ls -l "$BASE"/docs/*.png
