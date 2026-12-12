import {test, assertEqual} from './assert.js';
import {pickRecent, pickFromSlots} from '../window-slots@local/lib/pick.js';
import {SlotStore} from '../window-slots@local/lib/slots.js';

const a = {minimized: false}, b = {minimized: true}, c = {minimized: false}, d = {minimized: false};
const name = w => (w === a ? 'a' : w === c ? 'c' : w === d ? 'd' : w);

test('recent skips minimized', () => assertEqual(pickRecent([a, b, c, d], 2).map(name), ['a', 'c']));

test('recent with too few windows', () => assertEqual(pickRecent([b, a], 3).map(name), ['a', null, null]));

test('slots in order', () => {
    const s = new SlotStore();
    s.tag(1, c);
    s.tag(2, a);
    const r = pickFromSlots(s, 2);
    assertEqual(r.windows.map(name), ['c', 'a']);
    assertEqual(r.empty, []);
});

test('slots with gaps', () => {
    const s = new SlotStore();
    s.tag(1, a);
    s.tag(3, c);
    const r = pickFromSlots(s, 3);
    assertEqual(r.windows.map(name), ['a', null, 'c']);
    assertEqual(r.empty, [2]);
});

test('duplicate window fills lowest slot only', () => {
    const s = new SlotStore();
    s.tag(1, a);
    s.tag(2, a);
    const r = pickFromSlots(s, 2);
    assertEqual(r.windows.map(name), ['a', null]);
    assertEqual(r.empty, []);
});

import {pickAround} from '../window-slots@local/lib/pick.js';

test('around: picked window in its cell, last used fills the other', () =>
    assertEqual(pickAround(a, [c, a, d], 2, 0).map(name), ['a', 'c']));

test('around: picked window in the right cell', () =>
    assertEqual(pickAround(a, [a, c, d], 2, 1).map(name), ['c', 'a']));

test('around: three columns, middle picked, others in last-used order', () =>
    assertEqual(pickAround(a, [d, c, a], 3, 1).map(name), ['d', 'a', 'c']));

test('around: minimized skipped, missing windows leave cells empty', () =>
    assertEqual(pickAround(a, [b, a], 3, 2).map(name), [null, null, 'a']));
