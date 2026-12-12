// Keyboard and mouse: held keys keep walking, a click walks to a charted
// room, tool hotkeys sit under the left hand.
import { wakeAudio } from "./audio.js";

const KEY_DIRECTIONS = {
  ArrowUp: { dx: 0, dy: -1 }, KeyW: { dx: 0, dy: -1 },
  ArrowRight: { dx: 1, dy: 0 }, KeyD: { dx: 1, dy: 0 },
  ArrowDown: { dx: 0, dy: 1 }, KeyS: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 }, KeyA: { dx: -1, dy: 0 },
};

// handlers: { onDirection(dx,dy), onRelease(dx,dy), onTool(name),
//             onRestart(), onMenu(), onBoardClick(px,py) }
export function bindInput(canvas, handlers) {
  window.addEventListener("keydown", (event) => {
    wakeAudio();
    const dir = KEY_DIRECTIONS[event.code];
    if (dir) {
      event.preventDefault();
      if (!event.repeat) handlers.onDirection(dir.dx, dir.dy);
      return;
    }
    if (event.repeat) return;
    if (event.code === "KeyC") handlers.onTool("compass");
    else if (event.code === "KeyH") handlers.onTool("hammer");
    else if (event.code === "KeyF") handlers.onTool("flare");
    else if (event.code === "KeyR") handlers.onRestart();
    else if (event.code === "Escape" || event.code === "KeyM") handlers.onMenu();
  });
  window.addEventListener("keyup", (event) => {
    const dir = KEY_DIRECTIONS[event.code];
    if (dir) handlers.onRelease(dir.dx, dir.dy);
  });
  canvas.addEventListener("pointerdown", (event) => {
    wakeAudio();
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (canvas.width / rect.width);
    const py = (event.clientY - rect.top) * (canvas.height / rect.height);
    handlers.onBoardClick(px, py);
  });
}
