#!/bin/sh
# Host-only test run for bolide-calculator: JS engine (node), a source lint
# for idle work, and the offscreen Qt Quick UI tests. Touches no device.
#
#   tests/run.sh            everything
#   tests/run.sh node       only the node engine tests
#   tests/run.sh qml        only the offscreen QML tests
set -eu

BASE=$(cd "$(dirname "$0")/.." && pwd)
REPO=$(cd "$BASE/.." && pwd)
UI=${BOLIDE_UI_DIR:-$REPO/meta-bolide/recipes-bolide/bolide-ui}
WHAT=${1:-all}

run_node() {
    node --test "$BASE/tests/engine.test.js"
}

# No timers, animations or other idle work in the app, except the single
# hold Timer in CalcKey.qml that only runs while a key is pressed.
run_lint() {
    bad=0
    if grep -nE '^\s*(Timer|[A-Za-z]*Animation|Behavior|Transition|ParticleSystem|Canvas|ShaderEffect|WorkerScript|Connections)\b' \
        "$BASE"/src/*.qml | grep -v 'CalcKey.qml:.*Timer'; then
        echo "lint: forbidden idle-work element in src/*.qml" >&2
        bad=1
    fi
    if [ "$(grep -c '^\s*Timer\b' "$BASE/src/CalcKey.qml")" -ne 1 ]; then
        echo "lint: CalcKey.qml must contain exactly one Timer" >&2
        bad=1
    fi
    if grep -nE 'running:\s*true|Qt\.callLater|setTimeout|setInterval|XMLHttpRequest' \
        "$BASE"/src/*.qml "$BASE"/src/*.js ||
        grep -nE '^[^/]*\beval\(' "$BASE"/src/*.qml "$BASE"/src/*.js; then
        echo "lint: forbidden construct in src" >&2
        bad=1
    fi
    # Legibility rule: no transparency anywhere (alpha hex, opacity, rgba).
    if grep -nE '#[0-9A-Fa-f]{8}\b|\bopacity\b|Qt\.(rgba|alpha|tint)|transparent' \
        "$BASE"/src/*.qml; then
        echo "lint: transparent colour or opacity in src/*.qml" >&2
        bad=1
    fi
    if grep -n 'running:' "$BASE/src/CalcKey.qml" |
        grep -v 'mouse.containsPress'; then
        echo "lint: the hold Timer may only run while a key is pressed" >&2
        bad=1
    fi
    [ "$bad" -eq 0 ] || exit 1
    echo "lint: ok"
}

run_qml() {
    command -v qmltestrunner >/dev/null 2>&1 ||
        { echo "qmltestrunner is required" >&2; exit 1; }
    [ -f "$UI/files/UiScale.qml" ] ||
        { echo "UiScale.qml not found under $UI (set BOLIDE_UI_DIR)" >&2; exit 1; }
    TMP=$(mktemp -d "${TMPDIR:-/tmp}/bolide-calc.XXXXXX")
    trap 'find "$TMP" -depth -delete' EXIT
    # The real, unmodified UI and theme modules and their Nemo mock.
    mkdir -p "$TMP/qml/org/bolide/ui"
    cp "$UI"/files/* "$TMP/qml/org/bolide/ui/"
    cp -r "$UI/theme" "$TMP/qml/org/bolide/theme"
    QT_QPA_PLATFORM=offscreen QT_QUICK_BACKEND=software \
    QML2_IMPORT_PATH="$TMP/qml:$UI/tests/mock-qml:$BASE/tests/qml/stubs" \
        qmltestrunner -input "$BASE/tests/qml/tst_calculator.qml"
}

case "$WHAT" in
    node) run_node ;;
    lint) run_lint ;;
    qml) run_qml ;;
    all) run_node; run_lint; run_qml ;;
    *) echo "usage: $0 [all|node|lint|qml]" >&2; exit 2 ;;
esac
