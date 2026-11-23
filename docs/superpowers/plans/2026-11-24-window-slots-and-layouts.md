# Window Slots & Layouts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A GNOME Shell 50 extension that lets the user tag any window with a number (Super+Shift+N), jump to it (Super+N), see slots (Super+0), and snap 2–4 windows into five fixed shapes (Super+Alt+1…5 recent windows, Super+Alt+Shift+1…5 slot windows).

**Architecture:** Pure logic (layout geometry, slot store, window picking, settings override/restore) lives in small ES modules with no Shell imports, unit-tested with plain `gjs -m`. Thin Shell-facing modules (`actions.js`, `ui.js`) and `extension.js` wire those to Mutter windows, keybindings and on-screen notices; these are verified manually in a real session.

**Tech Stack:** GJS 1.88 (ESM), GNOME Shell 50 / Mutter extension API, GSettings schema, bash install script. No npm dependencies.

**Spec:** `docs/superpowers/specs/2026-11-24-window-slots-and-layouts-design.md`

## Global Constraints

- `metadata.json`: `"shell-version": ["50"]`, uuid `window-slots@local`, `"settings-schema": "org.gnome.shell.extensions.window-slots"`. Default `session-modes` (user only) — lock triggers disable/enable.
- ESM only (`import ... from 'gi://Meta'`, `resource:///org/gnome/shell/...`). Extension class extends `Extension` from `resource:///org/gnome/shell/extensions/extension.js`.
- Everything acquired in `enable()` released in `disable()`: keybindings, signal handlers, popups, timeouts, overridden settings.
- Slot tags held in module scope so they survive lock (disable→enable); pruned of dead windows on enable.
- Shortcuts (all in our schema, rebindable via gsettings): `slot-tag-N` = `<Super><Shift>N`, `slot-go-N` = `<Super>N` (N=1–9), `slot-overview` = `<Super>0`, `layout-recent-K` = `<Super><Alt>K`, `layout-slots-K` = `<Super><Alt><Shift>K` (K=1–5).
- While enabled: `org.gnome.shell.keybindings switch-to-application-1..9` = `[]`; Tiling Assistant (`org.gnome.shell.extensions.tiling-assistant`, if schema exists) `disable-tile-groups=true`, `enable-raise-tile-group=false`. Originals restored exactly on disable.
- If Dash-to-Panel is enabled with `hot-keys=true`, log + show a notice; don't touch its settings.
- Shapes are fractions of the focused window's monitor **work area**; no gaps (v1 gap = 0).
- Layouts never pull windows from other workspaces in recent mode; slot mode moves slot windows to the current workspace.
- Recent mode ignores minimized windows. A window in several slots fills only the cell of its lowest slot.
- Notices: short OSD overlay text, exact strings: `Slot N → <App name> — <title>`, `Slot N is empty`, `Can't tag this window`, `Dash to Panel hotkeys are on — they may clash with Window Slots`.
- Project isn't a git repo: Task 1 runs `git init`.

## Review Focus

1. **Shell crash / logout without `disable()` then re-enable** — GNOME's Super+1…9 must not be permanently lost: originals are persisted in our own `saved-overrides` key and never overwritten by already-overridden values. (Task 3 test `guard keeps first originals across restart`.)
2. **Layout on maximized or edge-snapped windows** — must actually move/resize, not be ignored by Wayland. (Task 5 manual check M5.3.)
3. **Tagged window closes, then Super+N or Super+0** — "Slot N is empty" / dimmed row, no JS exception. (Task 2 test `remove clears all slots of window`; Task 6 manual check M6.4.)
4. **Fewer eligible windows than the shape needs** — fill what exists, leave the rest empty, no error. (Task 4 tests `recent with too few windows` and `slots with gaps`.)
5. **Odd pixel sizes** — cells tile the work area exactly, no 1-px gaps or overlaps. (Task 1 test `cells tile odd width exactly`.)

---

## File Structure

