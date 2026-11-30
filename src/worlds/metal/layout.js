export const ROWS = 10;
export const COLUMNS = 10;
export const NORTH = 0;
export const EAST = 1;
export const SOUTH = 2;
export const WEST = 3;

export const SOURCE = { row: 4, column: 1, side: WEST };
export const OUTLET = { row: 9, column: 10, side: EAST };
export const PORTS = { straight: [EAST, WEST], elbow: [NORTH, EAST] };
export const DIRECTIONS = [[-1, 0], [0, 1], [1, 0], [0, -1]];

// S = straight, E = elbow. The digit is the starting number of clockwise quarter turns.
const GRID = [
  'E2 S1 -- E3 -- E1 -- -- E0 S1',
  'E1 -- E3 S1 S1 E0 S1 E3 -- E1',
  '-- E0 S2 E1 -- S2 E0 S0 E2 --',
  'S1 S1 E2 S1 E2 S2 -- E0 -- S0',
  'S1 E2 -- E2 S1 E1 S0 -- E3 --',
  '-- S0 E1 S2 E0 -- E0 S1 E0 E2',
  'E3 E1 -- S2 S0 -- S2 E1 S2 S1',
  '-- S1 -- E1 S1 S1 E0 E3 S2 E2',
  'S0 -- -- E1 -- E3 E0 -- E2 S1',
  '-- E0 -- -- S1 -- E2 S0 -- E3',
];

export const TILES = GRID.flatMap((line, row) => line.split(' ').flatMap(([shape, turns], column) =>
  shape === '-' ? [] : [{
    row: row + 1,
    column: column + 1,
    shape: shape === 'S' ? 'straight' : 'elbow',
    turns: Number(turns),
  }]));

// A connected route from the inlet to the forge, in clockwise quarter turns.
export const SOLUTION = [
  [4, 1, 0], [4, 2, 0], [4, 3, 3], [3, 3, 1], [2, 3, 1], [2, 4, 0],
  [2, 5, 0], [2, 6, 2], [3, 6, 1], [4, 6, 1], [5, 6, 3], [5, 5, 0],
  [5, 4, 1], [6, 4, 1], [7, 4, 1], [8, 4, 0], [8, 5, 0], [8, 6, 0],
  [8, 7, 3], [7, 7, 1], [6, 7, 1], [6, 8, 0], [6, 9, 2], [7, 9, 1],
  [8, 9, 1], [9, 9, 0], [9, 10, 0],
];

export const cellKey = (row, column) => (row - 1) * COLUMNS + column - 1;

export function tracePath(portsAt) {
  const visited = new Set();
  const path = [];
  let { row, column, side: incoming } = SOURCE;

  while (row >= 1 && row <= ROWS && column >= 1 && column <= COLUMNS) {
    const key = cellKey(row, column);
    const ports = portsAt(row, column);
    if (!ports?.includes(incoming) || visited.has(key)) return null;

    visited.add(key);
    path.push({ row, column });
    const outgoing = ports.find(port => port !== incoming);
    if (row === OUTLET.row && column === OUTLET.column && outgoing === OUTLET.side) return path;

    const [dr, dc] = DIRECTIONS[outgoing];
    row += dr;
    column += dc;
    incoming = (outgoing + 2) % 4;
  }
  return null;
}
