// Emoji search. Pure module (no Shell imports).

const words = s => s.toLowerCase().split(/[\s:,.'’“”()-]+/).filter(Boolean);

/**
 * @param {Array<[string, string]>} list [emoji, name, …]
 * @param {string} query every word must start a word of the name
 * @param {number} [limit]
 * @returns the matches; names whose first word matches come first
 */
export function searchEmoji(list, query, limit = 200) {
    const q = words(query);
    if (!q.length)
        return [];
    const first = [], rest = [];
    for (const e of list) {
        const w = words(e[1]);
        if (!q.every(part => w.some(x => x.startsWith(part))))
            continue;
        (w[0].startsWith(q[0]) ? first : rest).push(e);
        if (first.length >= limit)
            break;
    }
    return first.concat(rest).slice(0, limit);
}
