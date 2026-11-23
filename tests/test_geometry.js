import {test, assertEqual} from './assert.js';
import {computeCells} from '../window-slots@local/lib/geometry.js';

const A = {x: 0, y: 32, width: 1536, height: 832};

test('halves', () => assertEqual(computeCells(1, A),
    [{x: 0, y: 32, width: 768, height: 832}, {x: 768, y: 32, width: 768, height: 832}]));

test('three columns', () => assertEqual(computeCells(2, A).map(c => [c.x, c.width]),
    [[0, 512], [512, 512], [1024, 512]]));

test('big plus two', () => assertEqual(computeCells(3, A),
    [{x: 0, y: 32, width: 768, height: 832},
        {x: 768, y: 32, width: 768, height: 416},
        {x: 768, y: 448, width: 768, height: 416}]));

test('quadrants count and last cell', () => {
    const c = computeCells(4, A);
    assertEqual(c.length, 4);
    assertEqual(c[3], {x: 768, y: 448, width: 768, height: 416});
});

test('two thirds', () => assertEqual(computeCells(5, A).map(c => [c.x, c.width]),
    [[0, 1024], [1024, 512]]));

test('cells tile odd width exactly', () => {
    const c = computeCells(2, {x: 10, y: 0, width: 1001, height: 501});
    assertEqual(c.map(r => r.width).reduce((a, b) => a + b), 1001);
    assertEqual([c[1].x, c[2].x], [c[0].x + c[0].width, c[1].x + c[1].width]);
});

test('unknown shape throws', () => {
    let threw = false;
    try {
        computeCells(9, A);
    } catch {
        threw = true;
    }
    assertEqual(threw, true);
});
