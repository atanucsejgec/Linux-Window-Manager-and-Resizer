#!/usr/bin/env bash
# Build the release files into dist/: a .deb (system-wide) and a .zip (gnome-extensions install).
set -euo pipefail
cd "$(dirname "$0")"
UUID=window-slots@local
NAME=Linux-Window-Manager-and-Resizer
VERSION=$(sed -n 's/.*"version-name": "\([^"]*\)".*/\1/p' "$UUID/metadata.json")
mkdir -p dist
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

PKG=$WORK/pkg
EXT=$PKG/usr/share/gnome-shell/extensions/$UUID
DOC=$PKG/usr/share/doc/gnome-shell-extension-window-slots
mkdir -p "$EXT" "$DOC" "$PKG/DEBIAN"
cp -r "$UUID/." "$EXT/"
rm -f "$EXT/schemas/gschemas.compiled"
glib-compile-schemas --strict "$EXT/schemas"
cp LICENSE "$DOC/copyright"
cat > "$PKG/DEBIAN/control" <<CONTROL
Package: gnome-shell-extension-window-slots
Version: $VERSION
Section: gnome
Priority: optional
Architecture: all
Depends: gnome-shell (>= 50~), gnome-shell (<< 51~)
Recommends: gnome-shell-extension-prefs
Maintainer: Atanu Biswas <154270931+atanucsejgec@users.noreply.github.com>
Homepage: https://github.com/atanucsejgec/Linux-Window-Manager-and-Resizer
Description: Numbered windows and side-by-side layouts for GNOME
 Tag any window with a number from 1 to 9 and jump back to it with Super+N,
 and arrange 2 to 4 windows into one of five shapes with Super+Alt+1 to 5.
CONTROL
find "$PKG" -type d -exec chmod 755 {} +
find "$PKG" -type f -exec chmod 644 {} +
dpkg-deb --root-owner-group --build "$PKG" "dist/$NAME.deb" >/dev/null

python3 -c 'import shutil, sys; shutil.make_archive(sys.argv[1], "zip", sys.argv[2])' "dist/$NAME" "$EXT"
echo "Built version $VERSION:"
ls -l dist
