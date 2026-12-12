#!/usr/bin/env bash
# Build the release files into dist/:
#   Linux-Window-Manager-and-Resizer.deb             the extension (turns itself on at next login)
#   Linux-Window-Manager-and-Resizer-Full-Setup.deb  the extension + Dash to Panel bottom bar with saved settings
#   Linux-Window-Manager-and-Resizer.zip             the extension, for `gnome-extensions install`
set -euo pipefail
cd "$(dirname "$0")"
UUID=window-slots@local
NAME=Linux-Window-Manager-and-Resizer
VERSION=$(sed -n 's/.*"version-name": "\([^"]*\)".*/\1/p' "$UUID/metadata.json")
DATA_DIR=usr/share/linux-window-manager-and-resizer

# Dash to Panel (GPL-2.0-or-later, https://github.com/home-sweet-gnome/dash-to-panel): the official
# release file, pinned by checksum. It goes only into the Full Setup .deb, never into this repo.
DTP_UUID=dash-to-panel@jderose9.github.com
DTP_VERSION=74
DTP_URL=https://github.com/home-sweet-gnome/dash-to-panel/releases/download/v$DTP_VERSION/${DTP_UUID}_v$DTP_VERSION.zip
DTP_SHA256=a4344e3143b37aafd1dff71d2daec30a953f55a44fd606e3fe10d46ee1c1582a

mkdir -p dist dist/cache
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

DTP_ZIP=dist/cache/${DTP_UUID}_v$DTP_VERSION.zip
if ! echo "$DTP_SHA256  $DTP_ZIP" | sha256sum -c --status >/dev/null 2>&1; then
    curl -fsSL --retry 5 --retry-all-errors -o "$DTP_ZIP" "$DTP_URL"
    echo "$DTP_SHA256  $DTP_ZIP" | sha256sum -c --quiet
fi

# Files both packages share.
stage_common() { # root
    local root=$1 ext=$1/usr/share/gnome-shell/extensions/$UUID
    mkdir -p "$ext" "$root/usr/share/doc/$2" \
        "$root/usr/libexec/linux-window-manager-and-resizer" "$root/etc/xdg/autostart" "$root/DEBIAN"
    cp -r "$UUID/." "$ext/"
    rm -f "$ext/schemas/gschemas.compiled"
    glib-compile-schemas --strict "$ext/schemas"
    cp LICENSE "$root/usr/share/doc/$2/copyright"
    install -m 755 setup/first-login.sh "$root/usr/libexec/linux-window-manager-and-resizer/first-login"
    cp setup/linux-window-manager-and-resizer.desktop "$root/etc/xdg/autostart/"
}

control() { # package description-line conflicts depends extra-text
    cat <<CONTROL
Package: $1
Version: $VERSION
Section: gnome
Priority: optional
Architecture: all
Depends: gnome-shell (>= 50~), gnome-shell (<< 51~), python3, dconf-cli$4
Recommends: gnome-shell-extension-prefs
Conflicts: $3
Replaces: $3
Maintainer: Atanu Biswas <154270931+atanucsejgec@users.noreply.github.com>
Homepage: https://github.com/atanucsejgec/Linux-Window-Manager-and-Resizer
Description: $2
 Tag any window with a number from 1 to 9 and jump back to it with Super+N,
 arrange 2 to 4 windows into one of five shapes with Super+Alt+1 to 5 or from a
 panel on the window's top-right corner, and resize side-by-side windows together.
 It turns itself on at the first login after installing.$5
CONTROL
}

build_deb() { # root out-file
    find "$1" -type d -exec chmod 755 {} +
    find "$1" -type f -exec chmod 644 {} +
    chmod 755 "$1/usr/libexec/linux-window-manager-and-resizer/first-login"
    for f in postinst postrm; do [ -f "$1/DEBIAN/$f" ] && chmod 755 "$1/DEBIAN/$f"; done
    dpkg-deb --root-owner-group --build "$1" "$2" >/dev/null
}

# 1. Extension only.
BASIC=gnome-shell-extension-window-slots
FULL=linux-window-manager-and-resizer-full-setup
R=$WORK/basic
stage_common "$R" "$BASIC"
control "$BASIC" "Numbered windows and side-by-side layouts for GNOME" "$FULL" "" "" > "$R/DEBIAN/control"
build_deb "$R" "dist/$NAME.deb"

# 2. Full Setup: the same, plus Dash to Panel and the saved bottom-bar settings.
R=$WORK/full
stage_common "$R" "$FULL"
DTP=$R/usr/share/gnome-shell/extensions/$DTP_UUID
mkdir -p "$DTP"
python3 -I -c 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$DTP_ZIP" "$DTP"
glib-compile-schemas --strict "$DTP/schemas"
# Dash to Panel's settings must be readable before its extension loads (first-login loads them).
mkdir -p "$R/usr/share/glib-2.0/schemas"
cp "$DTP/schemas/org.gnome.shell.extensions.dash-to-panel.gschema.xml" "$R/usr/share/glib-2.0/schemas/"
cp "$DTP/COPYING" "$R/usr/share/doc/$FULL/dash-to-panel-COPYING"
mkdir -p "$R/$DATA_DIR"
cp setup/dash-to-panel.ini setup/tux.svg "$R/$DATA_DIR/"
control "$FULL" "Window Slots plus a Dash to Panel bottom bar, set up in one click" "$BASIC" "" \
"
 .
 Full Setup also installs Dash to Panel $DTP_VERSION (GPL-2.0-or-later,
 https://github.com/home-sweet-gnome/dash-to-panel) and, once, applies a saved
 bottom-bar setup and turns off Ubuntu Dock." > "$R/DEBIAN/control"
cat > "$R/DEBIAN/postinst" <<'EOF'
#!/bin/sh
set -e
glib-compile-schemas /usr/share/glib-2.0/schemas || true
EOF
cat > "$R/DEBIAN/postrm" <<'EOF'
#!/bin/sh
set -e
glib-compile-schemas /usr/share/glib-2.0/schemas || true
EOF
build_deb "$R" "dist/$NAME-Full-Setup.deb"

# 3. Zip of the extension alone.
rm -f "dist/$NAME.zip"
python3 -I -c 'import shutil, sys; shutil.make_archive(sys.argv[1], "zip", sys.argv[2])' \
    "dist/$NAME" "$WORK/basic/usr/share/gnome-shell/extensions/$UUID"

echo "Built version $VERSION:"
ls -l dist/*.deb dist/*.zip
