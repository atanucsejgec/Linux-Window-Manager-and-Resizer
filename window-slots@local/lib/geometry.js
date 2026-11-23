// Layout shapes as fractions of a monitor work area. Pure module (no Shell imports).

export const SHAPES = {
    1: {name: 'Two halves', cells: [[0, 0, 1 / 2, 1], [1 / 2, 0, 1, 1]]},
    2: {name: 'Three columns', cells: [[0, 0, 1 / 3, 1], [1 / 3, 0, 2 / 3, 1], [2 / 3, 0, 1, 1]]},
    3: {name: 'One big + two', cells: [[0, 0, 1 / 2, 1], [1 / 2, 0, 1, 1 / 2], [1 / 2, 1 / 2, 1, 1]]},
    4: {
        name: 'Four quadrants',
        cells: [[0, 0, 1 / 2, 1 / 2], [1 / 2, 0, 1, 1 / 2], [0, 1 / 2, 1 / 2, 1], [1 / 2, 1 / 2, 1, 1]],
    },
    5: {name: 'Two thirds + one third', cells: [[0, 0, 2 / 3, 1], [2 / 3, 0, 1, 1]]},
};

/**
 * Turn a shape into pixel rectangles inside `area`.
 * Edges are rounded independently so neighbouring cells always share an edge
 * (no gaps or overlaps, even for odd sizes).
 *
 * @param {number} shapeId 1–5
 * @param {{x:number,y:number,width:number,height:number}} area
 * @returns {Array<{x:number,y:number,width:number,height:number}>}
 */
export function computeCells(shapeId, area) {
    const shape = SHAPES[shapeId];
    if (!shape)
        throw new Error('Unknown shape');
    const ex = f => area.x + Math.round(area.width * f);
    const ey = f => area.y + Math.round(area.height * f);
    return shape.cells.map(([fx0, fy0, fx1, fy1]) => {
        const x = ex(fx0), y = ey(fy0);
        return {x, y, width: ex(fx1) - x, height: ey(fy1) - y};
    });
}