```
window-slots@local/
  metadata.json
  schemas/org.gnome.shell.extensions.window-slots.gschema.xml
  lib/geometry.js        # SHAPES + computeCells()  (pure)
  lib/slots.js           # SlotStore + sharedStore    (pure)
  lib/pick.js            # pickRecent(), pickFromSlots() (pure)
  lib/settingsGuard.js   # SettingsGuard: override/restore (pure, settings injected)
  lib/actions.js         # Meta-facing: isTaggable, activate, applyLayout
  lib/ui.js              # notice(), SlotPopup
  extension.js           # wiring
tests/
  assert.js              # tiny test harness
  run.js                 # imports all test_*.js, exits non-zero on failure
  test_geometry.js  test_slots.js  test_pick.js  test_settingsGuard.js
install.sh               # symlink into ~/.local/share/gnome-shell/extensions, compile schemas
```

Test command for all pure tasks: `gjs -m tests/run.js` → prints `N passed, 0 failed`, exit 0.

---

### Task 1: Project scaffold + layout geometry

**Files:**
- Create: `window-slots@local/metadata.json`, `window-slots@local/lib/geometry.js`, `tests/assert.js`, `tests/run.js`, `tests/test_geometry.js`, `.gitignore` (`*.compiled`)

**Interfaces:**
- Produces: `export const SHAPES: {[id: number]: {name: string, cells: Array<[fx0, fy0, fx1, fy1]>}}` with ids 1–5; `export function computeCells(shapeId: number, area: {x,y,width,height}): Array<{x,y,width,height}>` (throws `Error('Unknown shape')` for other ids). `tests/assert.js` exports `test(name, fn)`, `assertEqual(actual, expected)` (deep, JSON compare), `run()`.

SHAPES (fractions, in cell order):
- 1 halves: `[0,0,1/2,1]`, `[1/2,0,1,1]`
- 2 three columns: `[0,0,1/3,1]`, `[1/3,0,2/3,1]`, `[2/3,0,1,1]`
- 3 big + 2: `[0,0,1/2,1]`, `[1/2,0,1,1/2]`, `[1/2,1/2,1,1]`
- 4 quadrants: `[0,0,1/2,1/2]`, `[1/2,0,1,1/2]`, `[0,1/2,1/2,1]`, `[1/2,1/2,1,1]`
- 5 two-thirds: `[0,0,2/3,1]`, `[2/3,0,1,1]`

Rounding rule (guarantees exact tiling): each edge = `area.x + Math.round(area.width * f)` (same for y); width = right edge − left edge.

- [ ] **Step 1:** `git init` in project root; create `.gitignore`.
- [ ] **Step 2: Write failing tests** in `tests/test_geometry.js`:

```js
const A = {x: 0, y: 32, width: 1536, height: 832};
test('halves', () => assertEqual(computeCells(1, A),
  [{x:0,y:32,width:768,height:832},{x:768,y:32,width:768,height:832}]));
test('three columns', () => assertEqual(computeCells(2, A).map(c => [c.x, c.width]),
  [[0,512],[512,512],[1024,512]]));
test('big plus two', () => assertEqual(computeCells(3, A),
  [{x:0,y:32,width:768,height:832},{x:768,y:32,width:768,height:416},{x:768,y:448,width:768,height:416}]));
test('quadrants count and last cell', () => {
  const c = computeCells(4, A);
  assertEqual(c.length, 4);
  assertEqual(c[3], {x:768,y:448,width:768,height:416});
});
test('two thirds', () => assertEqual(computeCells(5, A).map(c => [c.x, c.width]), [[0,1024],[1024,512]]));
test('cells tile odd width exactly', () => {
  const c = computeCells(2, {x: 10, y: 0, width: 1001, height: 501});
  assertEqual(c.map(r => r.width).reduce((a, b) => a + b), 1001);
  assertEqual([c[1].x, c[2].x], [c[0].x + c[0].width, c[1].x + c[1].width]);
});
test('unknown shape throws', () => {
  let threw = false; try { computeCells(9, A); } catch { threw = true; }
  assertEqual(threw, true);
});
```

