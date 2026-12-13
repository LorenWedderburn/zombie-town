// Doors (drawing only): every outside door of a building is drawn as a wooden door in the line of
// the wall. It shows shut unless someone is standing in the doorway, when it swings open. Only
// drawn once zoomed in, so the
// zoomed-out map stays clean. The sim itself has no open/shut state: doorways are gaps people use.
import { W, map, WALL, WINDOW } from "../core.js";
import { V, lerp } from "../ui/client.js";

export const DOORS_FROM = 6; // pixels per tile before doors are drawn

const WOOD = "#7b5436",
  FRAME = "#3b2a1e";

// tiles where someone is standing right now
function occupied() {
  const at = new Set();
  const src = V.dots;
  for (let j = 0; j < src.length; j += 4) {
    const p = V.was.get(src[j + 3]),
      [x, y] = lerp(p && p[0], p && p[1], src[j], src[j + 1]);
    at.add(Math.floor(y) * W + Math.floor(x));
  }
  for (const s of V.S)
    if (s.dx != null) at.add(Math.floor(s.dy) * W + Math.floor(s.dx));
  return at;
}

const wallish = (i) => map[i] === WALL || map[i] === WINDOW;

// draw the doors in view with a pen (furniture.js): rect(x, y, w, h, col, a)
export function drawDoors(pen, ox, oy, vw, vh) {
  const at = occupied();
  for (const l of V.L) {
    if (!l.doors || !l.doors.length || l.bar > 0) continue; // barricaded: the planks show instead
    for (const [x, y] of l.doors) {
      if (x < ox - 1 || y < oy - 1 || x > ox + vw + 1 || y > oy + vh + 1)
        continue;
      const i = y * W + x,
        across = wallish(i - 1) || wallish(i + 1); // wall runs left-right
      const open = at.has(i),
        col = WOOD;
      if (across) {
        if (open) pen.rect(x, y, 0.16, 1, col, 1);
        else {
          pen.rect(x, y + 0.3, 1, 0.4, FRAME, 1);
          pen.rect(x + 0.06, y + 0.36, 0.88, 0.28, col, 1);
        }
      } else if (open) pen.rect(x, y, 1, 0.16, col, 1);
      else {
        pen.rect(x + 0.3, y, 0.4, 1, FRAME, 1);
        pen.rect(x + 0.36, y + 0.06, 0.28, 0.88, col, 1);
      }
    }
  }
}
