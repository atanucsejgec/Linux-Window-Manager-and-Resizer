// Key helpers. Pure module (no Shell imports).

/**
 * Slot number for a key's unicode text (Clutter's get_key_unicode() returns a 1-char string).
 * @param {string|null} ch
 * @returns {number|null} 1–9, or null for any other key
 */
export function digitFromUnicode(ch) {
    return typeof ch === 'string' && /^[1-9]$/.test(ch) ? Number(ch) : null;
}
