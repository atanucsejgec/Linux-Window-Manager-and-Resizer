// Choose which windows fill a layout's cells. Pure module (no Shell imports).

/**
 * @param {object[]} mruWindows windows, most recently used first
 * @param {number} n number of cells
 * @returns {Array<object|null>} exactly n entries; minimized windows skipped
 */
export function pickRecent(mruWindows, n) {
    const picked = mruWindows.filter(w => !w.minimized).slice(0, n);
    while (picked.length < n)
        picked.push(null);
    return picked;
}

/**
 * Cell i gets slot i+1. A window already used by an earlier cell leaves the later cell empty.
 *
 * @param {import('./slots.js').SlotStore} store
 * @param {number} n number of cells
 * @returns {{windows: Array<object|null>, empty: number[]}} empty = slot numbers with no window
 */
export function pickFromSlots(store, n) {
    const windows = [], empty = [], used = new Set();
    for (let slot = 1; slot <= n; slot++) {
        const w = store.get(slot);
        if (!w) {
            empty.push(slot);
            windows.push(null);
        } else if (used.has(w)) {
            windows.push(null);
        } else {
            used.add(w);
            windows.push(w);
        }
    }
    return {windows, empty};
}
