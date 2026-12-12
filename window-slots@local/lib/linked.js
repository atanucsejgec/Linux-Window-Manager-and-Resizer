// Linked resizing for windows placed by a layout. Pure module (no Shell imports).
//
// A layout's windows form a group, each with its cell. When one window's edge moves,
// every cell on the same line moves with it, as long as some cell lies across that line
// (so a window's outer edge, on the screen border, moves nobody else).

const DEFAULTS = {minSize: 150, tolerance: 2};

const toEdges = r => ({l: r.x, t: r.y, r: r.x + r.width, b: r.y + r.height});
const toRect = e => ({x: e.l, y: e.t, width: e.r - e.l, height: e.b - e.t});

// [near edge, far edge, the edge across the line] for both axes.
const AXES = [['l', 'r'], ['t', 'b']];

/**
 * @param {Map<any, {x,y,width,height}>} cells every window's cell before the change
 * @param {any} key the window being resized
 * @param {{x,y,width,height}} newRect its new cell
 * @param {{minSize?: number, tolerance?: number}} [opts]
 * @returns {Map<any, {x,y,width,height}>} every window's new cell (same keys and order)
 */
export function followEdges(cells, key, newRect, opts = {}) {
    const {minSize, tolerance} = {...DEFAULTS, ...opts};
    const old = new Map([...cells].map(([k, r]) => [k, toEdges(r)]));
    const out = new Map([...old].map(([k, e]) => [k, {...e}]));
    const was = old.get(key);
    const now = toEdges(newRect);
    out.set(key, now);
    const near = (a, b) => Math.abs(a - b) <= tolerance;
    const others = [...old.keys()].filter(k => k !== key);
    const moved = new Map(others.map(k => [k, new Set()]));

    for (const [lo, hi] of AXES) {
        for (const [edge, across] of [[lo, hi], [hi, lo]]) {
            const from = was[edge], to = now[edge];
            if (from === to)
                continue;
            if (!others.some(k => near(old.get(k)[across], from)))
                continue; // nothing on the other side: an outer edge
            for (const k of others) {
                for (const side of [lo, hi]) {
                    if (near(old.get(k)[side], from)) {
                        out.get(k)[side] = to;
                        moved.get(k).add(side);
                    }
                }
            }
        }
    }

    // Keep neighbours usable: pull back the edge we moved if a cell got too small.
    for (const k of others) {
        const e = out.get(k);
        for (const [lo, hi] of AXES) {
            if (e[hi] - e[lo] >= minSize)
                continue;
            if (moved.get(k).has(lo))
                e[lo] = e[hi] - minSize;
            else if (moved.get(k).has(hi))
                e[hi] = e[lo] + minSize;
        }
    }

    return new Map([...out].map(([k, e]) => [k, toRect(e)]));
}

/**
 * The window's frame need not fill its cell exactly (terminals size in whole characters),
 * so move each cell edge by however far the frame's edge moved.
 */
export function shiftByFrame(cell, frameBefore, frameNow) {
    const c = toEdges(cell), b = toEdges(frameBefore), n = toEdges(frameNow);
    return toRect({l: c.l + n.l - b.l, t: c.t + n.t - b.t, r: c.r + n.r - b.r, b: c.b + n.b - b.b});
}

/** Which windows were laid out together, and their cells. */
export class LinkGroups {
    constructor() {
        this._byWin = new Map(); // win -> group (Map win -> cell), only groups of 2 or more
    }

    /** Start a group from a layout. windows[i] (may be null) has cell rects[i]. */
    set(windows, rects) {
        const group = new Map();
        windows.forEach((w, i) => {
            if (!w)
                return;
            this.remove(w);
            group.set(w, rects[i]);
        });
        if (group.size < 2)
            return;
        for (const w of group.keys())
            this._byWin.set(w, group);
    }

    remove(win) {
        const group = this._byWin.get(win);
        if (!group)
            return;
        this._byWin.delete(win);
        group.delete(win);
        if (group.size < 2)
            for (const w of group.keys())
                this._byWin.delete(w);
    }

    /** @returns {Map|null} the window's group (win -> cell), or null */
    cellsOf(win) {
        return this._byWin.get(win) ?? null;
    }

    /** Store new cells for the members of win's group. */
    update(win, cells) {
        const group = this._byWin.get(win);
        if (!group)
            return;
        for (const [w, r] of cells)
            if (group.has(w))
                group.set(w, r);
    }

    windows() {
        return [...this._byWin.keys()];
    }
}

// Module scope so groups survive the disable/enable of a screen lock.
export const sharedGroups = new LinkGroups();
