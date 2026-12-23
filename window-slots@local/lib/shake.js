// Aero Shake: is the window being shaken while dragged? Pure module (no Shell imports).

/** One axis: counts direction changes of at least `minSwing` px. */
class Axis {
    constructor(minSwing) {
        this._minSwing = minSwing;
        this.reset();
    }

    reset() {
        this._ext = null; // furthest point in the current direction
        this._dir = 0;
        this.turns = []; // times of direction changes
    }

    feed(t, v) {
        if (this._ext === null) {
            this._ext = v;
            return;
        }
        const d = v - this._ext;
        if (this._dir === 0) {
            if (Math.abs(d) >= this._minSwing) {
                this._dir = Math.sign(d);
                this._ext = v;
            }
        } else if (d * this._dir > 0) {
            this._ext = v; // still going the same way
        } else if (Math.abs(d) >= this._minSwing) {
            this.turns.push(t);
            this._dir = -this._dir;
            this._ext = v;
        }
    }
}

export class ShakeDetector {
    /** A shake = `turns` direction changes of `minSwing` px or more within `windowMs`. */
    constructor({minSwing = 40, turns = 4, windowMs = 1000} = {}) {
        this._turns = turns;
        this._windowMs = windowMs;
        this._axes = [new Axis(minSwing), new Axis(minSwing)];
        this._fired = false;
    }

    reset() {
        this._axes.forEach(a => a.reset());
        this._fired = false;
    }

    /** @returns {boolean} true once, when the shake is recognised */
    feed(t, x, y) {
        if (this._fired)
            return false;
        [x, y].forEach((v, i) => {
            const a = this._axes[i];
            a.feed(t, v);
            a.turns = a.turns.filter(tt => t - tt <= this._windowMs);
        });
        if (this._axes.some(a => a.turns.length >= this._turns)) {
            this._fired = true;
            return true;
        }
        return false;
    }
}
