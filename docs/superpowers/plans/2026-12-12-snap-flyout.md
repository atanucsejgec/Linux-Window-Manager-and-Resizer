# Snap Flyout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rest the mouse on a window's top-right corner → a panel of the five layout shapes appears → one click puts that window into that cell; windows placed this way into the same shape resize together.

**Architecture:** Pure logic (hot zone, dwell timing, panel position, joining linked groups) in testable modules; a Shell-side poller (`hoverWatch.js`) feeds the pointer into the dwell logic and opens an St panel (`flyout.js`), which places the window through existing `computeCells`/`applyLayout` and links it via `sharedGroups.join`.

**Tech Stack:** GJS, GNOME Shell 50 / Mutter 18, St/Clutter. Tests: `gjs -m tests/run.js`.

**Spec:** `docs/superpowers/specs/2026-12-12-snap-flyout-design.md`

## Global Constraints

- Hot zone: the frame's top-right **150 × 48 px**. Poll every **100 ms**; open after resting **500 ms**, moving **under 4 px**, with **no mouse button held**. Not for fullscreen windows.
- Panel: shapes in two rows (**3 + 2**), right-aligned with the window, just below the hot zone, kept on screen.
- Close after **300 ms** away from zone and panel, on Esc, a click elsewhere, or the window closing/moving.
- A panel click moves only that window. Everything made in `enable()` is destroyed in `disable()`.

## Review Focus

- Pointer over a window that is behind another window → only the topmost window under the pointer counts (Task 3 manual check).
- Pointer resting on the hot zone while dragging (button held) → never opens (Task 1 test `button held never opens`).
- Window near the screen's right/bottom edge or on a second monitor → panel stays fully on that monitor (Task 1 test `panel clamped to monitor`).
- Clicking the same cell for a second window → the first window leaves the group instead of overlapping it (Task 2 test `same cell replaces`).
- Window closed while the panel is open → panel closes, no error in the journal (Task 3 manual check).

---

### Task 1: Hover logic (pure)

**Files:**
- Create: `window-slots@local/lib/hover.js`
- Test: `tests/test_hover.js`

**Interfaces:**
- Produces:
  - `HOT_W = 150`, `HOT_H = 48`
  - `inHotZone(frame:{x,y,width,height}, px:number, py:number): boolean`: `frame.x+frame.width-HOT_W <= px < frame.x+frame.width` and `frame.y <= py < frame.y+HOT_H`
  - `class Dwell({dwellMs=500, jitter=4})` with `step(now:number, px:number, py:number, buttonsDown:boolean, target:any|null): any|null`: returns `target` exactly once when the pointer has stayed within `jitter` px of the point where it entered, over the same target, for `dwellMs`, with no button held; `null` otherwise. A button, a different target, `null` target or a move beyond `jitter` restarts it. `reset()` restarts it.
  - `panelPosition(frame, panel:{width,height}, area:{x,y,width,height}): {x,y}`: `x = frame right − panel.width`, `y = frame.y + HOT_H`, then clamped inside `area`.

- [ ] **Step 1: Write the failing tests** in `tests/test_hover.js` (style of `tests/test_linked.js`):
  - `inHotZone`: frame `{x:100,y:50,width:800,height:600}` → `(850,60)` true, `(749,60)` false, `(850,98)` false, `(900,60)` false.
  - `opens after resting`: steps at t=0,100,…,400 over target `'A'` → all `null`; t=500 → `'A'`; t=600 → `null` (once only).
  - `small jitter allowed`: pointer wanders ≤3 px → `'A'` at t=500.
  - `move restarts`: 5 px move at t=300 → `null` at 500, `'A'` at 800.
  - `button held never opens`: `buttonsDown=true` throughout 0…1000 → always `null`.
  - `target change restarts`: `'A'` 0–300, `'B'` from 400 → `'B'` at 900.
  - `panel clamped to monitor`: frame `{x:1500,y:900,width:400,height:300}`, panel `{width:360,height:200}`, area `{x:0,y:32,width:1920,height:1048}` → `{x:1540,y:880}`; frame on second monitor `{x:1920,…}` with area `{x:1920,y:0,width:1920,height:1080}` stays `x >= 1920`.
- [ ] **Step 2:** `gjs -m tests/run.js` → `FAIL import test_hover.js`.
- [ ] **Step 3:** Implement `lib/hover.js` (no Shell imports).
- [ ] **Step 4:** `gjs -m tests/run.js` → `0 failed`.
- [ ] **Step 5: Commit** `feat: hover hot zone, dwell and panel position`

### Task 2: Join linked groups cell by cell

**Files:**
- Modify: `window-slots@local/lib/linked.js` (class `LinkGroups`)
- Test: `tests/test_linked.js`

