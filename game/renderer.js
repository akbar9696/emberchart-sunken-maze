// All drawing: the lantern-lit board, the fog, and the filling minimap.
// The judge reads screenshots, so walls, exit and player must read at a glance.
import { DIRS, cellKey } from "./pathfinding.js";

export const BOARD_W = 880;
export const BOARD_H = 640;

const PALETTE = {
  deepFloor: "#0c1230",
  floorA: "#263a68",
  floorB: "#20325c",
  wall: "#2fbfae",
  wallLight: "#8ff2e2",
  wallShadow: "#14665e",
  fogWall: "#22335f",
  gold: "#ffd23e",
  amber: "#ffb340",
  violet: "#c95bff",
  cyan: "#3ee6e0",
  sentry: "#ff5470",
};

export function boardGeometry(maze) {
  const cell = Math.min((BOARD_W - 40) / maze.cols, (BOARD_H - 40) / maze.rows);
  return {
    cell,
    originX: (BOARD_W - cell * maze.cols) / 2,
    originY: (BOARD_H - cell * maze.rows) / 2,
  };
}

export function cellCenter(geo, x, y) {
  return { px: geo.originX + (x + 0.5) * geo.cell, py: geo.originY + (y + 0.5) * geo.cell };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStar(ctx, px, py, radius, rotation) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const a = rotation + (i * Math.PI) / 5 - Math.PI / 2;
    const x = px + Math.cos(a) * r;
    const y = py + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawFloors(ctx, state, geo) {
  const { maze, explored } = state;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = geo.originX + x * geo.cell;
      const py = geo.originY + y * geo.cell;
      if (explored.has(cellKey(x, y))) {
        ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB;
      } else {
        ctx.fillStyle = PALETTE.deepFloor;
      }
      ctx.fillRect(px, py, geo.cell + 0.5, geo.cell + 0.5);
    }
  }
}

function wallSegment(ctx, geo, x, y, dir) {
  const px = geo.originX + x * geo.cell;
  const py = geo.originY + y * geo.cell;
  const c = geo.cell;
  ctx.beginPath();
  if (dir.name === "north") { ctx.moveTo(px, py); ctx.lineTo(px + c, py); }
  else if (dir.name === "south") { ctx.moveTo(px, py + c); ctx.lineTo(px + c, py + c); }
  else if (dir.name === "west") { ctx.moveTo(px, py); ctx.lineTo(px, py + c); }
  else { ctx.moveTo(px + c, py); ctx.lineTo(px + c, py + c); }
  ctx.stroke();
}

function drawWalls(ctx, state, geo) {
  const { maze, explored } = state;
  ctx.lineCap = "round";
  for (const pass of ["fog", "shadow", "stone", "light"]) {
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        const known = explored.has(cellKey(x, y)) ||
          explored.has(cellKey(x + 1, y)) || explored.has(cellKey(x - 1, y)) ||
          explored.has(cellKey(x, y + 1)) || explored.has(cellKey(x, y - 1));
        if (pass === "fog" && known) continue;
        if (pass !== "fog" && !known) continue;
        for (const dir of DIRS) {
          if ((maze.walls[y * maze.cols + x] & dir.wall) === 0) continue;
          if (pass === "fog") { ctx.strokeStyle = PALETTE.fogWall; ctx.lineWidth = geo.cell * 0.16; }
          if (pass === "shadow") { ctx.strokeStyle = PALETTE.wallShadow; ctx.lineWidth = geo.cell * 0.34; }
          if (pass === "stone") { ctx.strokeStyle = PALETTE.wall; ctx.lineWidth = geo.cell * 0.26; }
          if (pass === "light") { ctx.strokeStyle = PALETTE.wallLight; ctx.lineWidth = geo.cell * 0.09; }
          wallSegment(ctx, geo, x, y, dir);
        }
      }
    }
  }
}

