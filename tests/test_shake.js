import {test, assertEqual} from './assert.js';
import {ShakeDetector} from '../window-slots@local/lib/shake.js';

// Feed x positions every `step` ms; returns the index where it fired, or -1.
function run(d, xs, step = 40, y = () => 0) {
    for (let i = 0; i < xs.length; i++)
        if (d.feed(i * step, xs[i], y(i)))
            return i;
    return -1;
}
test('fast side-to-side shake fires', () => {
    const xs = [500, 560, 620, 560, 500, 440, 500, 560, 620, 560, 500, 440, 500, 560];
    assertEqual(run(new ShakeDetector(), xs) >= 0, true);
});

test('a normal drag in one direction never fires', () => {
    const xs = [...Array(60).keys()].map(i => 100 + i * 20);
    assertEqual(run(new ShakeDetector(), xs), -1);
});

test('small hand wobble never fires', () => {
    const xs = [...Array(60).keys()].map(i => 500 + (i % 2 ? 12 : -12));
    assertEqual(run(new ShakeDetector(), xs), -1);
});

test('slow back-and-forth does not count as a shake', () => {
    // one swing every 600 ms
    const xs = [];
    for (let s = 0; s < 8; s++)
        for (let k = 0; k < 15; k++)
            xs.push(s % 2 === 0 ? 400 + k * 10 : 540 - k * 10);
    assertEqual(run(new ShakeDetector(), xs), -1);
});

test('up-and-down shake fires too', () => {
    const ys = [300, 360, 420, 360, 300, 240, 300, 360, 420, 360, 300, 240, 300, 360];
    assertEqual(run(new ShakeDetector(), ys.map(() => 500), 40, i => ys[i]) >= 0, true);
});

test('fires once, then again only after reset', () => {
    const d = new ShakeDetector();
    const xs = [500, 560, 620, 560, 500, 440, 500, 560, 620, 560, 500, 440, 500, 560];
    let fired = 0;
    for (let r = 0; r < 3; r++)
        xs.forEach((x, i) => { if (d.feed(r * 1000 + i * 40, x, 0)) fired++; });
    assertEqual(fired, 1);
    d.reset();
    xs.forEach((x, i) => { if (d.feed(5000 + i * 40, x, 0)) fired++; });
    assertEqual(fired, 2);
});