**Interfaces:**
- Produces: `LinkGroups.join(win, cell, tag:string, stillThere:(w, cell)=>boolean = () => true): void`. `tag` = shape id + monitor index, e.g. `'1@0'`. Windows joined with the same tag form one group once there are 2 or more. On join: `win` leaves any group; members of that tag whose cell overlaps `cell` (positive-area intersection) or for which `stillThere` is false are removed; then `win` is added. A lone member waits (not returned by `cellsOf`). `remove(win)` also removes a waiting member. `set()` is unchanged.

- [ ] **Step 1: Write failing tests:**
  - `join two halves links them`: `join(a, L, '1@0'); cellsOf(a) === null; join(b, R, '1@0');` → `cellsOf(a) === cellsOf(b)`, size 2.
  - `same cell replaces`: then `join(c, L, '1@0')` → `cellsOf(a) === null`, `cellsOf(c).has(b)`.
  - `different tag stays apart`: `join(d, L, '2@0')` → `cellsOf(d) === null`.
  - `stale member dropped`: `join(e, R, '3@0', () => false)` after `join(f, L, '3@0')` → `cellsOf(e) === null`.
  - `join leaves a shortcut layout group`: `set([g,h], …)` then `join(g, L, '1@1')` → `cellsOf(h) === null`.
- [ ] **Step 2:** run → new tests FAIL.
- [ ] **Step 3:** Implement with a `tag → Map(win → cell)` of members; when it reaches 2, register it in `_byWin` as the group itself (same Map), so `followEdges`/`update` keep working.
- [ ] **Step 4:** run → `0 failed`.
- [ ] **Step 5: Commit** `feat: link windows placed one at a time`

### Task 3: Panel, poller and wiring

**Files:**
- Create: `window-slots@local/lib/flyout.js`, `window-slots@local/lib/hoverWatch.js`, `window-slots@local/stylesheet.css`
- Modify: `window-slots@local/extension.js` (enable/disable), `window-slots@local/lib/linkResize.js` (add `joinCell`), `README.md` (Features, How to Use, Project Structure, Architecture)

**Interfaces:**
- Consumes: Task 1 exports; `sharedGroups.join` (Task 2); `SHAPES`, `computeCells` (geometry.js); `applyLayout`, `workAreaFor` (actions.js).
- Produces:
  - `LinkedResize.joinCell(win, cell, tag)`: calls `sharedGroups.join(win, cell, tag, sitsIn)` and watches `win` for `unmanaged`.
  - `class Flyout({onPick:(win, shapeId, cellIndex)=>void})` with `open(win)`, `close()`, `isOpen`, `contains(x,y)`, `destroy()`. St box with style class `ws-flyout`, five shape buttons (`ws-flyout-shape`) whose cells (`ws-flyout-cell`, `:hover` highlight) are drawn from `SHAPES` fractions. Placed by `panelPosition` in `win.get_work_area_current_monitor()`. Esc and a click outside close it (modal grab not needed: listen to `global.stage` `captured-event`). Closes on `win` `unmanaged`, `position-changed` and `size-changed`.
  - `class HoverWatch(flyout)` with `destroy()`: a 100 ms `GLib.timeout_add`; reads `global.get_pointer()` (x, y, mods; button held = mods & `Clutter.ModifierType.BUTTON1_MASK|BUTTON2_MASK|BUTTON3_MASK`); target = the topmost window from `global.display.sort_windows_by_stacking(tab list of active workspace)` whose frame contains the pointer, if not fullscreen and `inHotZone`; feeds `Dwell.step`; opens the flyout on a result. While open: close after 3 ticks (300 ms) with the pointer in neither hot zone nor `flyout.contains`.
  - In `extension.js` `onPick`: `rects = computeCells(shapeId, workAreaFor(win))`; `applyLayout([win], [rects[cellIndex]], ws)` (keep cell index: pass a one-window array and the one rect); `this._linked.joinCell(win, rects[cellIndex], \`${shapeId}@${win.get_monitor()}\`)`.

- [ ] **Step 1:** Implement the three files and the wiring; `gjs -m tests/run.js` → `0 failed` (no regressions).
- [ ] **Step 2: Headless check** (isolated `gnome-shell --headless --virtual-monitor 1200x800`, own XDG dirs, `GSETTINGS_BACKEND=memory`, a session mode enabling the extension and a test-only driver extension; **never call `begin_grab_op` there**). Driver opens two GTK windows, then calls the flyout's pick for window 1 → shape 1 cell 0 and window 2 → shape 1 cell 1, and logs: window 1 at `0,32,600,768`, window 2 at `600,32,600,768`, `cellsOf` same group; widening window 1 via emitted grab signals moves window 2. Also: open the panel for a window at the right edge and log the panel's box is inside the monitor; destroy the window while open → panel closed, no `JS ERROR` in the log.
- [ ] **Step 3: Manual check on the real desktop** (after log out/in): hover Chrome's top-right, panel appears; hover a window behind another → nothing; drag a window with the button held over its corner → nothing; click a cell → window placed.
- [ ] **Step 4: Commit** `feat: snap flyout on hovering a window's top-right corner`
