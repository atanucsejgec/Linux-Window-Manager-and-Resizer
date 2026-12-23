// Watches the clipboard for the history, and pastes an item back into an app.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import {ClipHistory} from './clipHistory.js';
import {needsShiftPaste} from './pasteKeys.js';

const CLIPBOARD = Meta.SelectionType.SELECTION_CLIPBOARD;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp'];
const TEXT_TYPES = ['text/plain;charset=utf-8', 'text/plain', 'UTF8_STRING', 'STRING', 'TEXT'];
// Password managers mark secrets with this; they never go into the history.
const SECRET_HINT = 'x-kde-passwordManagerHint';

// Module scope: kept through a screen lock (which disables the extension), gone at logout.
export const sharedClipHistory = new ClipHistory();

export class ClipboardWatcher {
    constructor(history = sharedClipHistory) {
        this._history = history;
        this._cancel = new Gio.Cancellable();
        this._selection = global.display.get_selection();
        this._id = this._selection.connect('owner-changed', (_s, type) => {
            if (type === CLIPBOARD)
                this._read();
        });
    }

    destroy() {
        this._selection.disconnect(this._id);
        this._cancel.cancel();
    }

    _read() {
        const types = this._selection.get_mimetypes(CLIPBOARD);
        if (!types.length || types.includes(SECRET_HINT))
            return;
        // Text wins when both are offered (office apps add a picture of copied cells).
        if (TEXT_TYPES.some(t => types.includes(t))) {
            St.Clipboard.get_default().get_text(St.ClipboardType.CLIPBOARD, (_c, text) => {
                if (text)
                    this._history.add({kind: 'text', text, key: `t:${text}`});
            });
            return;
        }
        const mime = IMAGE_TYPES.find(t => types.includes(t));
        if (!mime)
            return;
        const out = Gio.MemoryOutputStream.new_resizable();
        this._selection.transfer_async(CLIPBOARD, mime, -1, out, this._cancel, (sel, res) => {
            try {
                sel.transfer_finish(res);
                out.close(null);
                const bytes = out.steal_as_bytes();
                if (bytes.get_size() > 0) {
                    const sum = GLib.compute_checksum_for_bytes(GLib.ChecksumType.SHA1, bytes);
                    this._history.add({kind: 'image', mime, bytes, key: `i:${sum}`});
                }
            } catch (e) {
                if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                    console.warn(`[window-slots] could not read a copied picture: ${e.message}`);
            }
        });
    }
}

let _keyboard = null;
const _timeouts = new Set();

/** Put item on the clipboard, then press the app's paste keys in win. */
export function pasteInto(win, item) {
    const clipboard = St.Clipboard.get_default();
    if (item.kind === 'image')
        clipboard.set_content(St.ClipboardType.CLIPBOARD, item.mime, item.bytes);
    else
        clipboard.set_text(St.ClipboardType.CLIPBOARD, item.text);
    if (!win)
        return;
    // Give the app its keyboard focus back (the popup was modal) before the keys arrive.
    const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 120, () => {
        _timeouts.delete(id);
        if (!win.get_compositor_private() || global.display.focus_window !== win)
            return GLib.SOURCE_REMOVE;
        _keyboard ??= Clutter.get_default_backend().get_default_seat()
            .create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
        const keys = [Clutter.KEY_Control_L];
        if (needsShiftPaste(win.get_wm_class()))
            keys.push(Clutter.KEY_Shift_L);
        keys.push(Clutter.KEY_v);
        const t = GLib.get_monotonic_time();
        keys.forEach(k => _keyboard.notify_keyval(t, k, Clutter.KeyState.PRESSED));
        [...keys].reverse().forEach(k => _keyboard.notify_keyval(t, k, Clutter.KeyState.RELEASED));
        return GLib.SOURCE_REMOVE;
    });
    _timeouts.add(id);
}

export function destroyPaste() {
    for (const id of _timeouts)
        GLib.source_remove(id);
    _timeouts.clear();
    _keyboard = null;
}
