// Floor plans for homes: rooms laid out the way British houses are, not split at random.
//
// Every home is planned from its front door, which faces the road. Plans are worked out in "house
// coordinates": `u` runs across the frontage and `v` runs from the front of the house to the back, so
// the same plan works whichever way the house faces. The map is one storey, so the bedrooms and
// bathroom (upstairs in a real house) sit at the back or down one side.
//
// Wide homes (semis, detached houses, farmhouses), at least 7 tiles across inside:
//   a hallway runs from the front door to the back. On one side: the living room at the front and the
//   kitchen behind it, with the back door out to the garden. On the other side: the bedrooms with the
//   bathroom between them. Every room opens off the hallway.
// Narrow homes (terraces), at least 8 tiles deep inside:
//   the front door opens straight into the living room, which leads through to the kitchen (with a
//   side door out to the yard) and on to the bedroom at the back, with a small bathroom off it.
// Anything smaller gets a living room at the front and a kitchen at the back, or a single room.
//
// Each tile's room is stored in `l.plan` (tile index to "living", "kitchen", "hall", "bed" or "bath")
// and its doorways in `l.gaps`, so furnish.js can put the right furniture in the right room.
import { FLOOR, W, WALL } from "../core.js";
import { random } from "../rng.js";
import { outerDoor, set } from "./locations.js";

const ri = (a, b) => a + Math.floor(random() * (b - a + 1));

// Lay out home `l` (its shell already built), front door on side `front` ("n", "s", "w" or "e").
function floorPlan(l, front = "n") {
  const across = front === "n" || front === "s",
    iw = (across ? l.w : l.h) - 2, // inside width, across the frontage
    id = (across ? l.h : l.w) - 2, // inside depth, front to back
    flip = random() < 0.5; // hallway on the left or the right
  // house coordinates to map tiles (v = -1 is the front wall, v = id the back wall)
  const xy = (u, v) => {
    if (flip) u = iw - 1 - u;
    if (front === "n") return [l.x0 + 1 + u, l.y0 + 1 + v];
    if (front === "s") return [l.x0 + 1 + u, l.y0 + l.h - 2 - v];
    if (front === "w") return [l.x0 + 1 + v, l.y0 + 1 + u];
    return [l.x0 + l.w - 2 - v, l.y0 + 1 + u];
  };
  l.plan = {};
  const room = (role, u0, v0, u1, v1) => {
    for (let v = v0; v <= v1; v++)
      for (let u = u0; u <= u1; u++) {
        const [x, y] = xy(u, v);
        l.plan[y * W + x] = role;
      }
  };
  const wall = (u0, v0, u1, v1) => {
    for (let v = v0; v <= v1; v++)
      for (let u = u0; u <= u1; u++) {
        const [x, y] = xy(u, v);
        set(x, y, WALL, l.id);
      }
  };
  l.gaps = new Set(); // doorways between rooms
  const gap = (u, v) => {
    const [x, y] = xy(u, v);
    set(x, y, FLOOR, l.id);
    l.gaps.add(y * W + x);
  };
  const door = (u, v) => outerDoor(l, ...xy(u, v));

  if (iw >= 7 && id >= 5) {
    // ---- wide: hallway down the middle
    const a = Math.ceil((iw - 3) / 2), // living room and kitchen side
      h = a + 1, // the hallway
      b0 = a + 3; // bedroom side starts here
    wall(a, 0, a, id - 1);
    wall(a + 2, 0, a + 2, id - 1);
    room("hall", h, 0, h, id - 1);
    door(h, -1);
    // living room at the front, kitchen behind it with the back door
    const lv = Math.ceil((id - 1) / 2);
    wall(0, lv, a - 1, lv);
    room("living", 0, 0, a - 1, lv - 1);
    room("kitchen", 0, lv + 1, a - 1, id - 1);
    gap(a, ri(0, lv - 1));
    gap(a, ri(lv + 1, id - 1));
    door(ri(0, a - 1), id);
    // bedrooms with the bathroom between them (one bedroom in a shallow house)
    if (id >= 7) {
      const b1 = Math.floor((id - 3) / 2), // first bedroom: rows 0 to b1 - 1
        bv = b1 + 1; // the bathroom row
      wall(b0, b1, iw - 1, b1);
      wall(b0, bv + 1, iw - 1, bv + 1);
      room("bed", b0, 0, iw - 1, b1 - 1);
      room("bath", b0, bv, iw - 1, bv);
      room("bed", b0, bv + 2, iw - 1, id - 1);
      gap(a + 2, ri(0, b1 - 1));
      gap(a + 2, bv);
      gap(a + 2, ri(bv + 2, id - 1));
    } else {
      wall(b0, id - 2, iw - 1, id - 2);
      room("bed", b0, 0, iw - 1, id - 3);
      room("bath", b0, id - 1, iw - 1, id - 1);
      gap(a + 2, ri(0, id - 3));
      gap(a + 2, id - 1);
    }
  } else if (iw >= 3 && id >= 8) {
    // ---- narrow: front room, kitchen, back bedroom, one behind the other
    const bed = id - 2, // bedroom rows: bed to id - 1
      kit = id - 5; // kitchen rows: kit to kit + 1
    wall(0, kit - 1, iw - 1, kit - 1);
    wall(0, bed - 1, iw - 1, bed - 1);
    room("living", 0, 0, iw - 1, kit - 2);
    room("kitchen", 0, kit, iw - 1, kit + 1);
    door(0, -1);
    gap(ri(0, iw - 1), kit - 1);
    // a side door from the kitchen to the yard
    door(-1, kit + 1);
    if (iw >= 4) {
      // a small bathroom off the back bedroom
      wall(iw - 2, bed, iw - 2, id - 1);
      room("bed", 0, bed, iw - 3, id - 1);
      room("bath", iw - 1, bed, iw - 1, id - 1);
      gap(ri(0, iw - 3), bed - 1);
      gap(iw - 2, ri(bed, id - 1));
    } else {
      room("bed", 0, bed, iw - 1, id - 1);
      gap(ri(0, iw - 1), bed - 1);
    }
  } else if (id >= 4) {
    // ---- small: living room at the front, kitchen at the back
    const lv = Math.ceil((id - 1) / 2);
    wall(0, lv, iw - 1, lv);
    room("living", 0, 0, iw - 1, lv - 1);
    room("kitchen", 0, lv + 1, iw - 1, id - 1);
    gap(ri(0, iw - 1), lv);
    door(ri(0, iw - 1), -1);
    door(ri(0, iw - 1), id);
  } else {
    room("living", 0, 0, iw - 1, id - 1);
    door(ri(0, iw - 1), -1);
    door(ri(0, iw - 1), id);
  }
  return l;
}

export { floorPlan };
