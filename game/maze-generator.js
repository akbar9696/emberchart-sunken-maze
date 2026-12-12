// Seeded maze carving plus placement of the gate, keys, coins and sentries.
// Same seed, same maze: a level can be replayed and raced fairly.
import { DIRS, cellKey, findPath, farthestCell, openNeighbours } from "./pathfinding.js";

// Small deterministic random source so levels are stable per seed.
export function seededRandom(seed) {
  let state = (seed * 2654435761) >>> 0 || 1;
  return function nextRandom() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function hashSeed(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function knockDownWall(maze, x, y, dir) {
  maze.walls[y * maze.cols + x] &= ~dir.wall;
  maze.walls[(y + dir.dy) * maze.cols + (x + dir.dx)] &= ~dir.opposite;
}

// Recursive-backtracker carve, then braid: knock out some dead-end walls so
// the maze has loops and a wrong turn can be recovered, not just reversed.
export function carveMaze(cols, rows, braid, random) {
  const maze = { cols, rows, walls: new Uint8Array(cols * rows).fill(15) };
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: rows - 1 }];
  visited[(rows - 1) * cols] = 1;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny * cols + nx];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(random() * options.length)];
    knockDownWall(maze, cell.x, cell.y, dir);
    const nx = cell.x + dir.dx;
    const ny = cell.y + dir.dy;
    visited[ny * cols + nx] = 1;
    stack.push({ x: nx, y: ny });
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const open = openNeighbours(maze, x, y, null);
      if (open.length === 1 && random() < braid) {
        const closed = DIRS.filter((dir) => {
          const nx = x + dir.dx;
          const ny = y + dir.dy;
          return nx >= 0 && ny >= 0 && nx < cols && ny < rows &&
            (maze.walls[y * cols + x] & dir.wall) !== 0;
        });
        if (closed.length > 0) {
          knockDownWall(maze, x, y, closed[Math.floor(random() * closed.length)]);
        }
      }
    }
  }
  return maze;
}

function isDeadEnd(maze, x, y) {
  return openNeighbours(maze, x, y, null).length === 1;
}

// Build one playable level: start bottom-left, golden gate at the farthest
// walk, violet doors on the true route with their keys hidden in reachable
// dead ends before each door, coins in tempting corners, sentry patrols.
export function generateLevel(level, seed) {
  const random = seededRandom(seed);
  const maze = carveMaze(level.cols, level.rows, level.braid, random);
  const start = { x: 0, y: level.rows - 1 };
  const exitCell = farthestCell(maze, start.x, start.y, null, null);
  const exit = { x: exitCell.x, y: exitCell.y };
  const solution = findPath(maze, start.x, start.y, exit.x, exit.y, null);

  const gates = [];
  const keys = [];
  const taken = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);
  for (let g = 0; g < level.gates; g++) {
    const fraction = level.gates === 1 ? 0.55 : 0.38 + g * 0.34;
    const at = solution[Math.min(solution.length - 2, Math.floor(solution.length * fraction))];
    if (taken.has(cellKey(at.x, at.y))) continue;
    const gate = { x: at.x, y: at.y, open: false };
    gates.push(gate);
    taken.add(cellKey(at.x, at.y));
    // The key must be reachable without passing this door (earlier doors
    // count as passable: their keys come first).
    const blocked = new Set([cellKey(at.x, at.y)]);
    const hiding = farthestCell(maze, start.x, start.y, blocked,
      (x, y) => !taken.has(cellKey(x, y)) && isDeadEnd(maze, x, y)) ||
      farthestCell(maze, start.x, start.y, blocked, (x, y) => !taken.has(cellKey(x, y)));
    keys.push({ x: hiding.x, y: hiding.y, taken: false });
    taken.add(cellKey(hiding.x, hiding.y));
  }

  // Coins split two ways: some glint on the true route, the rest wait in
  // dead ends where only a curious detour earns them.
  const coins = [];
  const onRoute = solution.filter((cell) => !taken.has(cellKey(cell.x, cell.y)));
  const routeCoins = Math.min(onRoute.length, Math.ceil(level.coins * 0.45));
  for (let i = 0; i < routeCoins; i++) {
    const spot = onRoute[Math.floor(((i + 0.5) / routeCoins) * onRoute.length)];
    if (taken.has(cellKey(spot.x, spot.y))) continue;
    coins.push({ x: spot.x, y: spot.y, taken: false });
    taken.add(cellKey(spot.x, spot.y));
  }
  const coinSpots = [];
  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      if (!taken.has(cellKey(x, y))) coinSpots.push({ x, y, dead: isDeadEnd(maze, x, y) });
    }
  }
  coinSpots.sort((a, b) => (b.dead - a.dead) || (random() - 0.5));
  for (const spot of coinSpots.slice(0, level.coins - coins.length)) {
    coins.push({ x: spot.x, y: spot.y, taken: false });
    taken.add(cellKey(spot.x, spot.y));
  }

  const sentries = [];
  for (let s = 0; s < level.sentries; s++) {
    const anchor = solution[Math.floor(solution.length * (0.35 + 0.2 * s)) % solution.length];
    const far = farthestCell(maze, anchor.x, anchor.y, null,
      (x, y) => Math.abs(x - start.x) + Math.abs(y - start.y) > 6);
    if (!far) continue;
    const patrol = findPath(maze, anchor.x, anchor.y, far.x, far.y, null);
    if (patrol && patrol.length >= 5) {
      sentries.push({
        path: patrol.slice(0, Math.min(patrol.length, 11)),
        index: Math.floor(random() * 4),
        direction: 1,
        progress: 0,
        x: patrol[0].x,
        y: patrol[0].y,
      });
    }
  }

  return { maze, start, exit, solution, gates, keys, coins, sentries };
}