- [ ] **Step 3:** Run `gjs -m tests/run.js` → FAIL (module not found).
- [ ] **Step 4:** Implement `geometry.js`, `assert.js`, `run.js`; `metadata.json` per Global Constraints (name "Window Slots", description one line).
- [ ] **Step 5:** Run `gjs -m tests/run.js` → `7 passed, 0 failed`.
- [ ] **Step 6:** Commit `feat: scaffold extension and layout geometry`.

---

### Task 2: Slot store

**Files:**
- Create: `window-slots@local/lib/slots.js`, `tests/test_slots.js`

**Interfaces:**
- Produces: `export class SlotStore` with:
  - `tag(slot: number, win: object): void` — slot 1–9; replaces previous holder of `slot`; the window keeps its other slots.
  - `get(slot): object|null`
  - `slotsOf(win): number[]` ascending
  - `remove(win): void` — clears every slot held by `win`
  - `prune(isAlive: (win) => boolean): void`
  - `entries(): Array<{slot: number, win: object|null}>` — always 9 entries, slots 1–9 in order
  - `export const sharedStore = new SlotStore()` (module-scope singleton; survives lock)

- [ ] **Step 1: Write failing tests:**

```js
const w1 = {id: 1}, w2 = {id: 2};
test('tag and get', () => { const s = new SlotStore(); s.tag(3, w1); assertEqual(s.get(3) === w1, true); assertEqual(s.get(4), null); });
test('retag steals number', () => { const s = new SlotStore(); s.tag(3, w1); s.tag(3, w2); assertEqual(s.get(3) === w2, true); assertEqual(s.slotsOf(w1), []); });
test('window holds several slots', () => { const s = new SlotStore(); s.tag(5, w1); s.tag(2, w1); assertEqual(s.slotsOf(w1), [2, 5]); });
test('remove clears all slots of window', () => { const s = new SlotStore(); s.tag(1, w1); s.tag(2, w1); s.remove(w1); assertEqual([s.get(1), s.get(2)], [null, null]); });
test('prune drops dead windows', () => { const s = new SlotStore(); s.tag(1, w1); s.tag(2, w2); s.prune(w => w !== w1); assertEqual(s.get(1), null); assertEqual(s.get(2) === w2, true); });
test('entries always nine', () => { const s = new SlotStore(); s.tag(9, w1); const e = s.entries(); assertEqual(e.length, 9); assertEqual(e[8].slot, 9); assertEqual(e[0].win, null); });
test('rejects slot out of range', () => { const s = new SlotStore(); let t = false; try { s.tag(0, w1); } catch { t = true; } assertEqual(t, true); });
```

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (a `Map<number, object>`). **Step 4:** Run → all pass. **Step 5:** Commit `feat: slot store`.

---

### Task 3: Settings guard (override + exact restore, crash-safe)

**Files:**
- Create: `window-slots@local/lib/settingsGuard.js`, `tests/test_settingsGuard.js`
- Create: `window-slots@local/schemas/org.gnome.shell.extensions.window-slots.gschema.xml`

**Interfaces:**
- Produces: `export class SettingsGuard`:
  - `constructor(getSettings: (schemaId) => SettingsLike|null, store: {load(): object, save(obj): void})` — `SettingsLike` has `get_value(key)` / `set_value(key, v)` (GLib.Variant in real use; any value in tests). `getSettings` returns `null` when the schema isn't installed (skip silently).
  - `override(schemaId: string, key: string, value): void`
  - `restoreAll(): void` — writes originals back, then `store.save({})`.
  - Saved map shape: `{"<schemaId>::<key>": <serialized original>}`. In real use the store reads/writes our schema key `saved-overrides` (type `s`, JSON; Variants serialized with `v.print(true)` and restored with `GLib.Variant.parse(null, str, null, null)`). Serialization is injected: constructor option `{serialize, deserialize}` defaulting to identity, so tests use plain values.
  - Crash safety: if the saved map already has an entry for `schemaId::key`, `override` does **not** replace it (the current value may already be our override).
