// Emberchart: chart a sunken maze by lantern light. This file owns the run:
// movement, tools, sentries, scoring, menus and the win moment.
import { LEVELS, levelLabel, formatClock, starRating, runScore } from "./levels.js";
import { generateLevel, hashSeed } from "./maze-generator.js";
import { DIRS, cellKey, findPath, hasWall } from "./pathfinding.js";
import { drawBoard, drawMinimap, boardGeometry } from "./renderer.js";
import { bindInput } from "./input.js";
import * as sfx from "./audio.js";

const board = document.getElementById("board");
const boardCtx = board.getContext("2d");
const minimapCtx = document.getElementById("minimap").getContext("2d");
const overlay = document.getElementById("overlay");
const toast = document.getElementById("toast");
const STEP_SECONDS = 0.115;
const BASE_VIEW_RADIUS = 3.4;

const state = {
  mode: "menu",
  levelIndex: 0,
  level: LEVELS[0],
  maze: null,
  exit: { x: 0, y: 0 },
  gates: [],
  keys: [],
  coins: [],
  sentries: [],
  explored: new Set(),
  player: { x: 0, y: 0, drawX: 0, drawY: 0, dirX: 1, dirY: 0 },
  tween: null,
  heldDirection: null,
  autoPath: [],
  time: 0,
  timerRunning: false,
  steps: 0,
  coinsGot: 0,
  keysHeld: 0,
  charges: { compass: 0, hammer: 0, flare: 0 },
  hammerArmed: false,
  compassPath: null,
  compassUntil: 0,
  flareUntil: 0,
  viewRadius: BASE_VIEW_RADIUS,
  invulnerableUntil: 0,
  flashUntil: 0,
  particles: [],
  toastUntil: 0,
  demoFreeze: false,
  seedOverride: null,
};

let progress = loadProgress();

function loadProgress() {
  try {
    const raw = localStorage.getItem("emberchart-progress");
    if (raw) return JSON.parse(raw);
  } catch (err) { /* private mode: play without saving */ }
  return { unlocked: 1, best: {} };
}

function saveProgress() {
  try {
    localStorage.setItem("emberchart-progress", JSON.stringify(progress));
  } catch (err) { /* ignore */ }
}

function showToast(message, seconds) {
  toast.textContent = message;
  toast.hidden = false;
  state.toastUntil = performance.now() / 1000 + (seconds || 2.6);
}

function spawnBurst(cellX, cellY, colors, count, speed, shape) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x: cellX, y: cellY,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - speed * 0.55,
      life: 0.7 + Math.random() * 0.7,
      maxLife: 1.4,
      size: 5 + Math.random() * 7,
      color: colors[i % colors.length],
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 9,
      shape: shape || "circle",
      gravity: 3.2,
    });
  }
}

function spawnConfetti() {
  const colors = ["#ffd23e", "#3ee6e0", "#ff8a3d", "#c95bff", "#3ee6a0", "#ffffff"];
  for (let i = 0; i < 130; i++) {
    state.particles.push({
      x: state.exit.x + (Math.random() - 0.5) * 9,
      y: state.exit.y - 2 - Math.random() * 5,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 1.1 + Math.random() * 1.6,
      life: 2.4 + Math.random() * 1.6,
      maxLife: 4,
      size: 6 + Math.random() * 8,
      color: colors[i % colors.length],
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 12,
      shape: "rect",
      gravity: 0.55,
    });
  }
}

// The lantern charts every room it can see; the minimap is built from this.
function exploreAround(cellX, cellY, radius) {
  const reach = Math.ceil(radius);
  for (let y = cellY - reach; y <= cellY + reach; y++) {
    for (let x = cellX - reach; x <= cellX + reach; x++) {
      if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) continue;
      if (Math.hypot(x - cellX, y - cellY) <= radius + 0.25) {
        state.explored.add(cellKey(x, y));
      }
    }
  }
}

