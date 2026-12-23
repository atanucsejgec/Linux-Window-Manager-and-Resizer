// Clipboard history, kept in memory only (gone at logout). Pure module (no Shell imports).

/**
 * Items: {kind: 'text', text, key} or {kind: 'image', mime, bytes (GLib.Bytes), key}.
 * `key` identifies the content, so copying the same thing again moves it to the top.
 */
export class ClipHistory {
    constructor({max = 30, maxImageBytes = 64 * 1024 * 1024} = {}) {
        this._max = max;
        this._maxImageBytes = maxImageBytes;
        this._items = [];
    }

    add(item) {
        if (item.kind === 'text' && !item.text?.trim())
            return;
        if (item.kind === 'image' && item.bytes.get_size() > this._maxImageBytes)
            return;
        this.remove(item.key);
        this._items.unshift(item);
        this._items.length = Math.min(this._items.length, this._max);
        let imageBytes = this._imageBytes();
        for (let i = this._items.length - 1; i >= 0 && imageBytes > this._maxImageBytes; i--) {
            if (this._items[i].kind === 'image') {
                imageBytes -= this._items[i].bytes.get_size();
                this._items.splice(i, 1);
            }
        }
    }

    remove(key) {
        this._items = this._items.filter(i => i.key !== key);
    }

    clear() {
        this._items = [];
    }

    /** Newest first. */
    items() {
        return [...this._items];
    }

    _imageBytes() {
        return this._items.reduce((n, i) => n + (i.kind === 'image' ? i.bytes.get_size() : 0), 0);
    }
}