- Schema file: keys from Global Constraints (`as` type, defaults as listed), plus `saved-overrides` (`s`, default `''`).

- [ ] **Step 1: Write failing tests** (fake settings = object with a `values` map; fake store = `{data:{}, load(){return this.data}, save(o){this.data=o}}`):

```js
test('override then restore', () => { /* original ['<Super>1'] → override [] → restoreAll → ['<Super>1'], store {} */ });
test('missing schema is skipped', () => { /* getSettings returns null → no throw, store stays {} */ });
test('guard keeps first originals across restart', () => {
  // guard A overrides key ( ['<Super>1'] → [] ), never restores (crash)
  // guard B (new instance, same store, settings still []) overrides again
  // B.restoreAll() → value is ['<Super>1'], not []
});
test('restore is idempotent', () => { /* restoreAll twice → no throw, value unchanged */ });
```

Each test body asserts the concrete values in its comment with `assertEqual`.

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement guard + schema. **Step 4:** Run tests → pass; `glib-compile-schemas --strict --dry-run window-slots@local/schemas` → no output, exit 0. **Step 5:** Commit `feat: crash-safe settings guard and schema`.

---

### Task 4: Window picking for layouts

**Files:**
- Create: `window-slots@local/lib/pick.js`, `tests/test_pick.js`

**Interfaces:**
- Consumes: `SlotStore` (Task 2).
- Produces:
  - `export function pickRecent(mruWindows: object[], n: number): Array<object|null>` — skips `w.minimized === true`, returns exactly `n` entries, padded with `null`.
  - `export function pickFromSlots(store: SlotStore, n: number): {windows: Array<object|null>, empty: number[]}` — cell i ← `store.get(i+1)`; if that window already used in an earlier cell → `null` (not listed in `empty`); `empty` lists slot numbers with no window.

- [ ] **Step 1: Write failing tests:**

```js
const a = {minimized:false}, b = {minimized:true}, c = {minimized:false}, d = {minimized:false};
test('recent skips minimized', () => assertEqual(pickRecent([a,b,c,d], 2).map(w => w === a ? 'a' : w === c ? 'c' : w), ['a','c']));
test('recent with too few windows', () => assertEqual(pickRecent([b, a], 3).map(w => w && 'w'), ['w', null, null]));
test('slots in order', () => { const s = new SlotStore(); s.tag(1, c); s.tag(2, a); const r = pickFromSlots(s, 2); assertEqual([r.windows[0] === c, r.windows[1] === a], [true, true]); assertEqual(r.empty, []); });
test('slots with gaps', () => { const s = new SlotStore(); s.tag(1, a); s.tag(3, c); const r = pickFromSlots(s, 3); assertEqual(r.windows[1], null); assertEqual(r.empty, [2]); });
test('duplicate window fills lowest slot only', () => { const s = new SlotStore(); s.tag(1, a); s.tag(2, a); const r = pickFromSlots(s, 2); assertEqual([r.windows[0] === a, r.windows[1]], [true, null]); assertEqual(r.empty, []); });
```

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → pass. **Step 5:** Commit `feat: window picking for layouts`.

---

### Task 5: Shell actions + install script + layouts wired

**Files:**
- Create: `window-slots@local/lib/actions.js`, `window-slots@local/extension.js`, `install.sh`