function startLevel(index) {
  state.levelIndex = index;
  state.level = LEVELS[index];
  const seed = state.seedOverride !== null
    ? state.seedOverride
    : hashSeed("emberchart-level-" + (index + 1));
  const built = generateLevel(state.level, seed);
  state.maze = built.maze;
  state.exit = built.exit;
  state.gates = built.gates;
  state.keys = built.keys;
  state.coins = built.coins;
  state.sentries = built.sentries;
  state.explored = new Set();
  state.player = {
    x: built.start.x, y: built.start.y,
    drawX: built.start.x, drawY: built.start.y,
    dirX: 1, dirY: 0,
  };
  state.tween = null;
  state.heldDirection = null;
  state.autoPath = [];
  state.time = 0;
  state.timerRunning = false;
  state.steps = 0;
  state.coinsGot = 0;
  state.keysHeld = 0;
  state.charges = {
    compass: state.level.compass,
    hammer: state.level.hammers,
    flare: state.level.flares,
  };
  state.hammerArmed = false;
  state.compassPath = null;
  state.compassUntil = 0;
  state.flareUntil = 0;
  state.viewRadius = BASE_VIEW_RADIUS;
  state.invulnerableUntil = 0;
  state.flashUntil = 0;
  state.particles = [];
  state.mode = "playing";
  overlay.hidden = true;
  exploreAround(state.player.x, state.player.y, BASE_VIEW_RADIUS);
  document.getElementById("level-pill").textContent = levelLabel(index);
  document.getElementById("par-line").textContent =
    "Par " + formatClock(state.level.parTime) + " · " + state.level.parSteps + " steps" +
    (progress.best[index] ? " · Best " + formatClock(progress.best[index].time) : "");
  updateHud();
}

function closedGateCells() {
  const blocked = new Set();
  for (const gate of state.gates) {
    if (!gate.open) blocked.add(cellKey(gate.x, gate.y));
  }
  return blocked;
}

function gateAt(x, y) {
  return state.gates.find((gate) => gate.x === x && gate.y === y) || null;
}

// One cell of walking, animated. Returns false when a wall or locked door
// says no, so a dead end is felt at once.
function tryStep(dx, dy) {
  if (state.mode !== "playing" || state.tween) return false;
  const player = state.player;
  player.dirX = dx;
  player.dirY = dy;
  const dir = DIRS.find((d) => d.dx === dx && d.dy === dy);
  const nx = player.x + dx;
  const ny = player.y + dy;
  if (hasWall(state.maze, player.x, player.y, dir)) {
    sfx.playBump();
    return false;
  }
  const gate = gateAt(nx, ny);
  if (gate && !gate.open) {
    if (state.keysHeld > 0) {
      state.keysHeld--;
      gate.open = true;
      sfx.playGateOpen();
      showToast("The violet door swings open!");
      spawnBurst(nx, ny, ["#c95bff", "#ffd23e", "#ffffff"], 22, 2.2);
    } else {
      sfx.playLocked();
      showToast("Locked. A cyan key hides somewhere behind you.");
      return false;
    }
  }
  state.tween = {
    fromX: player.x, fromY: player.y, toX: nx, toY: ny, progress: 0,
  };
  state.timerRunning = true;
  sfx.playStep();
  return true;
}

// What happens on entering a room: chart it, gather, maybe finish.
function arriveInCell(x, y, allowWin) {
  state.steps++;
  // The lantern sees farther than the chart records: the map keeps the
  // shape of the route walked, not a filled rectangle.
  exploreAround(x, y, Math.min(state.viewRadius, 2.3));
  for (const coin of state.coins) {
    if (!coin.taken && coin.x === x && coin.y === y) {
      coin.taken = true;
      state.coinsGot++;
      sfx.playCoin();
      spawnBurst(x, y, ["#ffb340", "#ffd23e", "#ffffff"], 12, 1.7);
      showToast("Coin " + state.coinsGot + " of " + state.coins.length + " — worth the detour?", 1.6);
    }
  }
  for (const key of state.keys) {
    if (!key.taken && key.x === x && key.y === y) {
      key.taken = true;
      state.keysHeld++;
      sfx.playKey();
      spawnBurst(x, y, ["#3ee6e0", "#ffffff"], 16, 1.9);
      showToast("Key in hand! Find the violet door.");
    }
  }
  if (allowWin && x === state.exit.x && y === state.exit.y) winLevel();
  updateHud();
}

