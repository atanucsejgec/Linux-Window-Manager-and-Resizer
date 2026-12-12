// Shell side of linked resizing: while you drag-resize a window from a layout, its
// neighbours follow live. Not unit-testable outside GNOME Shell (math is in linked.js).
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';

import {followEdges, shiftByFrame, sharedGroups} from './linked.js';

// How far (px) a frame may sit from its cell and still count as "in" it. Apps that size in
// steps (terminals) or refuse some sizes never fill their cell exactly.
const DRIFT = 64;

function frameOf(win) {
    const r = win.get_frame_rect();
    return {x: r.x, y: r.y, width: r.width, height: r.height};
}

const sameRect = (a, b) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

function isFree(win) {
    return !win.minimized && !win.is_fullscreen() && win.get_maximize_flags() === 0;
}

function sitsIn(win, cell) {
    const f = frameOf(win);
    return Math.abs(f.x - cell.x) <= DRIFT && Math.abs(f.y - cell.y) <= DRIFT &&
        Math.abs(f.x + f.width - cell.x - cell.width) <= DRIFT &&
        Math.abs(f.y + f.height - cell.y - cell.height) <= DRIFT;
}

export class LinkedResize {
    constructor() {
        this._unmanaged = new Map(); // win -> handler id
        this._grab = null;
        this._laterId = 0;
        for (const win of sharedGroups.windows()) {
            if (win.get_compositor_private())
                this._watch(win);
            else
                sharedGroups.remove(win);
        }
        this._displayIds = [
            global.display.connect('grab-op-begin', (_d, win) => this._begin(win)),
            global.display.connect('grab-op-end', (_d, win) => this._end(win)),
        ];
    }

    /** Remember a layout: windows[i] (may be null) was put in rects[i]. */
    link(windows, rects) {
        sharedGroups.set(windows, rects);
        for (const win of windows)
            if (win && sharedGroups.cellsOf(win))
                this._watch(win);
    }

    destroy() {
        for (const id of this._displayIds)
            global.display.disconnect(id);
        this._displayIds = [];
        this._stopGrab();
        for (const [win, id] of this._unmanaged)
            win.disconnect(id);
        this._unmanaged.clear();
        // sharedGroups deliberately kept: screen lock disables/enables us.
    }

    _watch(win) {
        if (this._unmanaged.has(win))
            return;
        this._unmanaged.set(win, win.connect('unmanaged', () => {
            if (this._grab?.win === win)
                this._stopGrab();
            sharedGroups.remove(win);
            this._unmanaged.delete(win);
        }));
    }

    _begin(win) {
        const cells = win && sharedGroups.cellsOf(win);
        if (!cells)
            return;
        // Snapped, maximized or moved off its cell since the layout: it no longer belongs.
        if (!isFree(win) || !sitsIn(win, cells.get(win))) {
            sharedGroups.remove(win);
            return;
        }
        this._stopGrab();
        this._grab = {
            win,
            cells: new Map(cells), // cells at the start; every step is computed from these
            frame: frameOf(win),
            result: null,
            sizeId: win.connect('size-changed', () => this._schedule()),
        };
    }

    _end(win) {
        const g = this._grab;
        if (!g || g.win !== win)
            return;
        this._follow();
        this._stopGrab();
        const now = frameOf(win);
        const resized = now.width !== g.frame.width || now.height !== g.frame.height;
        const moved = now.x !== g.frame.x || now.y !== g.frame.y;
        if (resized && g.result)
            sharedGroups.update(win, g.result);
        else if (moved)
            sharedGroups.remove(win); // dragged away: leave the group
    }

    _schedule() {
        if (this._laterId)
            return;
        this._laterId = global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._laterId = 0;
            this._follow();
            return GLib.SOURCE_REMOVE;
        });
    }

    _follow() {
        const g = this._grab;
        if (!g)
            return;
        const self = shiftByFrame(g.cells.get(g.win), g.frame, frameOf(g.win));
        const out = followEdges(g.cells, g.win, self);
        const before = g.result ?? g.cells;
        const ws = g.win.get_workspace();
        for (const [w, r] of out) {
            if (w === g.win || sameRect(r, before.get(w)))
                continue;
            if (isFree(w) && w.get_workspace() === ws)
                w.move_resize_frame(true, r.x, r.y, r.width, r.height);
        }
        g.result = out;
    }

    _stopGrab() {
        if (this._laterId) {
            global.compositor.get_laters().remove(this._laterId);
            this._laterId = 0;
        }
        if (this._grab) {
            this._grab.win.disconnect(this._grab.sizeId);
            this._grab = null;
        }
    }
}
