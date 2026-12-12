import {test, assertEqual} from './assert.js';
import {followEdges, shiftByFrame, LinkGroups} from '../window-slots@local/lib/linked.js';
import {computeCells} from '../window-slots@local/lib/geometry.js';

const AREA = {x: 0, y: 0, width: 1200, height: 800};
const cellsOf = shape => new Map(computeCells(shape, AREA).map((r, i) => [i, r]));
const obj = m => Object.fromEntries([...m].map(([k, r]) => [k, [r.x, r.y, r.width, r.height]]));

test('two halves: widening the left window shrinks the right one', () => {
    const out = followEdges(cellsOf(1), 0, {x: 0, y: 0, width: 700, height: 800});
    assertEqual(obj(out), {0: [0, 0, 700, 800], 1: [700, 0, 500, 800]});
});

test('two halves: dragging the right window\'s left edge widens the left one', () => {
    const out = followEdges(cellsOf(1), 1, {x: 500, y: 0, width: 700, height: 800});
    assertEqual(obj(out), {0: [0, 0, 500, 800], 1: [500, 0, 700, 800]});
});

test('outer edges move nobody else', () => {
    // Shrinking the left window from the screen's left edge.
    const out = followEdges(cellsOf(1), 0, {x: 100, y: 0, width: 500, height: 800});
    assertEqual(obj(out), {0: [100, 0, 500, 800], 1: [600, 0, 600, 800]});
});

test('one big + two: bottom edge of the big window does not drag the bottom-right one', () => {
    const out = followEdges(cellsOf(3), 0, {x: 0, y: 0, width: 600, height: 700});
    assertEqual(obj(out), {0: [0, 0, 600, 700], 1: [600, 0, 600, 400], 2: [600, 400, 600, 400]});
});

test('one big + two: the middle line moves both right windows', () => {
    const out = followEdges(cellsOf(3), 0, {x: 0, y: 0, width: 800, height: 800});
    assertEqual(obj(out), {0: [0, 0, 800, 800], 1: [800, 0, 400, 400], 2: [800, 400, 400, 400]});
});

test('one big + two: the line between the two right windows', () => {
    const out = followEdges(cellsOf(3), 1, {x: 600, y: 0, width: 600, height: 300});
    assertEqual(obj(out), {0: [0, 0, 600, 800], 1: [600, 0, 600, 300], 2: [600, 300, 600, 500]});
});

test('quadrants: the whole vertical line moves', () => {
    const out = followEdges(cellsOf(4), 0, {x: 0, y: 0, width: 500, height: 400});
    assertEqual(obj(out), {
        0: [0, 0, 500, 400], 1: [500, 0, 700, 400],
        2: [0, 400, 500, 400], 3: [500, 400, 700, 400],
    });
});

test('quadrants: corner drag moves both lines', () => {
    const out = followEdges(cellsOf(4), 3, {x: 700, y: 500, width: 500, height: 300});
    assertEqual(obj(out), {
        0: [0, 0, 700, 500], 1: [700, 0, 500, 500],
        2: [0, 500, 700, 300], 3: [700, 500, 500, 300],
    });
});

test('three columns: only the neighbour across the dragged edge changes', () => {
    const out = followEdges(cellsOf(2), 1, {x: 400, y: 0, width: 500, height: 800});
    assertEqual(obj(out), {0: [0, 0, 400, 800], 1: [400, 0, 500, 800], 2: [900, 0, 300, 800]});
});

test('a neighbour never gets narrower than the minimum', () => {
    const out = followEdges(cellsOf(1), 0, {x: 0, y: 0, width: 1150, height: 800}, {minSize: 150});
    assertEqual(obj(out), {0: [0, 0, 1150, 800], 1: [1050, 0, 150, 800]});
});

test('cells within the tolerance still count as touching', () => {
    const cells = new Map([[0, {x: 0, y: 0, width: 600, height: 800}], [1, {x: 601, y: 0, width: 599, height: 800}]]);
    const out = followEdges(cells, 0, {x: 0, y: 0, width: 700, height: 800});
    assertEqual(obj(out), {0: [0, 0, 700, 800], 1: [700, 0, 500, 800]});
});

test('shiftByFrame applies the frame\'s edge movement to the cell', () => {
    // A terminal sits a few pixels inside its cell; it grows 50 px to the right.
    const cell = {x: 0, y: 0, width: 600, height: 800};
    const before = {x: 0, y: 0, width: 594, height: 790};
    const now = {x: 0, y: 0, width: 644, height: 790};
    assertEqual(shiftByFrame(cell, before, now), {x: 0, y: 0, width: 650, height: 800});
});

test('groups: a new layout takes windows out of their old group', () => {
    const g = new LinkGroups();
    const a = {}, b = {}, c = {};
    g.set([a, b], [{x: 0}, {x: 1}]);
    g.set([b, c], [{x: 2}, {x: 3}]);
    assertEqual(g.cellsOf(a), null); // a's group fell below two windows
    assertEqual([...g.cellsOf(b).values()], [{x: 2}, {x: 3}]);
    assertEqual(g.cellsOf(c) === g.cellsOf(b), true);
});

test('groups: null windows are skipped and a lone window is not a group', () => {
    const g = new LinkGroups();
    const a = {};
    g.set([a, null], [{x: 0}, {x: 1}]);
    assertEqual(g.cellsOf(a), null);
});

test('groups: removing a window dissolves a group of two', () => {
    const g = new LinkGroups();
    const a = {}, b = {}, c = {};
    g.set([a, b, c], [{x: 0}, {x: 1}, {x: 2}]);
    g.remove(a);
    assertEqual(g.cellsOf(b).size, 2);
    g.remove(b);
    assertEqual(g.cellsOf(c), null);
    assertEqual(g.windows().length, 0);
});

test('groups: update replaces a group\'s cells', () => {
    const g = new LinkGroups();
    const a = {}, b = {};
    g.set([a, b], [{x: 0}, {x: 1}]);
    g.update(a, new Map([[a, {x: 5}], [b, {x: 6}]]));
    assertEqual(g.cellsOf(b).get(b), {x: 6});
});