**Interfaces:**
- Consumes: `computeCells` (T1), `sharedStore` (T2), `SettingsGuard` (T3), `pickRecent`/`pickFromSlots` (T4).
- Produces (`actions.js`):
  - `isTaggable(win: Meta.Window): boolean` — `win.get_window_type() === Meta.WindowType.NORMAL && !win.skip_taskbar`.
  - `activate(win: Meta.Window): void` — `Main.activateWindow(win)` (handles unminimize + workspace switch).
  - `workAreaFor(win: Meta.Window|null): {x,y,width,height}` — `win.get_work_area_current_monitor()`, or primary monitor work area of the active workspace when `win` is null.
  - `applyLayout(windows: Array<Meta.Window|null>, rects, workspace: Meta.Workspace): void` — for each non-null window: move to `workspace` if different (`change_workspace`), unminimize, unmaximize if maximized (check the GNOME 50 `Meta.Window.unmaximize` signature in `/usr/lib/x86_64-linux-gnu/mutter-*/Meta-*.gir`), then `move_resize_frame(true, x, y, w, h)` — deferred with `GLib.idle_add` after an unmaximize so Wayland applies it; finally raise all and `activate` the cell-1 window. Track idle source ids and cancel them in `disable()`.
- `extension.js` (this task): `enable()` builds `SettingsGuard` (store backed by `saved-overrides`), applies the overrides from Global Constraints, then registers `layout-recent-1..5` and `layout-slots-1..5` via `Main.wm.addKeybinding(name, this.getSettings(), Meta.KeyBindingFlags.NONE, Shell.ActionMode.NORMAL, handler)`. Recent handler: `global.display.get_tab_list(Meta.TabList.NORMAL, activeWorkspace)` → `pickRecent` → `applyLayout`. Slots handler: `pickFromSlots(sharedStore, n)` → `applyLayout` (notices come in Task 6; log empty slots for now). `n = computeCells(id, …).length`. `disable()` removes keybindings, cancels idles, `guard.restoreAll()`.
- `install.sh`: `glib-compile-schemas window-slots@local/schemas`; `ln -sfn "$PWD/window-slots@local" ~/.local/share/gnome-shell/extensions/window-slots@local`; print "Log out and back in, then: gnome-extensions enable window-slots@local".

- [ ] **Step 1:** Implement `actions.js`, layout part of `extension.js`, `install.sh`.
- [ ] **Step 2:** `gjs -m tests/run.js` still passes. Shell modules can't be imported outside the Shell, so syntax-check them with `for f in window-slots@local/extension.js window-slots@local/lib/*.js; do cp "$f" "$SCRATCH/c.mjs" && node --check "$SCRATCH/c.mjs" || echo "FAIL $f"; done` (`$SCRATCH` = session scratchpad) → no `FAIL` lines.
- [ ] **Step 3:** `./install.sh`; ask the user to log out/in; `gnome-extensions enable window-slots@local`; `gnome-extensions info window-slots@local` → `State: ACTIVE`. `journalctl --user -b -g window-slots` → no errors.
- [ ] **Step 4: Manual checks (user performs, Claude reads logs):**
  - M5.1 Three normal windows focused in order Files, Terminal, Chrome; Super+Alt+2 → Chrome left, Terminal middle, Files right, each ~1/3 width.
  - M5.2 Super+Alt+1…5 each produce the drawn shape; re-pressing the same one changes nothing.
  - M5.3 Maximize one window and drag-snap another to the left edge, then Super+Alt+1 → both resize into halves.
  - M5.4 Only 1 window open, Super+Alt+4 → that window takes the top-left quarter, no error in journal.
  - M5.5 `gsettings get org.gnome.shell.keybindings switch-to-application-1` → `@as []`; `gsettings get org.gnome.shell.extensions.tiling-assistant disable-tile-groups` → `true`. Then `gnome-extensions disable window-slots@local` → values back to `['<Super>1']` and `false`.
- [ ] **Step 5:** Commit `feat: layouts wired into GNOME Shell`.

---

### Task 6: Slots, notices, Super+0 popup, lock survival, conflict warnings

**Files:**
- Create: `window-slots@local/lib/ui.js`
- Modify: `window-slots@local/extension.js`

