// Emoji picker (Super+.): type to search, click an emoji (or Enter for the first result)
// to type it into the app you were in.
import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {ModalPopup} from './popup.js';
import {pasteInto} from './clipboard.js';
import {searchEmoji} from './emoji.js';
import {GROUPS} from './emojiData.js';

const COLUMNS = 10;
const MAX_RECENT = 30;
const ALL = GROUPS.flatMap(g => g.emoji);
const _recent = []; // this session only, newest first

export class EmojiPopup extends ModalPopup {
    constructor() {
        super();
        this._shown = [];
        this._tab = 0;
    }

    build(box) {
        this._tab = _recent.length ? -1 : 0; // -1 = recently used
        this._entry = new St.Entry({style_class: 'ws-emoji-search', hint_text: 'Search emoji', can_focus: true,
            x_expand: true});
        this._entry.clutter_text.connect('text-changed', () => this._refresh());
        this._entry.clutter_text.connect('activate', () => this._shown.length && this._pick(this._shown[0]));
        box.add_child(this._entry);

        this._tabs = new St.BoxLayout({style_class: 'ws-emoji-tabs'});
        const tabs = [...(_recent.length ? [[-1, '🕘', 'Recently used']] : []),
            ...GROUPS.map((g, i) => [i, g.emoji[0][0], g.name])];
        for (const [i, glyph, name] of tabs) {
            const b = new St.Button({label: glyph, style_class: 'ws-emoji-tab', accessible_name: name,
                can_focus: false});
            b.connect('clicked', () => {
                this._entry.set_text('');
                this._tab = i;
                this._refresh();
            });
            b._tabIndex = i;
            this._tabs.add_child(b);
        }
        box.add_child(this._tabs);

        this._grid = new St.BoxLayout({vertical: true, style_class: 'ws-emoji-grid'});
        this._scroll = new St.ScrollView({style_class: 'ws-emoji-scroll', hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC, overlay_scrollbars: true});
        this._scroll.set_child(this._grid);
        box.add_child(this._scroll);
        this._name = new St.Label({text: ' ', style_class: 'ws-popup-hint'});
        box.add_child(this._name);
        this._refresh();
        return this._entry;
    }

    _refresh() {
        const query = this._entry.get_text();
        if (query.trim())
            this._shown = searchEmoji(ALL, query);
        else
            this._shown = this._tab === -1 ? [..._recent] : GROUPS[this._tab].emoji;
        for (const b of this._tabs.get_children()) {
            if (!query.trim() && b._tabIndex === this._tab)
                b.add_style_pseudo_class('checked');
            else
                b.remove_style_pseudo_class('checked');
        }
        this._grid.destroy_all_children();
        if (!this._shown.length) {
            this._grid.add_child(new St.Label({text: 'No emoji found', style_class: 'ws-popup-empty'}));
            return;
        }
        let row = null;
        this._shown.forEach((e, i) => {
            if (i % COLUMNS === 0) {
                row = new St.BoxLayout({style_class: 'ws-emoji-row'});
                this._grid.add_child(row);
            }
            const b = new St.Button({label: e[0], style_class: 'ws-emoji', accessible_name: e[1], can_focus: false});
            b.connect('clicked', () => this._pick(e));
            b.connect('notify::hover', () => {
                if (b.hover)
                    this._name.text = e[1];
            });
            row.add_child(b);
        });
        this._name.text = query.trim() ? `${this._shown.length} found · Enter types the first` : ' ';
        this._scroll.vadjustment.value = 0;
    }

    _pick(e) {
        const i = _recent.findIndex(r => r[0] === e[0]);
        if (i >= 0)
            _recent.splice(i, 1);
        _recent.unshift(e);
        _recent.length = Math.min(_recent.length, MAX_RECENT);
        const win = this.target;
        this.close();
        pasteInto(win, {kind: 'text', text: e[0]});
    }
}
