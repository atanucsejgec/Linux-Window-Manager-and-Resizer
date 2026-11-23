# Window Slots & Layouts — Design

Date: 2026-11-24
Target: Ubuntu 26.04, GNOME Shell 50.1, Wayland, single 3072×1728 display (eDP-1, 200% scale)

## Intent / why

The user switches constantly between many apps (Chrome, file manager, others), often
with several windows of the same app (multiple Chrome windows). GNOME's built-in
Super+1…9 only reaches *pinned* apps and only *one* window per app, so it fails them.
They also regularly work with 2–4 windows side by side, with different apps each time,
and want to arrange them instantly in a fixed shape instead of dragging/resizing.

## Goals

1. **Window slots** — tag any specific window with a number 1–9 and jump straight to it
   with one keypress.
2. **Layouts** — arrange 2–4 windows into a predefined shape with one keypress, choosing
   the windows either by recent use or by slot tags.

## Non-goals

- Remembering tags across logout / reboot / window close (tags are per-session by choice).
- Launching apps or saving "workspaces" of specific apps.
- Automatic/dynamic tiling (windows auto-arranging as they open).
- Multi-monitor support beyond "use the monitor the focused window is on" (only one
  display today).
- A preferences GUI (v1). Shortcuts are configurable via gsettings/dconf only.

## Anti-goals (failure even if it "works")

- Shortcuts that silently do nothing or fight with GNOME / other extensions (the key
  must reliably do our action).
- Making the desktop unstable or laggy; an error in the extension must not crash GNOME Shell.
- Leaving the user's GNOME settings altered after the extension is disabled.

## Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **GNOME Shell extension (GJS)** | Only thing allowed to focus/move/resize other apps' windows on Wayland; can grab keys and draw popups. May need small fixes after major GNOME upgrades. | **Chosen** |
| Python + xdotool / wmctrl | Doesn't work on Wayland; GNOME 50 has no X11 session. | Rejected |
| Existing extensions (Tiling Shell, gTile, Forge, the already-installed Tiling Assistant) | Cover layouts but none has per-window number tags; two tools = clashing shortcuts. | Rejected |

User chose: slots are **per window** (option B), not per app. Layouts are **shape-only**
(any windows), with **both** ways of picking windows.

## Feature 1: Window slots

| Shortcut | Action |
|---|---|
| **Super+Shift+N** (N=1–9) | Tag the focused window as slot N. If another window held N, it loses it. If the focused window already held a different slot, it keeps that too (a window may hold several slots). |
| **Super+N** | Activate slot N's window: unminimize, switch to its workspace, raise and focus. |
| **Super+0** | Show a popup listing slots 1–9: number, app icon, window title (empty slots shown dimmed). Closes on any key/click or after ~3 s. Pressing a digit while it's open jumps to that slot. |

Behaviour details:
- Tag confirmation: brief on-screen notice "Slot 3 → Google Chrome — <title>".
- Slot's window closed → slot cleared automatically. Pressing Super+N on an empty slot
  shows a brief "Slot N is empty" notice; nothing else happens.
- Tags live in memory only; lost on logout, Shell restart, or extension disable.
- Only normal application windows can be tagged (not desktop icons window, panels, popups).
  Tagging an unsupported window shows a brief notice and does nothing.

Conflicts to resolve on enable (and restore exactly on disable):
- GNOME core `org.gnome.shell.keybindings switch-to-application-1..9` (`<Super>1..9`) —
  currently active. Set to `[]` while enabled; restore the saved previous values on disable.
- Dash-to-Panel `app-hotkey-*` / `app-shift-hotkey-*` use the same keys, but its `hot-keys`
  setting is currently `false`, so they're inactive. The extension should still detect if
  it's turned on and warn (log + notice) rather than silently fight.
