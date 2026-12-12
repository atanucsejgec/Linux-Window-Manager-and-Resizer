// Watches the mouse: resting on a window's top-right corner opens the snap panel.
// GNOME Shell can't see app-drawn title-bar buttons, so we go by position instead.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Dwell, inHotZone} from './hover.js';
import {isTaggable} from './actions.js';

const TICK_MS = 100;
// While the panel is open, check often: the app gets clicks on its own buttons directly, so
// the only way to see a quick click there is to catch the button held down.
const OPEN_TICK_MS = 15;
const AWAY_MS = 300; // this long off the corner and the panel closes
const BUTTONS = Clutter.ModifierType.BUTTON1_MASK | Clutter.ModifierType.BUTTON2_MASK |
    Clutter.ModifierType.BUTTON3_MASK;

/** The topmost window (of any kind) under (x, y), or null. */
function windowAt(x, y) {
    const actors = global.get_window_actors();
    for (let i = actors.length - 1; i >= 0; i--) {
        const a = actors[i];
        const w = a.get_meta_window();
        if (!a.visible || !w || w.minimized)
            continue;
        const f = w.get_frame_rect();
        if (x >= f.x && x < f.x + f.width && y >= f.y && y < f.y + f.height)
            return w;
    }
    return null;
}

/** The window whose corner (x, y) is on, if the panel may open for it. */
function cornerTarget(x, y) {
    const w = windowAt(x, y);
    if (!w || !isTaggable(w) || w.is_fullscreen())
        return null;
    return inHotZone(w.get_frame_rect(), x, y) ? w : null;
}

export class HoverWatch {
    /** @param {import('./flyout.js').Flyout} flyout */
    constructor(flyout) {
        this._flyout = flyout;
        this._dwell = new Dwell();
        this._away = 0;
        this._wasOpen = false;
        this._needLeave = false; // after the panel closes, leave the corner before it can reopen
        this._id = 0;
        this._schedule(TICK_MS);
    }

    _schedule(ms) {
        if (this._id)
            GLib.source_remove(this._id);
        this._ms = ms;
        this._id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._tick();
            const want = this._flyout.isOpen ? OPEN_TICK_MS : TICK_MS;
            if (want === this._ms)
                return GLib.SOURCE_CONTINUE;
            this._id = 0;
            this._schedule(want);
            return GLib.SOURCE_REMOVE;
        });
    }

    destroy() {
        if (this._id) {
            GLib.source_remove(this._id);
            this._id = 0;
        }
    }

    _tick() {
        const [x, y, mods] = global.get_pointer();
        const pressed = (mods & BUTTONS) !== 0;
        const busy = Main.overview.visible || Main.modalCount > 0 || Main.sessionMode.isLocked;

        if (this._flyout.isOpen) {
            if (busy) {
                this._close(); // overview, Alt+Tab or lock screen came up
            } else if (this._flyout.contains(x, y)) {
                this._away = 0;
            } else if (pressed) {
                this._close(); // a click anywhere else
            } else if (cornerTarget(x, y) === this._flyout.window) {
                this._away = 0;
            } else if ((this._away += this._ms) >= AWAY_MS) {
                this._close();
            }
            return;
        }
        if (this._wasOpen) {
            // Closed by a pick, Esc or the window changing.
            this._wasOpen = false;
            this._needLeave = true;
            this._dwell.reset();
        }

        const target = busy ? null : cornerTarget(x, y);
        if (this._needLeave) {
            if (target)
                return;
            this._needLeave = false;
        }
        const win = this._dwell.step(GLib.get_monotonic_time() / 1000, x, y, pressed, target);
        if (win) {
            this._flyout.open(win);
            this._wasOpen = true;
            this._away = 0;
        }
    }

    _close() {
        this._flyout.close();
        this._wasOpen = false;
        this._needLeave = true;
        this._dwell.reset();
    }
}
