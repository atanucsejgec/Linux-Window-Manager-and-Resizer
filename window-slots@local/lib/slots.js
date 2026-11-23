// Slot number (1–9) → window. Pure module (no Shell imports).

export class SlotStore {
    constructor() {
        this._slots = new Map();
    }

    tag(slot, win) {
        if (!Number.isInteger(slot) || slot < 1 || slot > 9)
            throw new Error(`Slot out of range: ${slot}`);
        this._slots.set(slot, win);
    }

    get(slot) {
        return this._slots.get(slot) ?? null;
    }

    slotsOf(win) {
        return [...this._slots].filter(([, w]) => w === win).map(([s]) => s).sort((a, b) => a - b);
    }

    remove(win) {
        for (const s of this.slotsOf(win))
            this._slots.delete(s);
    }

    prune(isAlive) {
        for (const [s, w] of [...this._slots])
            if (!isAlive(w))
                this._slots.delete(s);
    }

    entries() {
        return Array.from({length: 9}, (_, i) => ({slot: i + 1, win: this.get(i + 1)}));
    }
}

// Module-scope singleton: survives the extension's disable()/enable() on screen lock,
// because GNOME Shell doesn't reload the module.
export const sharedStore = new SlotStore();
