import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {computeCells, SHAPES} from './lib/geometry.js';
import {sharedStore} from './lib/slots.js';
import {pickRecent, pickFromSlots, pickAround} from './lib/pick.js';
import {SettingsGuard} from './lib/settingsGuard.js';
import {isTaggable, activate, workAreaFor, applyLayout, cancelPending} from './lib/actions.js';
import {notice, destroyNotices, appNameOf, SlotPopup} from './lib/ui.js';
import {LinkedResize} from './lib/linkResize.js';
import {Flyout} from './lib/flyout.js';
import {HoverWatch} from './lib/hoverWatch.js';
import {AeroShake} from './lib/aeroShake.js';
import {ClipboardWatcher, destroyPaste} from './lib/clipboard.js';
import {ClipPopup} from './lib/clipPopup.js';
import {EmojiPopup} from './lib/emojiPopup.js';

const SHELL_KEYS = 'org.gnome.shell.keybindings';
const TILING_ASSISTANT = 'org.gnome.shell.extensions.tiling-assistant';
const IBUS_EMOJI = 'org.freedesktop.ibus.panel.emoji';
const DASH_TO_PANEL_UUID = 'dash-to-panel@jderose9.github.com';

function lookupSettings(schemaId) {
    const schema = Gio.SettingsSchemaSource.get_default().lookup(schemaId, true);
    return schema ? new Gio.Settings({settings_schema: schema}) : null;
}

