import {test, assertEqual} from './assert.js';
import {ClipHistory} from '../window-slots@local/lib/clipHistory.js';

const t = s => ({kind: 'text', text: s, key: `t:${s}`});
const img = (id, size) => ({kind: 'image', mime: 'image/png', bytes: {get_size: () => size}, key: `i:${id}`});
const keys = h => h.items().map(i => i.key);

test('newest first', () => {
    const h = new ClipHistory();
    h.add(t('a'));
    h.add(t('b'));
    assertEqual(keys(h), ['t:b', 't:a']);
});

test('copying the same thing again moves it to the top', () => {
    const h = new ClipHistory();
    h.add(t('a'));
    h.add(t('b'));
    h.add(t('a'));
    assertEqual(keys(h), ['t:a', 't:b']);
});

test('keeps only the last 30', () => {
    const h = new ClipHistory();
    for (let i = 0; i < 35; i++)
        h.add(t(`x${i}`));
    assertEqual(h.items().length, 30);
    assertEqual(h.items()[0].key, 't:x34');
    assertEqual(h.items()[29].key, 't:x5');
});

test('empty or blank text is not kept', () => {
    const h = new ClipHistory();
    h.add(t(''));
    h.add(t('   \n'));
    assertEqual(h.items().length, 0);
});

test('pictures past the memory limit push out the oldest pictures', () => {
    const h = new ClipHistory({maxImageBytes: 100});
    h.add(img(1, 40));
    h.add(t('keep me'));
    h.add(img(2, 40));
    h.add(img(3, 40));
    assertEqual(keys(h), ['i:3', 'i:2', 't:keep me']);
});

test('a picture bigger than the whole limit is not kept', () => {
    const h = new ClipHistory({maxImageBytes: 100});
    h.add(img(1, 150));
    assertEqual(h.items().length, 0);
});

test('remove and clear', () => {
    const h = new ClipHistory();
    h.add(t('a'));
    h.add(t('b'));
    h.remove('t:a');
    assertEqual(keys(h), ['t:b']);
    h.clear();
    assertEqual(h.items().length, 0);
});
