# Snap flyout: hover a window's top-right corner to pick a layout

## Why

The user wants Windows 11's "Snap layouts": rest the mouse on a window's maximize button,
a panel of layout shapes appears, one click puts that window into that spot. GNOME Shell can't
see app-drawn buttons (Chrome, VS Code and GTK apps draw their own title bars on Wayland), so
we watch the mouse position instead.

## Approaches

1. **Hover the top-right corner** (chosen by the user): closest to Windows; a guess about
   where the buttons are, so it also opens over minimize/close.
2. Drag a window to the top of the screen, panel slides down: reliable, but only while dragging.
3. A shortcut (Super+Z): exact, but needs the keyboard.

## Design

- **Trigger:** while no mouse button is held, check the pointer every 100 ms. If it rests
  (moves under 4 px) for 500 ms inside the hot zone of the topmost normal window under it, open
  the panel. Hot zone: the window frame's top-right 150 × 48 px. Not for fullscreen windows.
- **Panel:** GNOME-styled (dark, rounded) popup just below the hot zone, right-aligned with
  the window, kept on screen. Shows the five shapes as small thumbnails in two rows (3 + 2);
  each cell lights up on hover.

  ```
  ┌──────────────────────────────────────┐
  │ [▮|▮]   [▮|▮|▮]   [▮|▮/▮]            │
  │ [▮▮/▮▮] [▮▮|▮]                        │
  └──────────────────────────────────────┘
  ```

- **Click a cell:** that window goes into that cell of that shape on its own monitor
  (unmaximized first, as layouts already do), and is focused. The other cells get the most
  recently used other windows, in order (user's request, 2026-12-12; replaces "no other
  window moves" and one-click-at-a-time linking).
- **Resize together:** all windows of that layout form one linked group, like the
  Super+Alt layouts.
- **Close the panel:** pointer away from both the hot zone and panel for 300 ms, Esc, a click
  elsewhere, or the window closing/moving.
- **Off/on:** everything is created in `enable()` and destroyed in `disable()`.

## Not doing

- No "snap assist" picker: the other cells are filled automatically with last-used windows.
- No setting to turn the hover off; can be added later.

## Left to the builder

Exact pixel sizes and colors of the panel; how the topmost window under the pointer is found.
