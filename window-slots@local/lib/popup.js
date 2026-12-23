// A centred, keyboard-grabbing popup that closes on Esc or a click outside it.
// Base for the clipboard history and emoji picker.
import Clutter from 'gi://Clutter';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export class ModalPopup {
    constructor() {
        this._box = null;
        this._grab = null;
        this._stageId = 0;
        this.target = null; // the window that had focus when the popup opened
    }

    get isOpen() {
        return this._box !== null;
    }

    /** Subclasses fill `box`; return the actor that should get key focus. */
    build(_box) {
        return null;
    }

    /** Subclasses handle keys here; return true when handled. */
    onKey(_event) {
        return false;
    }

    open() {
        this.close();
        this.target = global.display.focus_window;
        const box = new St.BoxLayout({style_class: 'ws-popup', vertical: true, reactive: true});
        this._box = box;
        const focus = this.build(box);
        Main.uiGroup.add_child(box);
        this.reposition();

        this._grab = Main.pushModal(box);
        (focus ?? box).grab_key_focus();
        box.connect('captured-event', (_a, event) => {
            if (event.type() !== Clutter.EventType.KEY_PRESS)
                return Clutter.EVENT_PROPAGATE;
            if (event.get_key_symbol() === Clutter.KEY_Escape) {
                this.close();
                return Clutter.EVENT_STOP;
            }
            return this.onKey(event) ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE;
        });
        // A click outside: the modal grab routes it to the stage.
        this._stageId = global.stage.connect('button-press-event', (_s, event) => {
            const [x, y] = event.get_coords();
            const [bx, by] = box.get_transformed_position();
            const [bw, bh] = box.get_transformed_size();
            if (x < bx || x >= bx + bw || y < by || y >= by + bh)
                this.close();
            return Clutter.EVENT_PROPAGATE;
        });
    }

    /** Centre on the monitor of the window that had focus. */
    reposition() {
        if (!this._box)
            return;
        const mon = this.target
            ? Main.layoutManager.monitors[this.target.get_monitor()] : Main.layoutManager.primaryMonitor;
        const [, w] = this._box.get_preferred_width(-1);
        const [, h] = this._box.get_preferred_height(w);
        this._box.set_position(mon.x + Math.floor((mon.width - w) / 2), mon.y + Math.floor((mon.height - h) / 3));
    }

    close() {
        if (this._stageId) {
            global.stage.disconnect(this._stageId);
            this._stageId = 0;
        }
        if (this._grab) {
            Main.popModal(this._grab);
            this._grab = null;
        }
        if (this._box) {
            this._box.destroy();
            this._box = null;
        }
    }

    destroy() {
        this.close();
    }
}
