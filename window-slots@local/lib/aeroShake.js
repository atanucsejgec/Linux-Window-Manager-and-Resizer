// Aero Shake: shake a window by its title bar to minimize every other window on the
// workspace; shake it again to bring them back. Detection math is in shake.js.
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';

import {ShakeDetector} from './shake.js';
import {isTaggable} from './actions.js';

export class AeroShake {
    constructor() {
        this._grab = null;
        this._restore = null; // {win, others}: what the last shake minimized
        this._ids = [
            global.display.connect('grab-op-begin', (_d, win) => this._begin(win)),
            global.display.connect('grab-op-end', () => this._end()),
        ];
    }

    destroy() {
        for (const id of this._ids)
            global.display.disconnect(id);
        this._ids = [];
        this._end();
        this._restore = null;
    }

    _begin(win) {
        this._end();
        if (!isTaggable(win))
            return;
        const f = win.get_frame_rect();
        this._grab = {
            win,
            width: f.width,
            height: f.height,
            detector: new ShakeDetector(),
            id: win.connect('position-changed', () => this._moved()),
        };
    }

    _moved() {
        const g = this._grab;
        const f = g.win.get_frame_rect();
        if (f.width !== g.width || f.height !== g.height)
            return; // a resize from the left or top edge, not a drag
        if (g.detector.feed(GLib.get_monotonic_time() / 1000, f.x, f.y))
            this._shake(g.win);
    }

    _end() {
        if (this._grab) {
            this._grab.win.disconnect(this._grab.id);
            this._grab = null;
        }
    }

    _shake(win) {
        const r = this._restore;
        this._restore = null;
        if (r && r.win === win) {
            for (const w of r.others)
                if (w.get_compositor_private() && w.minimized)
                    w.unminimize();
            return;
        }
        const ws = global.workspace_manager.get_active_workspace();
        const others = global.display.get_tab_list(Meta.TabList.NORMAL, ws)
            .filter(w => w !== win && !w.minimized && w.can_minimize());
        for (const w of others)
            w.minimize();
        if (others.length)
            this._restore = {win, others};
    }
}
