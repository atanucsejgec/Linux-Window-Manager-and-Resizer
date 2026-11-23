// Temporarily override other components' GSettings and restore them exactly.
// Originals are persisted (via `store`) so a crash without disable() can still be undone
// on the next enable(). Pure module: settings and storage are injected.

const identity = v => v;

// GSettings aborts the whole process on an unknown key, so check first.
// Settings objects without a schema (test fakes) are assumed to have every key.
const hasKey = (settings, key) => !settings.settings_schema || settings.settings_schema.has_key(key);

export class SettingsGuard {
    /**
     * @param {(schemaId: string) => ({get_value(k), set_value(k, v)}|null)} getSettings
     *        returns null when the schema isn't installed
     * @param {{load(): object, save(obj: object): void}} store
     * @param {{serialize?: (v) => any, deserialize?: (s) => any}} [opts]
     */
    constructor(getSettings, store, {serialize = identity, deserialize = identity} = {}) {
        this._getSettings = getSettings;
        this._store = store;
        this._serialize = serialize;
        this._deserialize = deserialize;
    }

    override(schemaId, key, value) {
        const settings = this._getSettings(schemaId);
        if (!settings || !hasKey(settings, key))
            return;
        const saved = {...this._store.load()};
        const id = `${schemaId}::${key}`;
        // If we already hold an original (e.g. after a crash), the current value may be ours.
        if (!(id in saved)) {
            saved[id] = this._serialize(settings.get_value(key));
            this._store.save(saved);
        }
        settings.set_value(key, value);
    }

    restoreAll() {
        const saved = this._store.load();
        for (const [id, original] of Object.entries(saved)) {
            const sep = id.lastIndexOf('::');
            const settings = this._getSettings(id.slice(0, sep));
            const key = id.slice(sep + 2);
            if (settings && hasKey(settings, key))
                settings.set_value(key, this._deserialize(original));
        }
        this._store.save({});
    }
}