- Super+0 is free (Dash-to-Panel's `<Super>0` is inactive for the same reason).

## Feature 2: Layouts

### Shapes (fractions of the monitor work area, i.e. excluding top bar / panel)

```
 1: 2 halves     2: 3 columns    3: 1 big + 2    4: 4 quadrants  5: 2/3 + 1/3
┌─────┬─────┐   ┌───┬───┬───┐   ┌─────┬─────┐   ┌─────┬─────┐   ┌───────┬───┐
│  1  │  2  │   │ 1 │ 2 │ 3 │   │     │  2  │   │  1  │  2  │   │       │   │
│     │     │   │   │   │   │   │  1  ├─────┤   ├─────┼─────┤   │   1   │ 2 │
│     │     │   │   │   │   │   │     │  3  │   │  3  │  4  │   │       │   │
└─────┴─────┘   └───┴───┴───┘   └─────┴─────┘   └─────┴─────┘   └───────┴───┘
 needs 2         needs 3         needs 3         needs 4         needs 2
```

"1 big + 2": big is left half; right half split top/bottom. Equal thirds for 3 columns.
No gaps between windows (builder may add a small constant gap if it looks better; v1 = 0).

### Shortcuts

| Shortcut | Picks windows from |
|---|---|
| **Super+Alt+1…5** | **Recent windows (A):** the N most recently focused normal windows on the current workspace, most recent → position 1. |
| **Super+Alt+Shift+1…5** | **Slots (B):** windows in slots 1, 2, 3, 4 in that order → positions 1…N. |

Checked: Super+Alt+1–5 are free (Super+Alt+8 is magnifier; Super+Alt+arrows are
workspace/overview — unaffected).

Behaviour details:
- Windows are unmaximized/untiled first, then moved/resized to their cell, then all are
  raised with position 1 focused last.
- Recent mode, fewer windows than the shape needs: fill what we can; leftover cells stay
  empty. Never pull windows from other workspaces.
- Slot mode: windows not on the current workspace are moved to it. Missing slot → that
  cell is left empty, and a notice says "Slot 3 is empty".
- Windows that refuse a size (minimum size larger than the cell): place at the cell's
  top-left; overlap is acceptable.
- Windows not covered by the layout are left untouched.
- Re-running the same layout is idempotent.

## Constraints

- GNOME Shell 50 extension format (ESM `import`, `metadata.json` with `shell-version: ["50"]`).
- Installed per-user at `~/.local/share/gnome-shell/extensions/<uuid>/`; source lives in
  this project folder and gets copied/symlinked there.
- Keybindings via the extension's own GSettings schema + `Main.wm.addKeybinding`,
  so they're rebindable with `gsettings`/dconf.
- On Wayland, loading a new extension requires a logout/login (no Shell restart); the
  build/test loop must account for that (nested shell `dbus-run-session gnome-shell --devkit`
  or `--nested` for development).
- Everything acquired in `enable()` must be released in `disable()` (keybindings, signal
  handlers, popups, timers, overridden GNOME settings).

## Coexisting with Tiling Assistant

The user relies on drag-to-edge snapping, provided by the enabled
`tiling-assistant@ubuntu.com` (it has overridden mutter's `edge-tiling`, now `false`).
**Keep it enabled.** The conflict is its "tile groups" (tiled windows raised/resized
together), which would drag other windows along on Super+N and fight layouts.

- On enable, if Tiling Assistant is installed: save, then set its
  `disable-tile-groups=true` and `enable-raise-tile-group=false`
  (schema `org.gnome.shell.extensions.tiling-assistant`). Restore saved values on a real
  disable. Its keybindings (Super+arrows, Super+KP_*) don't overlap ours.
- "Untile first" in layouts = clear mutter's native tile/maximize state; Tiling
  Assistant's internal record of a window is allowed to be stale (with groups off it
  has no effect beyond its own restore-size memory).
- Test plan must include: drag-snap two windows, then Super+N to one of them (only that
  one raises), then run a layout over snapped windows.

## Decided by the user

- Keep Tiling Assistant / drag-to-edge snapping working.

- Per-window slots (not per-app), session-only.
- Shape-only layouts, five shapes above, both window-picking modes.
- Implementation as a GNOME Shell extension.

## Calls I made (user can override)

- Exact shortcut keys listed above; taking over GNOME's Super+1…9.
- Super+0 slot overview popup.
- A window may hold multiple slots; tagging steals the number from its previous holder.
- Layouts act on the current workspace and the monitor of the focused window.
- Notices are small OSD-style overlays, not system notifications.
- **Screen lock keeps tags.** GNOME disables extensions on lock and re-enables on unlock.
  Slot tags are held in module scope (keyed by window identity) so they survive a
  lock-triggered disable/enable; dead windows are pruned on re-enable. GNOME's Super+1…9
  restore on disable still happens (it's harmless during lock).
- **Slot-layout with one window in several slots:** the window goes in the cell of its
  first (lowest) slot; later cells it would also fill stay empty. No extra notice.
- **Recent-layout ignores minimized windows:** only visible windows on the current
  workspace count toward "the N most recently focused".

## Left to the builder

- Extension UUID/name, file structure, code style.
- Popup / notice visual styling (should look native to GNOME).
- How recent-focus order is tracked (e.g. `global.display.get_tab_list` vs own focus history).
- Test strategy (pure layout-geometry math should be unit-testable outside the Shell).
