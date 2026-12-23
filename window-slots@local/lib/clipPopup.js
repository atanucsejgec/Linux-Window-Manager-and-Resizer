// Clipboard history popup (Super+V): click an item, or use ↑ ↓ Enter / 1–9, to paste it.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {ModalPopup} from './popup.js';
import {pasteInto, sharedClipHistory} from './clipboard.js';
import {digitFromUnicode} from './keys.js';

const PREVIEW_CHARS = 160;

export class ClipPopup extends ModalPopup {
    constructor(history = sharedClipHistory) {
        super();
        this._history = history;
        this._rows = [];
        this._selected = 0;
    }

    build(box) {
        const items = this._history.items();
        const header = new St.BoxLayout({style_class: 'ws-popup-header'});
        header.add_child(new St.Label({text: 'Clipboard', style_class: 'ws-popup-title',
            x_expand: true, y_align: Clutter.ActorAlign.CENTER}));
        if (items.length) {
            const clear = new St.Button({label: 'Clear all', style_class: 'ws-popup-button', can_focus: true});
            clear.connect('clicked', () => {
                this._history.clear();
                this.close();
            });
            header.add_child(clear);
        }
        box.add_child(header);

        if (!items.length) {
            box.add_child(new St.Label({text: 'Nothing copied yet. Copy some text or a picture.',
                style_class: 'ws-popup-empty'}));
            return null;
        }
        const list = new St.BoxLayout({vertical: true, style_class: 'ws-clip-list'});
        this._rows = items.map((item, i) => {
            const row = new St.Button({style_class: 'ws-clip-row', can_focus: true, x_expand: true,
                accessible_name: item.kind === 'image' ? `Picture ${i + 1}` : item.text.slice(0, 80)});
            const content = new St.BoxLayout({style: 'spacing: 10px;', x_expand: true});
            content.add_child(new St.Label({text: i < 9 ? `${i + 1}` : ' ', style_class: 'ws-clip-index',
                y_align: Clutter.ActorAlign.CENTER}));
            if (item.kind === 'image') {
                content.add_child(new St.Icon({gicon: new Gio.BytesIcon({bytes: item.bytes}),
                    icon_size: 96, style_class: 'ws-clip-image'}));
                content.add_child(new St.Label({text: 'Picture', y_align: Clutter.ActorAlign.CENTER,
                    style_class: 'ws-clip-kind'}));
            } else {
                const oneLine = item.text.trim().slice(0, PREVIEW_CHARS).replace(/\s*\n\s*/g, ' ⏎ ');
                const label = new St.Label({text: oneLine, x_expand: true, y_align: Clutter.ActorAlign.CENTER});
                label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
                content.add_child(label);
            }
            row.set_child(content);
            row.connect('clicked', () => this._paste(i));
            row.connect('notify::hover', () => row.hover && this._select(i));
            list.add_child(row);
            return row;
        });
        const scroll = new St.ScrollView({style_class: 'ws-clip-scroll', hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC, overlay_scrollbars: true});
        scroll.set_child(list);
        box.add_child(scroll);
        box.add_child(new St.Label({text: '↑ ↓ choose · Enter or 1–9 paste · Delete remove · Esc close',
            style_class: 'ws-popup-hint'}));
        this._select(0);
        return this._rows[0];
    }

    onKey(event) {
        const sym = event.get_key_symbol();
        if (!this._rows.length)
            return false;
        if (sym === Clutter.KEY_Down || sym === Clutter.KEY_Up) {
            const n = this._rows.length;
            this._select((this._selected + (sym === Clutter.KEY_Down ? 1 : n - 1)) % n);
            this._rows[this._selected].grab_key_focus();
            return true;
        }
        if (sym === Clutter.KEY_Return || sym === Clutter.KEY_KP_Enter) {
            this._paste(this._selected);
            return true;
        }
        if (sym === Clutter.KEY_Delete) {
            const item = this._history.items()[this._selected];
            if (item) {
                this._history.remove(item.key);
                this.open(); // rebuild with the same target window
            }
            return true;
        }
        const digit = digitFromUnicode(event.get_key_unicode());
        if (digit !== null && digit >= 1 && digit <= this._rows.length) {
            this._paste(digit - 1);
            return true;
        }
        return false;
    }

    _select(i) {
        this._rows[this._selected]?.remove_style_pseudo_class('selected');
        this._selected = i;
        this._rows[i]?.add_style_pseudo_class('selected');
    }

    _paste(i) {
        const item = this._history.items()[i];
        const win = this.target;
        this.close();
        if (item)
            pasteInto(win, item);
    }
}
