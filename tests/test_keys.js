import {test, assertEqual} from './assert.js';
import {digitFromUnicode} from '../window-slots@local/lib/keys.js';

test('digit string maps to slot', () => assertEqual(['1', '3', '9'].map(digitFromUnicode), [1, 3, 9]));
test('non-slot keys map to null', () => assertEqual(['0', 'a', '\x1b', '', null].map(digitFromUnicode), [null, null, null, null, null]));
