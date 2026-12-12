import {test, assertEqual} from './assert.js';
import {inHotZone, Dwell, panelPosition} from '../window-slots@local/lib/hover.js';

const FRAME = {x: 100, y: 50, width: 800, height: 600};

test('hot zone is the frame\'s top-right 150 x 48', () => {
    assertEqual(inHotZone(FRAME, 850, 60), true);
    assertEqual(inHotZone(FRAME, 749, 60), false); // left of the zone
    assertEqual(inHotZone(FRAME, 850, 98), false); // below the zone
    assertEqual(inHotZone(FRAME, 900, 60), false); // right of the frame
});

// Feed [t, x, y, buttons, target] steps; collect what each returns.
const feed = (d, steps) => steps.map(([t, x, y, b, target]) => d.step(t, x, y, b, target));

test('opens after resting, once', () => {
    const d = new Dwell();
    const out = feed(d, [0, 100, 200, 300, 400, 500, 600].map(t => [t, 850, 60, false, 'A']));
    assertEqual(out, [null, null, null, null, null, 'A', null]);
});

test('small jitter allowed', () => {
    const d = new Dwell();
    const pts = [[850, 60], [852, 61], [853, 59], [851, 62], [849, 60], [852, 61]];
    const out = feed(d, pts.map(([x, y], i) => [i * 100, x, y, false, 'A']));
    assertEqual(out[5], 'A');
});

test('a move restarts the wait', () => {
    const d = new Dwell();
    const steps = [[0, 850], [100, 850], [200, 850], [300, 855], [400, 855], [500, 855],
        [600, 855], [700, 855], [800, 855]].map(([t, x]) => [t, x, 60, false, 'A']);
    const out = feed(d, steps);
    assertEqual(out[5], null);
    assertEqual(out[8], 'A');
});

test('button held never opens', () => {
    const d = new Dwell();
    const out = feed(d, [...Array(11).keys()].map(i => [i * 100, 850, 60, true, 'A']));
    assertEqual(out.every(r => r === null), true);
});

test('target change restarts the wait', () => {
    const d = new Dwell();
    const steps = [0, 100, 200, 300].map(t => [t, 850, 60, false, 'A'])
        .concat([400, 500, 600, 700, 800, 900].map(t => [t, 850, 60, false, 'B']));
    const out = feed(d, steps);
    assertEqual(out.slice(0, 9).every(r => r === null), true);
    assertEqual(out[9], 'B');
});

test('no target restarts the wait', () => {
    const d = new Dwell();
    const out = feed(d, [[0, 'A'], [300, null], [400, 'A'], [800, 'A'], [900, 'A']]
        .map(([t, target]) => [t, 850, 60, false, target]));
    assertEqual(out, [null, null, null, null, 'A']);
});

test('reset restarts the wait', () => {
    const d = new Dwell();
    feed(d, [0, 100, 200, 300].map(t => [t, 850, 60, false, 'A']));
    d.reset();
    assertEqual(d.step(500, 850, 60, false, 'A'), null);
    assertEqual(d.step(1000, 850, 60, false, 'A'), 'A');
});

test('panel sits under the hot zone, right-aligned', () => {
    const area = {x: 0, y: 32, width: 1920, height: 1048};
    assertEqual(panelPosition(FRAME, {width: 360, height: 200}, area), {x: 540, y: 98});
});

test('panel clamped to monitor', () => {
    const area = {x: 0, y: 32, width: 1920, height: 1048};
    assertEqual(panelPosition({x: 1500, y: 900, width: 400, height: 300}, {width: 360, height: 200}, area),
        {x: 1540, y: 880});
    const second = {x: 1920, y: 0, width: 1920, height: 1080};
    const p = panelPosition({x: 1920, y: 10, width: 200, height: 300}, {width: 360, height: 200}, second);
    assertEqual(p, {x: 1920, y: 58});
});
