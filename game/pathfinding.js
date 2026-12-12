// Grid walking on the maze: which neighbours are open, and breadth-first
// routes used by the compass, click-to-walk, sentries and placement.
export const DIRS = [
  { dx: 0, dy: -1, wall: 1, opposite: 4, name: "north" },
  { dx: 1, dy: 0, wall: 2, opposite: 8, name: "east" },
  { dx: 0, dy: 1, wall: 4, opposite: 1, name: "south" },
  { dx: -1, dy: 0, wall: 8, opposite: 2, name: "west" },
];

export function cellKey(x, y) {
  return x + "," + y;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function hasWall(maze, x, y, dir) {
  return (maze.walls[y * maze.cols + x] & dir.wall) !== 0;
}

// Open neighbours of a cell. `blocked` is a Set of "x,y" cells that may not
// be entered (closed violet doors, unless the caller says otherwise).
export function openNeighbours(maze, x, y, blocked) {
  const out = [];
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!inBounds(maze, nx, ny)) continue;
    if (hasWall(maze, x, y, dir)) continue;
    if (blocked && blocked.has(cellKey(nx, ny))) continue;
    out.push({ x: nx, y: ny, dir });
  }
  return out;
}

// Shortest route as a list of cells including both ends, or null.
export function findPath(maze, fromX, fromY, toX, toY, blocked) {
  const startKey = cellKey(fromX, fromY);
  const cameFrom = new Map([[startKey, null]]);
  const queue = [{ x: fromX, y: fromY }];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell.x === toX && cell.y === toY) break;
    for (const next of openNeighbours(maze, cell.x, cell.y, blocked)) {
      const key = cellKey(next.x, next.y);
      if (!cameFrom.has(key)) {
        cameFrom.set(key, cell);
        queue.push(next);
      }
    }
  }
  if (!cameFrom.has(cellKey(toX, toY))) return null;
  const path = [];
  let cursor = { x: toX, y: toY };
  while (cursor) {
    path.push(cursor);
    cursor = cameFrom.get(cellKey(cursor.x, cursor.y));
  }
  return path.reverse();
}

// Walking distance to every reachable cell, keyed "x,y".
export function distanceMap(maze, fromX, fromY, blocked) {
  const dist = new Map([[cellKey(fromX, fromY), 0]]);
  const queue = [{ x: fromX, y: fromY }];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist.get(cellKey(cell.x, cell.y));
    for (const next of openNeighbours(maze, cell.x, cell.y, blocked)) {
      const key = cellKey(next.x, next.y);
      if (!dist.has(key)) {
        dist.set(key, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

// The reachable cell farthest (by walking) from a point: where exits and
// keys like to hide. `prefer` optionally filters candidate cells.
export function farthestCell(maze, fromX, fromY, blocked, prefer) {
  const dist = distanceMap(maze, fromX, fromY, blocked);
  let best = null;
  let bestDist = -1;
  for (const [key, d] of dist) {
    const [x, y] = key.split(",").map(Number);
    if (prefer && !prefer(x, y)) continue;
    if (d > bestDist) {
      bestDist = d;
      best = { x, y, dist: d };
    }
  }
  return best;
}