**Interfaces:**
- Consumes: `sharedStore`, `isTaggable`, `activate`, `pickFromSlots` result `empty`.
- Produces (`ui.js`):
  - `notice(text: string): void` — OSD text overlay on the primary monitor for ~1.5 s (use `Main.osdWindowManager` if its GNOME 50 API takes a label; otherwise an `St.Label` in `Main.uiGroup` with style class `osd-window`). Timeouts tracked and removable via `destroyNotices()`.
  - `class SlotPopup` — `open(entries, onPick: (slot) => void)`, `close()`, `destroy()`. Centered panel listing 1–9: number, app icon (`Shell.WindowTracker.get_default().get_window_app(win).create_icon_texture(24)`), title; empty slots dimmed with text `empty`. Uses `Main.pushModal`; digit key → `onPick(n)` + close; any other key or click → close; auto-close after 3 s.
- `extension.js` additions:
  - `slot-tag-1..9`: focused window (`global.display.focus_window`); if not taggable → `notice("Can't tag this window")`; else `sharedStore.tag(n, win)`, `notice(\`Slot ${n} → ${appName} — ${win.get_title()}\`)`.
  - `slot-go-1..9`: `win = sharedStore.get(n)`; null → `notice(\`Slot ${n} is empty\`)`; else `activate(win)`.
  - `slot-overview`: `SlotPopup.open(sharedStore.entries(), n => same as slot-go)`.
  - Slot-layout handler: for each in `empty` → `notice(\`Slot ${n} is empty\`)` (one notice, joined if several).
  - On enable: `sharedStore.prune(w => !!w.get_compositor_private())`; connect `global.display` `'window-created'` → connect each window's `'unmanaged'` → `sharedStore.remove(win)`; also connect `'unmanaged'` for windows already in the store. Disconnect all in `disable()` — but **don't** clear `sharedStore`.
  - Dash-to-Panel check: `Main.extensionManager.lookup('dash-to-panel@jderose9.github.com')`; if state ENABLED, load its schema from `ext.path + '/schemas'` via `Gio.SettingsSchemaSource.new_from_directory` and if `hot-keys` is true → `console.warn` + `notice('Dash to Panel hotkeys are on — they may clash with Window Slots')`.

- [ ] **Step 1:** Implement `ui.js` and the extension additions.
- [ ] **Step 2:** `gjs -m tests/run.js` passes; `./install.sh`; `gnome-extensions disable` + `enable window-slots@local` (a code change still needs a log out/in on Wayland — ask the user).
- [ ] **Step 3: Manual checks:**
  - M6.1 Two Chrome windows: tag first Super+Shift+1, second Super+Shift+2; from Files, Super+1 / Super+2 bring up exactly that Chrome window each time, with a notice on tagging.
  - M6.2 Minimize slot-1 window, switch workspace, Super+1 → it is restored on its workspace and focused.
  - M6.3 Super+0 → popup lists both with icons/titles, 3–9 dimmed; press 2 → jumps to slot 2.
  - M6.4 Close the slot-2 window; Super+2 → "Slot 2 is empty"; Super+0 shows 2 dimmed; journal has no errors.
  - M6.5 Lock (Super+L), unlock → Super+1 still works.
  - M6.6 Tiling Assistant: drag-snap two windows left/right, tag one as 3, focus a third window, Super+3 → only that one raises.
  - M6.7 Tag Files 1, Terminal 2, Chrome 3; Super+Alt+Shift+2 → Files | Terminal | Chrome in columns. Clear slot 2 (close Terminal) and repeat → middle cell empty, notice "Slot 2 is empty".
  - M6.8 Click on desktop background, Super+Shift+1 → "Can't tag this window".
- [ ] **Step 4:** Commit `feat: window slots, popup and notices`.

---

## Notes for the executor

- Wayland can't reload a changed extension in place; every Shell-side change needs the user to log out/in, unless `mutter-dev-bin` is installed (`sudo apt install mutter-dev-bin`, then `dbus-run-session gnome-shell --devkit --wayland`) — ask the user before installing anything with sudo.
- Shell logs: `journalctl --user -b -o cat /usr/bin/gnome-shell | grep -i -A5 window-slots`.