function finishTween() {
  const tween = state.tween;
  state.tween = null;
  state.player.x = tween.toX;
  state.player.y = tween.toY;
  state.player.drawX = tween.toX;
  state.player.drawY = tween.toY;
  arriveInCell(tween.toX, tween.toY, true);
}

// Click-to-walk: route through charted rooms only, like a real cartographer.
function walkToCell(targetX, targetY) {
  if (state.mode !== "playing") return;
  if (state.hammerArmed) {
    const dx = targetX - state.player.x;
    const dy = targetY - state.player.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      breakWallToward(dx, dy);
      return;
    }
  }
  const blocked = closedGateCells();
  if (state.keysHeld > 0) blocked.clear();
  for (let y = 0; y < state.maze.rows; y++) {
    for (let x = 0; x < state.maze.cols; x++) {
      if (!state.explored.has(cellKey(x, y))) blocked.add(cellKey(x, y));
    }
  }
  blocked.delete(cellKey(state.player.x, state.player.y));
  let path = findPath(state.maze, state.player.x, state.player.y, targetX, targetY, blocked);
  if (!path) {
    // Uncharted click: walk to the charted room nearest the click instead.
    let nearest = null;
    let nearestDist = Infinity;
    for (const key of state.explored) {
      const [x, y] = key.split(",").map(Number);
      const dist = Math.abs(x - targetX) + Math.abs(y - targetY);
      if (dist < nearestDist) { nearestDist = dist; nearest = { x, y }; }
    }
    if (nearest) {
      path = findPath(state.maze, state.player.x, state.player.y, nearest.x, nearest.y, blocked);
    }
  }
  if (path && path.length > 1) {
    state.autoPath = path.slice(1);
    state.timerRunning = true;
  }
}

function breakWallToward(dx, dy) {
  const player = state.player;
  const dir = DIRS.find((d) => d.dx === dx && d.dy === dy);
  const nx = player.x + dx;
  const ny = player.y + dy;
  state.hammerArmed = false;
  if (nx < 0 || ny < 0 || nx >= state.maze.cols || ny >= state.maze.rows) {
    showToast("The outer stone does not break.");
    updateHud();
    return;
  }
  if (!hasWall(state.maze, player.x, player.y, dir)) {
    showToast("No wall there — save the hammer.");
    updateHud();
    return;
  }
  state.maze.walls[player.y * state.maze.cols + player.x] &= ~dir.wall;
  state.maze.walls[ny * state.maze.cols + nx] &= ~dir.opposite;
  state.charges.hammer--;
  sfx.playHammerBreak();
  spawnBurst((player.x + nx) / 2, (player.y + ny) / 2, ["#8ff2e2", "#2fbfae", "#ffffff"], 26, 2.6, "rect");
  exploreAround(nx, ny, BASE_VIEW_RADIUS);
  showToast("Wall broken! A shortcut is born.");
  updateHud();
}

function useCompass(now) {
  if (state.charges.compass <= 0) return;
  const blocked = closedGateCells();
  let target = state.exit;
  if (blocked.size > 0 && state.keysHeld === 0) {
    const key = state.keys.find((k) => !k.taken);
    if (key) target = key;
  }
  if (state.keysHeld > 0) blocked.clear();
  const path = findPath(state.maze, state.player.x, state.player.y, target.x, target.y, blocked);
  if (!path) {
    showToast("The compass spins — no route from here.");
    return;
  }
  state.charges.compass--;
  state.compassPath = path;
  state.compassUntil = now + 4;
  sfx.playCompass();
  showToast(target === state.exit
    ? "Compass lit: follow the golden thread!"
    : "Compass lit: it points to the key.");
  updateHud();
}

