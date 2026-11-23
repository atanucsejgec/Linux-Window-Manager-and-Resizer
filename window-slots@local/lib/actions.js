// Shell-facing window operations (Mutter). Not unit-testable outside GNOME Shell.
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const _idleIds = new Set();

export function isTaggable(win) {
    return !!win && win.get_window_type() === Meta.WindowType.NORMAL && !win.skip_taskbar;
}

export function activate(win) {
    Main.activateWindow(win);
}

/** Work area of `win`'s monitor, or of the primary monitor when `win` is null. */
export function workAreaFor(win) {
    let r;
    if (win) {
        r = win.get_work_area_current_monitor();
    } else {
        const ws = global.workspace_manager.get_active_workspace();
        r = ws.get_work_area_for_monitor(global.display.get_primary_monitor());
    }
    return {x: r.x, y: r.y, width: r.width, height: r.height};
}

/**
 * Put windows[i] into rects[i]. Null windows leave their cell empty.
 * Windows are moved to `workspace`, unminimized and unmaximized first.
 */
export function applyLayout(windows, rects, workspace) {
    const placed = [];
    windows.forEach((win, i) => {
        if (!win)
            return;
        if (win.get_workspace() !== workspace)
            win.change_workspace(workspace);
        if (win.minimized)
            win.unminimize();
        const {x, y, width, height} = rects[i];
        const place = () => win.move_resize_frame(true, x, y, width, height);
        const fullscreen = win.is_fullscreen();
        const maximized = win.get_maximize_flags() !== 0;
        if (fullscreen || maximized) {
            // Fullscreen windows ignore move/resize until un-fullscreened.
            if (fullscreen)
                win.unmake_fullscreen();
            if (maximized)
                win.unmaximize();
            // Wayland applies these state changes asynchronously; resize on the next idle
            // so our geometry isn't overwritten by the restored size.
            const id = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                _idleIds.delete(id);
                place();
                return GLib.SOURCE_REMOVE;
            });
            _idleIds.add(id);
        } else {
            place();
        }
        placed.push(win);
    });
    // Raise in reverse so cell 1 ends on top and focused.
    for (const win of [...placed].reverse())
        win.raise();
    if (placed.length)
        activate(placed[0]);
}

export function cancelPending() {
    for (const id of _idleIds)
        GLib.source_remove(id);
    _idleIds.clear();
}
