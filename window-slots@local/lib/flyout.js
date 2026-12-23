// The snap panel: the five layout shapes as small pictures; click a part to put the window
// there. Opened by hoverWatch.js. Not unit-testable outside GNOME Shell (math is in hover.js).
import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {SHAPES} from './geometry.js';
import {panelPosition} from './hover.js';

const THUMB_W = 96, THUMB_H = 60, GAP = 3;
const ROWS = [[1, 2, 3], [4, 5]];

export class Flyout {
    /**
     * @param {{onPick: (win, shapeId: number, cellIndex: number) => void, onPin: (win) => void}} opts
     */
    constructor({onPick, onPin}) {
        this._onPick = onPick;
        this._onPin = onPin;
        this._actor = null;
        this._win = null;
        this._winIds = [];
        this._escAction = 0;
        this._accelId = 0;
        this._displayIds = [];
    }

    get isOpen() {
        return this._actor !== null;
    }

    get window() {
        return this._win;
    }

    open(win) {
        this.close();
        this._win = win;
        const box = new St.BoxLayout({style_class: 'ws-flyout', vertical: true, reactive: true});
        for (const row of ROWS) {
            const line = new St.BoxLayout({style_class: 'ws-flyout-row'});
            for (const id of row)
                line.add_child(this._shape(id));
            box.add_child(line);
        }
        box.add_child(this._pinButton(win));
        Main.layoutManager.addTopChrome(box);
        this._actor = box;

        const f = win.get_frame_rect();
        const a = win.get_work_area_current_monitor();
        const [, w] = box.get_preferred_width(-1);
        const [, h] = box.get_preferred_height(w);
        const {x, y} = panelPosition({x: f.x, y: f.y, width: f.width, height: f.height},
            {width: w, height: h}, {x: a.x, y: a.y, width: a.width, height: a.height});
        box.set_position(x, y);

        const close = () => this.close();
        this._winIds = ['unmanaged', 'position-changed', 'size-changed']
            .map(sig => win.connect(sig, close));
        this._grabEscape();
        // App menus are new windows: never sit on top of one. Focus moving away closes it too.
        this._displayIds = [
            global.display.connect('window-created', close),
            global.display.connect('notify::focus-window', close),
        ];
    }

    /** Is (x, y) on the panel? */
    contains(x, y) {
        if (!this._actor)
            return false;
        const [ax, ay] = this._actor.get_transformed_position();
        const [w, h] = this._actor.get_transformed_size();
        return x >= ax && x < ax + w && y >= ay && y < ay + h;
    }

    close() {
        for (const id of this._displayIds)
            global.display.disconnect(id);
        this._displayIds = [];
        if (this._accelId) {
            global.display.disconnect(this._accelId);
            this._accelId = 0;
        }
        if (this._escAction) {
            global.display.ungrab_accelerator(this._escAction);
            Main.wm.allowKeybinding(Meta.external_binding_name_for_action(this._escAction), Shell.ActionMode.NONE);
            this._escAction = 0;
        }
        for (const id of this._winIds)
            this._win.disconnect(id);
        this._winIds = [];
        this._win = null;
        if (this._actor) {
            Main.layoutManager.removeChrome(this._actor);
            this._actor.destroy();
            this._actor = null;
        }
    }

    destroy() {
        this.close();
    }

    /** "Keep on top" toggle; lit while the window is pinned. */
    _pinButton(win) {
        const pinned = win.is_above();
        const button = new St.Button({
            style_class: 'ws-flyout-pin',
            label: pinned ? '📌  On top: on' : '📌  Keep on top',
            toggle_mode: true,
            checked: pinned,
            can_focus: false,
            x_align: Clutter.ActorAlign.START,
            accessible_name: pinned ? 'Stop keeping this window on top' : 'Keep this window on top',
        });
        button.connect('clicked', () => {
            const w = this._win;
            this.close();
            if (w)
                this._onPin(w);
        });
        return button;
    }

    _shape(id) {
        const thumb = new St.Widget({
            style_class: 'ws-flyout-shape',
            layout_manager: new Clutter.FixedLayout(),
            width: THUMB_W,
            height: THUMB_H,
        });
        SHAPES[id].cells.forEach(([x0, y0, x1, y1], i) => {
            const cell = new St.Button({
                style_class: 'ws-flyout-cell',
                track_hover: true,
                can_focus: false,
                accessible_name: `${SHAPES[id].name}, part ${i + 1}`,
                x: Math.round(x0 * THUMB_W) + GAP,
                y: Math.round(y0 * THUMB_H) + GAP,
                width: Math.round((x1 - x0) * THUMB_W) - 2 * GAP,
                height: Math.round((y1 - y0) * THUMB_H) - 2 * GAP,
            });
            cell.connect('clicked', () => {
                const win = this._win;
                this.close();
                if (win)
                    this._onPick(win, id, i);
            });
            thumb.add_child(cell);
        });
        return thumb;
    }

    // The app keeps keyboard focus while the panel is open, so Esc is grabbed only meanwhile.
    _grabEscape() {
        const action = global.display.grab_accelerator('Escape', Meta.KeyBindingFlags.NONE);
        if (action === Meta.KeyBindingAction.NONE)
            return;
        this._escAction = action;
        Main.wm.allowKeybinding(Meta.external_binding_name_for_action(action), Shell.ActionMode.NORMAL);
        this._accelId = global.display.connect('accelerator-activated', (_d, act) => {
            if (act === this._escAction)
                this.close();
        });
    }
}
