import {test, assertEqual} from './assert.js';
import {searchEmoji} from '../window-slots@local/lib/emoji.js';
import {GROUPS} from '../window-slots@local/lib/emojiData.js';

const LIST = [['😀', 'grinning face'], ['😊', 'smiling face with smiling eyes'], ['❤️', 'red heart'],
    ['💔', 'broken heart'], ['🐶', 'dog face'], ['🌭', 'hot dog']];

test('search matches the start of any word', () =>
    assertEqual(searchEmoji(LIST, 'smil').map(e => e[0]), ['😊']));

test('every word must match', () =>
    assertEqual(searchEmoji(LIST, 'red he').map(e => e[0]), ['❤️']));

test('names starting with the query come first', () =>
    assertEqual(searchEmoji(LIST, 'dog').map(e => e[0]), ['🐶', '🌭']));

test('case and extra spaces do not matter', () =>
    assertEqual(searchEmoji(LIST, '  HEART ').map(e => e[0]), ['❤️', '💔']));

test('empty search finds nothing', () => assertEqual(searchEmoji(LIST, ' '), []));

test('emoji data: nine groups, no skin-tone variants, nothing newer than Emoji 16.0', () => {
    assertEqual(GROUPS.length, 9);
    const all = GROUPS.flatMap(g => g.emoji);
    assertEqual(all.length > 1500, true);
    assertEqual(all.some(([e]) => /[\u{1F3FB}-\u{1F3FF}]/u.test(e)), false);
    assertEqual(all.every(([e, n, v]) => typeof e === 'string' && n.length > 0 && v <= 16), true);
});