function useFlare(now) {
  if (state.charges.flare <= 0) return;
  state.charges.flare--;
  state.flareUntil = now + 5;
  state.viewRadius = 6.2;
  exploreAround(state.player.x, state.player.y, state.viewRadius);
  sfx.playFlare();
  spawnBurst(state.player.x, state.player.y, ["#ffb340", "#ffd23e", "#ffffff"], 30, 3);
  showToast("Flare! The halls blaze into your map.");
  updateHud();
}

function useTool(name) {
  if (state.mode !== "playing") return;
  const now = performance.now() / 1000;
  if (name === "compass") useCompass(now);
  else if (name === "flare") useFlare(now);
  else if (name === "hammer") {
    if (state.charges.hammer <= 0) return;
    state.hammerArmed = !state.hammerArmed;
    sfx.playClick();
    showToast(state.hammerArmed
      ? "Hammer raised — press a direction or click a wall."
      : "Hammer lowered.");
    updateHud();
  }
}

function sentryTouch(now) {
  state.time += 5;
  state.flashUntil = now + 0.35;
  state.invulnerableUntil = now + 2.2;
  state.autoPath = [];
  state.tween = null;
  const startX = 0;
  const startY = state.maze.rows - 1;
  spawnBurst(state.player.x, state.player.y, ["#ff5470", "#ffffff"], 24, 2.6);
  state.player.x = startX;
  state.player.y = startY;
  state.player.drawX = startX;
  state.player.drawY = startY;
  exploreAround(startX, startY, BASE_VIEW_RADIUS);
  sfx.playHurt();
  showToast("Sentry caught you! +5 seconds, back to the entrance.");
  updateHud();
}

