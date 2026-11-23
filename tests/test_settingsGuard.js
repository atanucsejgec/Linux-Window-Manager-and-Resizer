import {test, assertEqual} from './assert.js';
import {SettingsGuard} from '../window-slots@local/lib/settingsGuard.js';

const SCHEMA = 'org.gnome.shell.keybindings';
const KEY = 'switch-to-application-1';

function fakeSettings(values) {
    return {values, get_value(k) { return this.values[k]; }, set_value(k, v) { this.values[k] = v; }};
}
function fakeStore() {
    return {data: {}, load() { return this.data; }, save(o) { this.data = o; }};
}

test('override then restore', () => {
    const s = fakeSettings({[KEY]: ['<Super>1']});
    const store = fakeStore();
    const g = new SettingsGuard(id => (id === SCHEMA ? s : null), store);
    g.override(SCHEMA, KEY, []);
    assertEqual(s.values[KEY], []);
    g.restoreAll();
    assertEqual(s.values[KEY], ['<Super>1']);
    assertEqual(store.data, {});
});

test('missing schema is skipped', () => {
    const store = fakeStore();
    const g = new SettingsGuard(() => null, store);
    g.override('org.example.missing', 'k', true);
    g.restoreAll();
    assertEqual(store.data, {});
});

test('guard keeps first originals across restart', () => {
    const s = fakeSettings({[KEY]: ['<Super>1']});
    const store = fakeStore();
    const a = new SettingsGuard(() => s, store);
    a.override(SCHEMA, KEY, []);
    // crash: a.restoreAll() never runs; settings still overridden
    const b = new SettingsGuard(() => s, store);
    b.override(SCHEMA, KEY, []);
    b.restoreAll();
    assertEqual(s.values[KEY], ['<Super>1']);
});

test('restore is idempotent', () => {
    const s = fakeSettings({[KEY]: ['<Super>1']});
    const g = new SettingsGuard(() => s, fakeStore());
    g.override(SCHEMA, KEY, []);
    g.restoreAll();
    g.restoreAll();
    assertEqual(s.values[KEY], ['<Super>1']);
});

test('serializer is used for saved originals', () => {
    const s = fakeSettings({[KEY]: ['<Super>1']});
    const store = fakeStore();
    const g = new SettingsGuard(() => s, store,
        {serialize: v => JSON.stringify(v), deserialize: t => JSON.parse(t)});
    g.override(SCHEMA, KEY, []);
    assertEqual(store.data, {[`${SCHEMA}::${KEY}`]: '["<Super>1"]'});
    g.restoreAll();
    assertEqual(s.values[KEY], ['<Super>1']);
});

test('missing key is skipped', () => {
    let read = false;
    const s = {
        settings_schema: {has_key: k => k === 'other'},
        get_value() { read = true; return true; },
        set_value() { throw new Error('must not write'); },
    };
    const store = fakeStore();
    const g = new SettingsGuard(() => s, store);
    g.override('org.example', 'gone-key', false);
    g.restoreAll();
    assertEqual([read, store.data], [false, {}]);
});
