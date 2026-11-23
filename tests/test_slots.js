import {test, assertEqual} from './assert.js';
import {SlotStore, sharedStore} from '../window-slots@local/lib/slots.js';

const w1 = {id: 1}, w2 = {id: 2};

test('tag and get', () => {
    const s = new SlotStore();
    s.tag(3, w1);
    assertEqual(s.get(3) === w1, true);
    assertEqual(s.get(4), null);
});

test('retag steals number', () => {
    const s = new SlotStore();
    s.tag(3, w1);
    s.tag(3, w2);
    assertEqual(s.get(3) === w2, true);
    assertEqual(s.slotsOf(w1), []);
});

test('window holds several slots', () => {
    const s = new SlotStore();
    s.tag(5, w1);
    s.tag(2, w1);
    assertEqual(s.slotsOf(w1), [2, 5]);
});

test('remove clears all slots of window', () => {
    const s = new SlotStore();
    s.tag(1, w1);
    s.tag(2, w1);
    s.remove(w1);
    assertEqual([s.get(1), s.get(2)], [null, null]);
});

test('prune drops dead windows', () => {
    const s = new SlotStore();
    s.tag(1, w1);
    s.tag(2, w2);
    s.prune(w => w !== w1);
    assertEqual(s.get(1), null);
    assertEqual(s.get(2) === w2, true);
});

test('entries always nine', () => {
    const s = new SlotStore();
    s.tag(9, w1);
    const e = s.entries();
    assertEqual(e.length, 9);
    assertEqual(e[8].slot, 9);
    assertEqual(e[8].win === w1, true);
    assertEqual(e[0].win, null);
});

test('rejects slot out of range', () => {
    const s = new SlotStore();
    let t = false;
    try {
        s.tag(0, w1);
    } catch {
        t = true;
    }
    assertEqual(t, true);
});

test('sharedStore is a SlotStore', () => assertEqual(sharedStore instanceof SlotStore, true));
