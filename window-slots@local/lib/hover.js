// When to open the snap panel, and where. Pure module (no Shell imports).

export const HOT_W = 150;
export const HOT_H = 48;

/** Is (px, py) in the frame's top-right corner, where the title-bar buttons usually are? */
export function inHotZone(frame, px, py) {
    const right = frame.x + frame.width;
    return px >= right - HOT_W && px < right && py >= frame.y && py < frame.y + HOT_H;
}

/** Fires once the pointer has rested on the same target long enough. */
export class Dwell {
    constructor({dwellMs = 500, jitter = 4} = {}) {
        this._dwellMs = dwellMs;
        this._jitter = jitter;
        this.reset();
    }

    reset() {
        this._target = null;
        this._since = 0;
        this._x = 0;
        this._y = 0;
        this._fired = false;
    }

    /** @returns the target when it should open now, otherwise null */
    step(now, px, py, buttonsDown, target) {
        if (buttonsDown || target === null) {
            this.reset();
            return null;
        }
        const moved = Math.hypot(px - this._x, py - this._y) >= this._jitter;
        if (target !== this._target || moved) {
            this._target = target;
            this._since = now;
            this._x = px;
            this._y = py;
            this._fired = false;
            return null;
        }
        if (this._fired || now - this._since < this._dwellMs)
            return null;
        this._fired = true;
        return target;
    }
}

/** Panel's top-left: under the hot zone, right-aligned with the window, inside `area`. */
export function panelPosition(frame, panel, area) {
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
    return {
        x: clamp(frame.x + frame.width - panel.width, area.x, area.x + area.width - panel.width),
        y: clamp(frame.y + HOT_H, area.y, area.y + area.height - panel.height),
    };
}