export default class WindowSlotsExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._bindings = [];
        this._windowSignals = new Map(); // win -> handler id for 'unmanaged'
        this._popup = new SlotPopup();
        this._linked = new LinkedResize();
        this._flyout = new Flyout({
            onPick: (win, shapeId, i) => this._snapTo(win, shapeId, i),
            onPin: win => this._toggleAbove(win),
        });
        this._hover = new HoverWatch(this._flyout);
        this._shake = new AeroShake();
        this._clipWatch = new ClipboardWatcher();
        this._clipPopup = new ClipPopup();
        this._emojiPopup = new EmojiPopup();

        this._guard = new SettingsGuard(lookupSettings, {
            load: () => {
                try {
                    return JSON.parse(this._settings.get_string('saved-overrides') || '{}');
                } catch {
                    return {};
                }
            },
            save: obj => this._settings.set_string('saved-overrides', JSON.stringify(obj)),
        }, {
            serialize: v => v.print(true),
            deserialize: s => GLib.Variant.parse(null, s, null, null),
        });
        const emptyKeys = new GLib.Variant('as', []);
        for (let n = 1; n <= 9; n++)
            this._guard.override(SHELL_KEYS, `switch-to-application-${n}`, emptyKeys);
        this._guard.override(TILING_ASSISTANT, 'disable-tile-groups', new GLib.Variant('b', true));
        this._guard.override(TILING_ASSISTANT, 'enable-raise-tile-group', new GLib.Variant('b', false));
        // Super+V becomes clipboard history; the notification list keeps Super+M.
        this._guard.override(SHELL_KEYS, 'toggle-message-tray', new GLib.Variant('as', ['<Super>m']));
        // IBus swallows Super+. for its own emoji typing; leave it Super+; so our picker opens.
        this._guard.override(IBUS_EMOJI, 'hotkey', new GLib.Variant('as', ['<Super>semicolon']));

        for (let n = 1; n <= 9; n++) {
            this._bind(`slot-tag-${n}`, () => this._tag(n));
            this._bind(`slot-go-${n}`, () => this._go(n));
        }
        this._bind('slot-overview', () => this._popup.open(sharedStore.entries(), n => this._go(n)));
        this._bind('keep-on-top', () => this._toggleAbove());
        this._bind('clipboard-history', () => this._showOnly(this._clipPopup));
        this._bind('emoji-picker', () => this._showOnly(this._emojiPopup));
        for (const id of Object.keys(SHAPES).map(Number)) {
            this._bind(`layout-recent-${id}`, () => this._layoutRecent(id));
            this._bind(`layout-slots-${id}`, () => this._layoutSlots(id));
        }

        // Keep slots in sync with windows that close (tags survive lock via module scope).
        sharedStore.prune(w => !!w.get_compositor_private());
        for (const {win} of sharedStore.entries())
            if (win)
                this._watch(win);

        this._warnDashToPanel();
    }

    disable() {
        for (const name of this._bindings)
            Main.wm.removeKeybinding(name);
        this._bindings = [];
        for (const [win, id] of this._windowSignals)
            win.disconnect(id);
        this._windowSignals.clear();
        this._popup.destroy();
        this._popup = null;
        for (const p of [this._emojiPopup, this._clipPopup, this._clipWatch, this._shake])
            p.destroy();
        this._emojiPopup = this._clipPopup = this._clipWatch = this._shake = null;
        destroyPaste();
        this._hover.destroy();
        this._hover = null;
        this._flyout.destroy();
        this._flyout = null;
        this._linked.destroy();
        this._linked = null;
        cancelPending();
        destroyNotices();
        this._guard.restoreAll();
        this._guard = null;
        this._settings = null;
        // sharedStore deliberately kept: screen lock disables/enables us.
    }

    _bind(name, handler) {
        Main.wm.addKeybinding(name, this._settings, Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW, handler);
        this._bindings.push(name);
    }

    _watch(win) {
        if (this._windowSignals.has(win))
            return;
        const id = win.connect('unmanaged', () => {
            sharedStore.remove(win);
            this._windowSignals.delete(win);
        });
        this._windowSignals.set(win, id);
    }

    _tag(n) {
        const win = global.display.focus_window;
        if (!isTaggable(win)) {
            notice("Can't tag this window");
            return;
        }
        sharedStore.tag(n, win);
        this._watch(win);
        notice(`Slot ${n} → ${appNameOf(win)} — ${win.get_title() ?? ''}`);
    }

    _go(n) {
        const win = sharedStore.get(n);
        if (!win) {
            notice(`Slot ${n} is empty`);
            return;
        }
        activate(win);
    }

    _layoutRecent(id) {
        const ws = global.workspace_manager.get_active_workspace();
        const mru = global.display.get_tab_list(Meta.TabList.NORMAL, ws);
        const rects = computeCells(id, workAreaFor(global.display.focus_window ?? mru[0] ?? null));
        const windows = pickRecent(mru, rects.length);
        applyLayout(windows, rects, ws);
        this._linked.link(windows, rects);
    }

    _layoutSlots(id) {
        const ws = global.workspace_manager.get_active_workspace();
        const rects = computeCells(id, workAreaFor(global.display.focus_window));
        const {windows, empty} = pickFromSlots(sharedStore, rects.length);
        applyLayout(windows, rects, ws);
        this._linked.link(windows, rects);
        if (empty.length === 1)
            notice(`Slot ${empty[0]} is empty`);
        else if (empty.length > 1)
            notice(`Slots ${empty.join(', ')} are empty`);
    }

    /** Snap panel pick: win into cell i, the last-used windows into the other cells. */
    _snapTo(win, shapeId, i) {
        const ws = global.workspace_manager.get_active_workspace();
        const rects = computeCells(shapeId, workAreaFor(win));
        const mru = global.display.get_tab_list(Meta.TabList.NORMAL, ws);
        const windows = pickAround(win, mru, rects.length, i);
        applyLayout(windows, rects, ws);
        this._linked.link(windows, rects);
        activate(win);
    }

    /** Pin or unpin `win` (default: the focused window) above all others. */
    _toggleAbove(win = global.display.focus_window) {
        if (!isTaggable(win)) {
            notice("Can't keep this window on top");
            return;
        }
        if (win.is_above()) {
            win.unmake_above();
            notice('Always on top: off');
        } else {
            win.make_above();
            notice('Always on top: on');
        }
    }

    /** Open one popup, closing the others first. */
    _showOnly(popup) {
        for (const p of [this._clipPopup, this._emojiPopup, this._popup])
            if (p !== popup)
                p.close();
        popup.open();
    }

    _warnDashToPanel() {
        const ext = Main.extensionManager.lookup(DASH_TO_PANEL_UUID);
        if (!ext || ext.state !== 1 /* ExtensionState.ACTIVE */)
            return;
        try {
            const src = Gio.SettingsSchemaSource.new_from_directory(
                ext.path + '/schemas', Gio.SettingsSchemaSource.get_default(), false);
            const schema = src.lookup('org.gnome.shell.extensions.dash-to-panel', true);
            if (schema && new Gio.Settings({settings_schema: schema}).get_boolean('hot-keys')) {
                console.warn('[window-slots] Dash to Panel hotkeys are on');
                notice('Dash to Panel hotkeys are on — they may clash with Window Slots');
            }
        } catch (e) {
            console.warn(`[window-slots] could not read Dash to Panel settings: ${e.message}`);
        }
    }
}