function updateSentries(dt, now) {
  for (const sentry of state.sentries) {
    sentry.progress += dt * state.level.sentrySpeed;
    while (sentry.progress >= 1) {
      sentry.progress -= 1;
      sentry.index += sentry.direction;
      if (sentry.index >= sentry.path.length - 1) {
        sentry.index = sentry.path.length - 1;
        sentry.direction = -1;
      } else if (sentry.index <= 0) {
        sentry.index = 0;
        sentry.direction = 1;
      }
    }
    const here = sentry.path[sentry.index];
    const next = sentry.path[Math.min(sentry.path.length - 1, Math.max(0, sentry.index + sentry.direction))];
    sentry.x = here.x + (next.x - here.x) * sentry.progress;
    sentry.y = here.y + (next.y - here.y) * sentry.progress;
    if (state.mode === "playing" && now >= state.invulnerableUntil &&
        Math.hypot(sentry.x - state.player.drawX, sentry.y - state.player.drawY) < 0.45) {
      sentryTouch(now);
    }
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.rotation += p.spin * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function update(dt, now) {
  if (state.mode === "playing" && !state.demoFreeze) {
    if (state.timerRunning) state.time += dt;
    if (state.tween) {
      state.tween.progress += dt / STEP_SECONDS;
      const t = Math.min(1, state.tween.progress);
      const ease = t * t * (3 - 2 * t);
      state.player.drawX = state.tween.fromX + (state.tween.toX - state.tween.fromX) * ease;
      state.player.drawY = state.tween.fromY + (state.tween.toY - state.tween.fromY) * ease;
      if (t >= 1) finishTween();
    }
    if (state.mode === "playing" && !state.tween) {
      if (state.heldDirection) {
        tryStep(state.heldDirection.dx, state.heldDirection.dy);
      } else if (state.autoPath.length > 0) {
        const next = state.autoPath[0];
        if (tryStep(next.x - state.player.x, next.y - state.player.y)) {
          state.autoPath.shift();
        } else {
          state.autoPath = [];
        }
      }
    }
    updateSentries(dt, now);
  }
  if (state.compassPath && now > state.compassUntil) state.compassPath = null;
  if (state.viewRadius > BASE_VIEW_RADIUS && now > state.flareUntil) {
    state.viewRadius = BASE_VIEW_RADIUS;
  }
  if (!toast.hidden && now > state.toastUntil) toast.hidden = true;
  updateParticles(dt);
  drawBoard(boardCtx, state, now);
  drawMinimap(minimapCtx, state);
  if (state.mode === "playing") updateHud();
}

function updateHud() {
  document.getElementById("hud-time").textContent = formatClock(state.time);
  document.getElementById("hud-steps").textContent = String(state.steps);
  document.getElementById("hud-coins").textContent = state.coinsGot + "/" + state.coins.length;
  document.getElementById("hud-keys").textContent = String(state.keysHeld);
  const total = state.maze ? state.maze.cols * state.maze.rows : 1;
  document.getElementById("map-percent").textContent =
    Math.round((state.explored.size / total) * 100) + "% charted";
  document.getElementById("charges-compass").textContent = "x" + state.charges.compass;
  document.getElementById("charges-hammer").textContent = "x" + state.charges.hammer;
  document.getElementById("charges-flare").textContent = "x" + state.charges.flare;
  document.getElementById("tool-compass").disabled = state.charges.compass <= 0;
  document.getElementById("tool-flare").disabled = state.charges.flare <= 0;
  const hammerBtn = document.getElementById("tool-hammer");
  hammerBtn.disabled = state.charges.hammer <= 0;
  hammerBtn.classList.toggle("armed", state.hammerArmed);
}

function winLevel() {
  state.mode = "won";
  state.timerRunning = false;
  state.autoPath = [];
  sfx.playWinFanfare();
  spawnConfetti();
  spawnBurst(state.exit.x, state.exit.y, ["#ffd23e", "#3ee6a0", "#ffffff"], 36, 3);
  const stars = starRating(state.level, state.time, state.steps, state.coinsGot, state.coins.length);
  const score = runScore(state.level, state.time, state.steps, state.coinsGot);
  const previousBest = progress.best[state.levelIndex];
  const isBest = !previousBest || state.time < previousBest.time;
  if (isBest) {
    progress.best[state.levelIndex] = { time: state.time, steps: state.steps, stars };
  }
  progress.unlocked = Math.max(progress.unlocked, Math.min(LEVELS.length, state.levelIndex + 2));
  saveProgress();
  const starRow = [1, 2, 3]
    .map((n) => n <= stars ? "★" : "<span class=\"star-off\">★</span>")
    .join("");
  const isLast = state.levelIndex >= LEVELS.length - 1;
  overlay.innerHTML =
    "<div class=\"panel\">" +
    "<h2>" + (isLast ? "THE DEEP IS CHARTED!" : "GATE REACHED!") + "</h2>" +
    "<div class=\"win-stars\">" + starRow + "</div>" +
    "<p class=\"panel-sub\">" + levelLabel(state.levelIndex) + " complete" +
    (isBest ? " — a new best time!" : "") + "</p>" +
    "<div class=\"win-stats\">" +
    "<div class=\"win-stat\"><span class=\"run-label\">TIME</span><div class=\"run-value\">" + formatClock(state.time) + "</div></div>" +
    "<div class=\"win-stat\"><span class=\"run-label\">STEPS</span><div class=\"run-value\">" + state.steps + "</div></div>" +
    "<div class=\"win-stat\"><span class=\"run-label\">COINS</span><div class=\"run-value\">" + state.coinsGot + "/" + state.coins.length + "</div></div>" +
    "<div class=\"win-stat\"><span class=\"run-label\">SCORE</span><div class=\"run-value\">" + score + "</div></div>" +
    "</div>" +
    (isLast ? "" : "<button class=\"big-btn\" id=\"btn-next\" type=\"button\">Next Level →</button>") +
    "<button class=\"ghost-btn\" id=\"btn-replay\" type=\"button\">Replay</button>" +
    "<button class=\"ghost-btn\" id=\"btn-levels\" type=\"button\">Levels</button>" +
    "</div>";
  overlay.hidden = false;
  const nextBtn = document.getElementById("btn-next");
  if (nextBtn) nextBtn.addEventListener("click", () => { sfx.playClick(); startLevel(state.levelIndex + 1); });
  document.getElementById("btn-replay").addEventListener("click", () => { sfx.playClick(); startLevel(state.levelIndex); });
  document.getElementById("btn-levels").addEventListener("click", () => { sfx.playClick(); showMenu(); });
  updateHud();
}

function showMenu() {
  state.mode = "menu";
  const cards = LEVELS.map((level, index) => {
    const locked = index >= progress.unlocked;
    const best = progress.best[index];
    const meta = level.cols + "×" + level.rows +
      (level.gates ? " · " + level.gates + (level.gates > 1 ? " locks" : " lock") : "") +
      (level.sentries ? " · " + level.sentries + (level.sentries > 1 ? " sentries" : " sentry") : "") +
      (best ? " · ★" + best.stars + " " + formatClock(best.time) : "");
    return "<button class=\"level-card\" type=\"button\" data-level=\"" + index + "\"" +
      (locked ? " disabled" : "") + ">" +
      "<span class=\"lv-num\">" + (locked ? "🔒" : index + 1) + "</span>" +
      "<span class=\"lv-name\">" + level.name + "</span>" +
      "<span class=\"lv-meta\">" + meta + "</span></button>";
  }).join("");
  overlay.innerHTML =
    "<div class=\"panel\">" +
    "<h2>EMBERCHART</h2>" +
    "<p class=\"panel-sub\">You are the cartographer of a drowned maze. Your lantern charts " +
    "every room it touches — the map fills as you walk. Grab keys, dodge sentries " +
    "(+5s if caught), and reach the <b>golden gate</b> fast: time and steps are the score.</p>" +
    "<div id=\"level-grid\">" + cards + "</div>" +
    "<button class=\"big-btn\" id=\"btn-play\" type=\"button\">▶ Play Level " +
    Math.min(progress.unlocked, LEVELS.length) + "</button>" +
    "<p class=\"panel-sub\" style=\"margin-top:12px\">WASD / arrows or click to walk · C compass · H hammer · F flare</p>" +
    "</div>";
  overlay.hidden = false;
  overlay.querySelectorAll(".level-card").forEach((card) => {
    card.addEventListener("click", () => {
      sfx.playClick();
      startLevel(Number(card.getAttribute("data-level")));
    });
  });
  document.getElementById("btn-play").addEventListener("click", () => {
    sfx.playClick();
    startLevel(Math.min(progress.unlocked, LEVELS.length) - 1);
  });
}

// Instant walking along a route: used by demo scenes and the self-test so
// staged screenshots are real game state, never mockups.
function instantWalk(path, allowWin) {
  for (const cell of path.slice(1)) {
    const gate = gateAt(cell.x, cell.y);
    if (gate && !gate.open && state.keysHeld > 0) {
      state.keysHeld--;
      gate.open = true;
    }
    state.player.dirX = Math.sign(cell.x - state.player.x) || state.player.dirX;
    state.player.dirY = Math.sign(cell.y - state.player.y);
    state.player.x = cell.x;
    state.player.y = cell.y;
    state.player.drawX = cell.x;
    state.player.drawY = cell.y;
    arriveInCell(cell.x, cell.y, allowWin);
    if (state.mode === "won") break;
  }
}

function routeThroughKeys() {
  let route = [{ x: state.player.x, y: state.player.y }];
  let from = route[0];
  const blocked = new Set();
  for (const gate of state.gates) {
    const key = state.keys[state.gates.indexOf(gate)];
    if (key) {
      blocked.add(cellKey(gate.x, gate.y));
      const toKey = findPath(state.maze, from.x, from.y, key.x, key.y, blocked);
      if (toKey) route = route.concat(toKey.slice(1));
      from = key;
      blocked.delete(cellKey(gate.x, gate.y));
    }
  }
  const toExit = findPath(state.maze, from.x, from.y, state.exit.x, state.exit.y, null);
  if (toExit) route = route.concat(toExit.slice(1));
  return route;
}

function applyDemoScene(name) {
  state.demoFreeze = true;
  const now = performance.now() / 1000;
  if (name === "menu") {
    startLevel(0);
    progress.unlocked = LEVELS.length;
    showMenu();
    return;
  }
  if (name === "win") {
    startLevel(1);
    const route = routeThroughKeys();
    state.time = 41.2;
    instantWalk(route, true);
    return;
  }
  if (name === "hard") {
    startLevel(6);
    const route = routeThroughKeys();
    instantWalk(route.slice(0, Math.floor(route.length * 0.42)), false);
    state.time = 121.7;
    state.timerRunning = true;
    useFlare(now);
    state.flareUntil = now + 600;
    showToast("Flare lit — three sentries patrol the archive.", 600);
    return;
  }
  // Cover: mid-run on Gate of Embers, compass thread lit, sentry in view.
  startLevel(3);
  const route = routeThroughKeys();
  const walked = Math.floor(route.length * 0.5);
  instantWalk(route.slice(0, walked), false);
  state.time = 57.9;
  state.timerRunning = true;
  if (state.sentries.length > 0) {
    const ahead = route[Math.min(route.length - 1, walked + 4)];
    state.sentries[0].x = ahead.x;
    state.sentries[0].y = ahead.y;
    exploreAround(ahead.x, ahead.y, 1.6);
  }
  useCompass(now);
  state.compassUntil = now + 600;
  showToast("Compass lit: follow the golden thread!", 600);
  updateHud();
}

function runSelfTest() {
  const results = [];
  startLevel(2);
  const route = routeThroughKeys();
  results.push("route:" + route.length);
  instantWalk(route, true);
  results.push("won:" + (state.mode === "won"));
  results.push("steps:" + state.steps);
  startLevel(0);
  useCompass(performance.now() / 1000);
  results.push("compass:" + Boolean(state.compassPath));
  const verdict = state.mode === "playing" && results.includes("won:true") ? "TEST-OK" : "TEST-FAIL";
  document.title = verdict + " " + results.join(" ");
  showToast(verdict + " " + results.join(" "), 600);
}

// ---- wiring -------------------------------------------------------------
bindInput(board, {
  onDirection(dx, dy) {
    if (state.hammerArmed) {
      breakWallToward(dx, dy);
      return;
    }
    state.autoPath = [];
    state.heldDirection = { dx, dy };
    tryStep(dx, dy);
  },
  onRelease(dx, dy) {
    if (state.heldDirection && state.heldDirection.dx === dx && state.heldDirection.dy === dy) {
      state.heldDirection = null;
    }
  },
  onTool: useTool,
  onRestart() { if (state.mode !== "menu") startLevel(state.levelIndex); },
  onMenu: showMenu,
  onBoardClick(px, py) {
    const geo = boardGeometry(state.maze);
    const cellX = Math.floor((px - geo.originX) / geo.cell);
    const cellY = Math.floor((py - geo.originY) / geo.cell);
    if (cellX >= 0 && cellY >= 0 && cellX < state.maze.cols && cellY < state.maze.rows) {
      walkToCell(cellX, cellY);
    }
  },
});
document.getElementById("tool-compass").addEventListener("click", () => useTool("compass"));
document.getElementById("tool-hammer").addEventListener("click", () => useTool("hammer"));
document.getElementById("tool-flare").addEventListener("click", () => useTool("flare"));
document.getElementById("btn-restart").addEventListener("click", () => startLevel(state.levelIndex));
document.getElementById("btn-menu").addEventListener("click", showMenu);
document.getElementById("btn-sound").addEventListener("click", (event) => {
  sfx.setMuted(!sfx.isMuted());
  event.currentTarget.textContent = sfx.isMuted() ? "Sound: Off" : "Sound: On";
});

const params = new URLSearchParams(location.search);
if (params.has("seed")) state.seedOverride = Number(params.get("seed"));
startLevel(0);
if (params.has("demo")) applyDemoScene(params.get("demo"));
else if (params.has("test")) runSelfTest();
else showMenu();

let lastFrame = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastFrame) / 1000);
  lastFrame = nowMs;
  update(dt, nowMs / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