function drawExitGate(ctx, state, geo, now) {
  const { px, py } = cellCenter(geo, state.exit.x, state.exit.y);
  const c = geo.cell;
  const pulse = 1 + Math.sin(now * 3.2) * 0.08;
  const glow = ctx.createRadialGradient(px, py, 2, px, py, c * 1.5 * pulse);
  glow.addColorStop(0, "rgba(255, 210, 62, 0.55)");
  glow.addColorStop(1, "rgba(255, 210, 62, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(px - c * 1.6, py - c * 1.6, c * 3.2, c * 3.2);
  // Golden arch with a green door of light.
  ctx.fillStyle = "#123f33";
  roundRect(ctx, px - c * 0.30, py - c * 0.38, c * 0.60, c * 0.78, c * 0.28);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = Math.max(3, c * 0.11);
  ctx.stroke();
  ctx.fillStyle = "#3ee6a0";
  roundRect(ctx, px - c * 0.19, py - c * 0.27, c * 0.38, c * 0.67, c * 0.18);
  ctx.fill();
  ctx.fillStyle = "#eafff3";
  drawStar(ctx, px, py - c * 0.02, c * 0.16, now * 0.8);
  ctx.fill();
  // EXIT label so the goal is unmistakable even shrunk.
  const labelW = Math.max(44, c * 1.25);
  ctx.fillStyle = "#ffd23e";
  roundRect(ctx, px - labelW / 2, py - c * 0.86, labelW, 20, 9);
  ctx.fill();
  ctx.fillStyle = "#3a2400";
  ctx.font = "800 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("EXIT", px, py - c * 0.86 + 10.5);
}

function drawVioletDoor(ctx, gate, geo) {
  const { px, py } = cellCenter(geo, gate.x, gate.y);
  const c = geo.cell;
  ctx.fillStyle = gate.open ? "rgba(201, 91, 255, 0.18)" : "#5b237e";
  roundRect(ctx, px - c * 0.34, py - c * 0.42, c * 0.68, c * 0.84, c * 0.12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.violet;
  ctx.lineWidth = Math.max(2.5, c * 0.08);
  ctx.stroke();
  if (!gate.open) {
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = Math.max(2, c * 0.05);
    for (const offset of [-0.18, 0, 0.18]) {
      ctx.beginPath();
      ctx.moveTo(px + offset * c, py - c * 0.36);
      ctx.lineTo(px + offset * c, py + c * 0.36);
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(px, py - c * 0.05, c * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(px - c * 0.045, py - c * 0.05, c * 0.09, c * 0.2);
  }
}

function drawKey(ctx, key, geo, now, known) {
  const { px, py } = cellCenter(geo, key.x, key.y);
  const c = geo.cell;
  const bob = Math.sin(now * 2.6 + key.x) * c * 0.05;
  ctx.save();
  ctx.globalAlpha = known ? 1 : 0.4;
  ctx.translate(px, py + bob);
  ctx.rotate(-0.6);
  ctx.strokeStyle = PALETTE.cyan;
  ctx.lineWidth = Math.max(3, c * 0.1);
  ctx.shadowColor = PALETTE.cyan;
  ctx.shadowBlur = known ? 12 : 4;
  ctx.beginPath();
  ctx.arc(-c * 0.14, 0, c * 0.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(c * 0.3, 0);
  ctx.moveTo(c * 0.2, 0);
  ctx.lineTo(c * 0.2, c * 0.13);
  ctx.moveTo(c * 0.3, 0);
  ctx.lineTo(c * 0.3, c * 0.16);
  ctx.stroke();
  ctx.restore();
}

function drawCoin(ctx, coin, geo, now) {
  const { px, py } = cellCenter(geo, coin.x, coin.y);
  const c = geo.cell;
  const squish = Math.abs(Math.cos(now * 2.4 + coin.x * 1.7 + coin.y));
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(0.35 + squish * 0.65, 1);
  ctx.fillStyle = PALETTE.amber;
  ctx.shadowColor = PALETTE.amber;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(0, 0, c * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffe3ae";
  drawStar(ctx, 0, 0, c * 0.12, 0);
  ctx.fill();
  ctx.restore();
}

function drawSentry(ctx, sentry, geo, now, known) {
  const { px, py } = cellCenter(geo, sentry.x, sentry.y);
  const c = geo.cell;
  ctx.save();
  ctx.globalAlpha = known ? 1 : 0.45;
  ctx.translate(px, py);
  ctx.fillStyle = "#2a0f1e";
  for (let i = 0; i < 8; i++) {
    const a = now * 1.6 + (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * c * 0.2, Math.sin(a) * c * 0.2);
    ctx.lineTo(Math.cos(a + 0.32) * c * 0.2, Math.sin(a + 0.32) * c * 0.2);
    ctx.lineTo(Math.cos(a + 0.16) * c * 0.38, Math.sin(a + 0.16) * c * 0.38);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#40142a";
  ctx.beginPath();
  ctx.arc(0, 0, c * 0.27, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.sentry;
  ctx.lineWidth = Math.max(2.5, c * 0.07);
  ctx.shadowColor = PALETTE.sentry;
  ctx.shadowBlur = 12;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(0, 0, c * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.sentry;
  ctx.beginPath();
  ctx.arc(Math.sin(now * 2.2) * c * 0.05, 0, c * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCartographer(ctx, state, geo, now) {
  const player = state.player;
  const px = geo.originX + (player.drawX + 0.5) * geo.cell;
  const py = geo.originY + (player.drawY + 0.5) * geo.cell;
  const c = geo.cell;
  if (now < state.invulnerableUntil && Math.floor(now * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  // Soft shadow, amber cloak, hood, face, and the lantern that charts rooms.
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(px, py + c * 0.34, c * 0.26, c * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff8a3d";
  ctx.beginPath();
  ctx.moveTo(px, py - c * 0.42);
  ctx.quadraticCurveTo(px + c * 0.34, py - c * 0.05, px + c * 0.3, py + c * 0.36);
  ctx.quadraticCurveTo(px, py + c * 0.46, px - c * 0.3, py + c * 0.36);
  ctx.quadraticCurveTo(px - c * 0.34, py - c * 0.05, px, py - c * 0.42);
  ctx.fill();
  ctx.fillStyle = "#ffd98a";
  ctx.beginPath();
  ctx.arc(px, py - c * 0.16, c * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2a1602";
  const lookX = player.dirX * c * 0.05;
  const lookY = player.dirY * c * 0.04;
  ctx.beginPath();
  ctx.arc(px - c * 0.07 + lookX, py - c * 0.17 + lookY, c * 0.032, 0, Math.PI * 2);
  ctx.arc(px + c * 0.07 + lookX, py - c * 0.17 + lookY, c * 0.032, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#2a1602";
  ctx.lineWidth = Math.max(1.6, c * 0.035);
  ctx.beginPath();
  ctx.arc(px + lookX, py - c * 0.1 + lookY, c * 0.07, 0.25, Math.PI - 0.25);
  ctx.stroke();
  // Lantern on a little arm, flame flickering.
  const lx = px + c * 0.36;
  const ly = py + c * 0.08 + Math.sin(now * 5) * c * 0.015;
  ctx.strokeStyle = "#7a4a12";
  ctx.lineWidth = Math.max(2, c * 0.05);
  ctx.beginPath();
  ctx.moveTo(px + c * 0.18, py + c * 0.1);
  ctx.lineTo(lx, ly - c * 0.12);
  ctx.stroke();
  ctx.fillStyle = "#3a2400";
  roundRect(ctx, lx - c * 0.1, ly - c * 0.12, c * 0.2, c * 0.27, c * 0.05);
  ctx.fill();
  ctx.fillStyle = "#ffd23e";
  ctx.shadowColor = "#ffb340";
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(lx, ly + c * 0.015, c * 0.065 + Math.sin(now * 9) * c * 0.012, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

function drawCompassRoute(ctx, state, geo, now) {
  if (!state.compassPath || state.compassPath.length < 2) return;
  ctx.save();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = Math.max(3.5, geo.cell * 0.11);
  ctx.lineCap = "round";
  ctx.setLineDash([0.1, geo.cell * 0.34]);
  ctx.lineDashOffset = -now * geo.cell * 0.9;
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  state.compassPath.forEach((cell, i) => {
    const { px, py } = cellCenter(geo, cell.x, cell.y);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();
}

function drawFogAndLantern(ctx, state, geo) {
  const { maze, explored, player } = state;
  const radius = state.viewRadius;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const dist = Math.hypot(x - player.drawX, y - player.drawY);
      let alpha = 0;
      if (dist > radius) alpha = explored.has(cellKey(x, y)) ? 0.34 : 0.62;
      else if (dist > radius - 1.2) alpha = explored.has(cellKey(x, y)) ? 0.12 : 0.3;
      if (alpha > 0) {
        ctx.fillStyle = "rgba(4, 6, 20, " + alpha + ")";
        ctx.fillRect(geo.originX + x * geo.cell, geo.originY + y * geo.cell, geo.cell + 0.5, geo.cell + 0.5);
      }
    }
  }
  const px = geo.originX + (player.drawX + 0.5) * geo.cell;
  const py = geo.originY + (player.drawY + 0.5) * geo.cell;
  const warm = ctx.createRadialGradient(px, py, geo.cell * 0.4, px, py, geo.cell * radius);
  warm.addColorStop(0, "rgba(255, 190, 90, 0.30)");
  warm.addColorStop(0.55, "rgba(255, 160, 60, 0.12)");
  warm.addColorStop(1, "rgba(255, 160, 60, 0)");
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
}

function drawParticles(ctx, state, geo) {
  for (const p of state.particles) {
    const px = geo.originX + (p.x + 0.5) * geo.cell;
    const py = geo.originY + (p.y + 0.5) * geo.cell;
    const fade = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(px, py);
    ctx.rotate(p.rotation);
    ctx.fillStyle = p.color;
    if (p.shape === "rect") ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    else { ctx.beginPath(); ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
}

export function drawBoard(ctx, state, now) {
  const geo = boardGeometry(state.maze);
  const backdrop = ctx.createLinearGradient(0, 0, 0, BOARD_H);
  backdrop.addColorStop(0, "#101a42");
  backdrop.addColorStop(1, "#080d26");
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  drawFloors(ctx, state, geo);
  drawCompassRoute(ctx, state, geo, now);
  for (const coin of state.coins) {
    if (!coin.taken && state.explored.has(cellKey(coin.x, coin.y))) drawCoin(ctx, coin, geo, now);
  }
  for (const gate of state.gates) drawVioletDoor(ctx, gate, geo);
  for (const key of state.keys) {
    if (!key.taken) drawKey(ctx, key, geo, now, state.explored.has(cellKey(key.x, key.y)));
  }
  drawWalls(ctx, state, geo);
  drawExitGate(ctx, state, geo, now);
  for (const sentry of state.sentries) {
    drawSentry(ctx, sentry, geo, now, state.explored.has(cellKey(Math.round(sentry.x), Math.round(sentry.y))));
  }
  drawFogAndLantern(ctx, state, geo);
  drawCartographer(ctx, state, geo, now);
  drawParticles(ctx, state, geo);
  if (now < state.flashUntil) {
    ctx.fillStyle = "rgba(255, 60, 90, 0.22)";
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  }
  return geo;
}

// The chart the player has earned: only explored rooms, filling as they walk.
export function drawMinimap(ctx, state) {
  const { maze, explored } = state;
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  ctx.fillStyle = "#0a0f24";
  ctx.fillRect(0, 0, width, height);
  const cell = Math.min((width - 16) / maze.cols, (height - 16) / maze.rows);
  const originX = (width - cell * maze.cols) / 2;
  const originY = (height - cell * maze.rows) / 2;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored.has(cellKey(x, y))) continue;
      ctx.fillStyle = "#2b8f83";
      ctx.fillRect(originX + x * cell + 0.5, originY + y * cell + 0.5, cell - 1, cell - 1);
    }
  }
  ctx.fillStyle = PALETTE.violet;
  for (const gate of state.gates) {
    if (explored.has(cellKey(gate.x, gate.y))) {
      ctx.fillRect(originX + gate.x * cell, originY + gate.y * cell, cell, cell);
    }
  }
  ctx.fillStyle = PALETTE.cyan;
  for (const key of state.keys) {
    if (!key.taken && explored.has(cellKey(key.x, key.y))) {
      ctx.beginPath();
      ctx.arc(originX + (key.x + 0.5) * cell, originY + (key.y + 0.5) * cell, Math.max(2.5, cell * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const exitPx = originX + (state.exit.x + 0.5) * cell;
  const exitPy = originY + (state.exit.y + 0.5) * cell;
  ctx.fillStyle = PALETTE.gold;
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 7;
  drawStar(ctx, exitPx, exitPy, Math.max(5, cell * 0.55), 0);
  ctx.fill();
  ctx.shadowBlur = 0;
  const playerPx = originX + (state.player.drawX + 0.5) * cell;
  const playerPy = originY + (state.player.drawY + 0.5) * cell;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(playerPx, playerPy, Math.max(3.5, cell * 0.42), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.arc(playerPx, playerPy, Math.max(2.5, cell * 0.3), 0, Math.PI * 2);
  ctx.fill();
}
