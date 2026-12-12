#!/bin/sh
# Runs at login (from /etc/xdg/autostart), does its work once per user:
#  - turns on Window Slots
#  - Full Setup only: loads the bottom-bar settings, turns on Dash to Panel, turns off Ubuntu Dock
# A marker file per flavour means your own later changes are never overwritten.
set -u

DATA=${LWMR_DATA_DIR:-/usr/share/linux-window-manager-and-resizer} # override only for testing
STATE="${XDG_CONFIG_HOME:-$HOME/.config}/linux-window-manager-and-resizer"
if [ -f "$DATA/dash-to-panel.ini" ]; then FLAVOUR=full; else FLAVOUR=basic; fi
MARK="$STATE/first-login-$FLAVOUR-done"
[ -e "$MARK" ] && exit 0

# Add/remove one UUID in a gsettings string list (org.gnome.shell enabled-/disabled-extensions).
list_edit() { # key add|remove uuid
    python3 -I - "$1" "$2" "$3" <<'EOF'
import ast, subprocess, sys
key, op, uuid = sys.argv[1:]
raw = subprocess.run(['gsettings', 'get', 'org.gnome.shell', key],
                     capture_output=True, text=True, check=True).stdout.strip()
items = ast.literal_eval(raw.removeprefix('@as ')) if raw else []
if op == 'add' and uuid not in items:
    items.append(uuid)
elif op == 'remove':
    items = [i for i in items if i != uuid]
else:
    sys.exit(0)
subprocess.run(['gsettings', 'set', 'org.gnome.shell', key, str(items)], check=True)
EOF
}

enable() { list_edit disabled-extensions remove "$1" && list_edit enabled-extensions add "$1"; }
disable() { list_edit enabled-extensions remove "$1" && list_edit disabled-extensions add "$1"; }

if [ "$FLAVOUR" = full ]; then
    # Settings first, so the bar comes up already at the bottom.
    dconf load /org/gnome/shell/extensions/dash-to-panel/ < "$DATA/dash-to-panel.ini" || exit 1
    disable ubuntu-dock@ubuntu.com || exit 1
    enable dash-to-panel@jderose9.github.com || exit 1
fi
enable window-slots@local || exit 1

mkdir -p "$STATE" && : > "$MARK"
