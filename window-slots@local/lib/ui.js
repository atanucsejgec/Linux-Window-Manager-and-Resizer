// On-screen notices and the Super+0 slot overview popup.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {digitFromUnicode} from './keys.js';

const NOTICE_ICON = Gio.ThemedIcon.new('view-grid-symbolic');

/** Short OSD overlay (GNOME's own OSD window, auto-hides after ~1.5 s). */
export function notice(text) {
    Main.osdWindowManager.showAll(NOTICE_ICON, text);
}

export function destroyNotices() {
    Main.osdWindowManager.hideAll?.();
}

export function appNameOf(win) {
    const app = Shell.WindowTracker.get_default().get_window_app(win);
    return app ? app.get_name() : (win.get_wm_class() ?? 'Window');
}

const AUTO_CLOSE_MS = 3000;

export class SlotPopup {
    constructor() {
        this._actor = null;
        this._grab = null;
        this._timeoutId = 0;
    }

    /**
     * @param {Array<{slot:number, win:object|null}>} entries
     * @param {(slot:number) => void} onPick
     */
    open(entries, onPick) {
        this.close();
        const box = new St.BoxLayout({
            style_class: 'osd-window',
            vertical: true,
            style: 'padding: 16px 20px; spacing: 6px; min-width: 420px;',
            reactive: true,
            can_focus: true,
        });
        for (const {slot, win} of entries) {
            const row = new St.BoxLayout({style: 'spacing: 12px;', opacity: win ? 255 : 110});
            row.add_child(new St.Label({
                text: `${slot}`,
                style: 'font-weight: bold; min-width: 1.2em;',
                y_align: Clutter.ActorAlign.CENTER,
            }));
            if (win) {
                const app = Shell.WindowTracker.get_default().get_window_app(win);
                if (app)
                    row.add_child(app.create_icon_texture(24));
                row.add_child(new St.Label({
                    text: `${appNameOf(win)} — ${win.get_title() ?? ''}`,
                    y_align: Clutter.ActorAlign.CENTER,
                }));
            } else {
                row.add_child(new St.Label({text: 'empty', y_align: Clutter.ActorAlign.CENTER}));
            }
            box.add_child(row);
        }

        Main.uiGroup.add_child(box);
        const mon = Main.layoutManager.primaryMonitor;
        const [, natW] = box.get_preferred_width(-1);
        const [, natH] = box.get_preferred_height(natW);
        box.set_position(mon.x + Math.floor((mon.width - natW) / 2), mon.y + Math.floor((mon.height - natH) / 2));
        this._actor = box;

        this._grab = Main.pushModal(box);
        box.grab_key_focus();
        box.connect('key-press-event', (_a, event) => {
            // Ignore key-repeat (e.g. the '0' of Super+0 still held down).
            if (event.get_flags() & Clutter.EventFlags.FLAG_REPEATED)
                return Clutter.EVENT_STOP;
            const slot = digitFromUnicode(event.get_key_unicode());
            this.close();
            if (slot !== null)
                onPick(slot);
            return Clutter.EVENT_STOP;
        });
        box.connect('button-press-event', () => {
            this.close();
            return Clutter.EVENT_STOP;
        });
        // Click outside the panel: the modal grab routes it to the stage.
        this._stageId = global.stage.connect('button-press-event', () => {
            this.close();
            return Clutter.EVENT_STOP;
        });
        this._timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, AUTO_CLOSE_MS, () => {
            this._timeoutId = 0;
            this.close();
            return GLib.SOURCE_REMOVE;
        });
    }

    close() {
        if (this._timeoutId) {
            GLib.source_remove(this._timeoutId);
            this._timeoutId = 0;
        }
        if (this._stageId) {
            global.stage.disconnect(this._stageId);
            this._stageId = 0;
        }
        if (this._grab) {
            Main.popModal(this._grab);
            this._grab = null;
        }
        if (this._actor) {
            this._actor.destroy();
            this._actor = null;
        }
    }

    destroy() {
        this.close();
    }
}
