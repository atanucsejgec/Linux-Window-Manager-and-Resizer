#!/usr/bin/env bash
# Install Window Slots for the current user (symlink, so edits apply after re-login).
set -euo pipefail
cd "$(dirname "$0")"
UUID=window-slots@local
glib-compile-schemas "$UUID/schemas"
mkdir -p ~/.local/share/gnome-shell/extensions
ln -sfn "$PWD/$UUID" ~/.local/share/gnome-shell/extensions/$UUID
echo "Installed. Log out and back in, then run: gnome-extensions enable $UUID"
