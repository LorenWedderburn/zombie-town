// Draws the live map: agents, barricades, night, labels, thought bubbles.
import { V, lerp } from "../ui/client.js";
import { H, T, W, clamp } from "../core.js";
import { town } from "./town.js";
import { gpu, gpuDraw } from "./gpu.js";
import { alive } from "../sim/people.js";
import { darkAt } from "../sim/time.js";
import { VK } from "../sim/vehicles.js";
import { FIGURES_FROM, FOOT_DROP, paint } from "./figures.js";
import { canvasPen, drawContents, drawPiece } from "./furniture.js";
import { DOORS_FROM, drawDoors } from "./doors.js";

const cv = document.getElementById("cv"),
  ctx = cv.getContext("2d");
// camera: zoom level and centre in tiles; follows the selected survivor when asked
const cam = { z: 1, cx: W / 2, cy: H / 2, follow: false };
function view() {
  const vw = W / cam.z,
    vh = H / cam.z;
  cam.cx = clamp(cam.cx, vw / 2, W - vw / 2);
  cam.cy = clamp(cam.cy, vh / 2, H - vh / 2);
  return { ox: cam.cx - vw / 2, oy: cam.cy - vh / 2, vw, vh };
}
// zoom (pixels per tile) from which survivors show what they are doing over their heads
const INTENT_FROM = 6;
function label(t, x, y, size) {
  ctx.font = `700 ${size}px "Barlow Condensed",sans-serif`;
  const tw = ctx.measureText(t).width;
  ctx.fillStyle = "#000b";
  ctx.fillRect(x - tw / 2 - 4, y - size, tw + 8, size * 1.15);
  ctx.fillStyle = "#f3efe2";
  ctx.fillText(t, x, y - size * 0.12);
}
function bubble(x, y, txt, dpr) {
  ctx.font = `600 ${12 * dpr}px Barlow,sans-serif`;
  ctx.textAlign = "left";
  const t = txt.length > 42 ? txt.slice(0, 41) + "…" : txt,
    w = ctx.measureText(t).width + 14 * dpr,
    h = 22 * dpr;
  const bx = clamp(x - w / 2, 4, cv.width - w - 4);
  let by = y - h - 12 * dpr;
  if (by < 4) by = y + 14 * dpr;
  ctx.fillStyle = "#f3efe2";
  ctx.beginPath();
  ctx.roundRect(bx, by, w, h, 8 * dpr);
  ctx.fill();
  ctx.fillStyle = "#1d1d1a";
  ctx.fillText(t, bx + 7 * dpr, by + 15 * dpr);
}
// A soft warm glow, drawn once and stamped wherever there's a light.
let glow = null;
function glowSprite() {
  if (glow) return glow;
  glow = document.createElement("canvas");
  glow.width = glow.height = 64;
  const g = glow.getContext("2d"),
    r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,214,140,1)");
  r.addColorStop(0.35, "rgba(255,190,100,0.45)");
  r.addColorStop(1, "rgba(255,170,80,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return glow;
}
// After dark: street lights pooling on the road, and the windows of anywhere someone's still up
// (lights.js). Curtained or boarded windows only show a faint glow.
function drawLights(ox, oy, vw, vh, k, X, Y, d) {
  const sp = glowSprite(),
    seen = (x, y) =>
      x > ox - 8 && y > oy - 8 && x < ox + vw + 8 && y < oy + vh + 8;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  if (V.lampsOn) {
    const r = 6 * k;
    ctx.globalAlpha = 0.35 * d;
    for (const i of V.lamps) {
      const x = (i % W) + 0.5,
        y = Math.floor(i / W) + 0.5;
      if (seen(x, y)) ctx.drawImage(sp, X(x) - r, Y(y) - r, 2 * r, 2 * r);
    }
  }
  const r = 2.6 * k;
  for (const v of V.lit) {
    const i = v >> 1,
      dim = v & 1,
      x = i % W,
      y = Math.floor(i / W);
    if (!seen(x, y)) continue;
    ctx.globalAlpha = (dim ? 0.2 : 0.5) * d;
    ctx.drawImage(sp, X(x + 0.5) - r, Y(y + 0.5) - r, 2 * r, 2 * r);
    ctx.globalAlpha = (dim ? 0.3 : 0.85) * d;
    ctx.fillStyle = "#ffd58a";
    ctx.fillRect(X(x + 0.15), Y(y + 0.15), 0.7 * k, 0.7 * k);
  }
  ctx.restore();
}

function drawVehicle(v, X, Y, k, dark) {
  const s = VK[v.kind],
    w = s.w * k,
    h = s.h * k;
  ctx.save();
  // glide between snapshots too (cars keep their order from one snapshot to the next)
  const p = V.carsWas[V.cars.indexOf(v)],
    [vx, vy] = lerp(p && p.x, p && p.y, v.x, v.y);
  ctx.translate(X(vx), Y(vy));
  ctx.rotate(v.a);
  if (dark > 0 && v.driver) {
    ctx.fillStyle = `rgba(255,240,170,${0.22 * dark})`;
    ctx.beginPath();
    ctx.moveTo(w * 0.45, -h * 0.4);
    ctx.lineTo(w * 0.45 + k * 3, -h * 1.6);
    ctx.lineTo(w * 0.45 + k * 3, h * 1.6);
    ctx.lineTo(w * 0.45, h * 0.4);
    ctx.fill();
  }
  ctx.fillStyle = "#0006";
  ctx.fillRect(-w / 2 + k * 0.08, -h / 2 + k * 0.08, w, h);
  ctx.fillStyle = v.wreck ? "#3b3633" : v.col;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  if (v.kind === "truck") {
    ctx.fillStyle = v.wreck ? "#2b2725" : "#34495e";
    ctx.fillRect(w * 0.22, -h / 2, w * 0.28, h);
  }
  if (v.kind === "pickup") {
    ctx.fillStyle = "#0004";
    ctx.fillRect(-w / 2 + w * 0.06, -h / 2 + h * 0.18, w * 0.42, h * 0.64);
  }
  ctx.fillStyle = v.wreck ? "#0000" : "#1b2631cc";
  ctx.fillRect(
    w * (v.kind === "truck" ? 0.3 : 0.12),
    -h / 2 + h * 0.14,
    w * 0.16,
    h * 0.72,
  );
  if (v.kind === "police") {
    ctx.fillStyle = v.driver && ((V.clock * 4) | 0) % 2 ? "#3d6bff" : "#ff3b3b";
    ctx.fillRect(-w * 0.08, -h / 2, w * 0.14, h);
  }
  if (v.wreck) {
    ctx.fillStyle = "#55555588";
    ctx.beginPath();
    ctx.arc(0, 0, h * 0.9, 0, 7);
    ctx.fill();
  }
  ctx.restore();
}
// the town, barricades and windows on this canvas (when the graphics card isn't drawing them)
function drawBase(ox, oy, vw, vh, k, w, h, X, Y) {
  ctx.imageSmoothingEnabled = false;
  for (const c of town.chunks) {
    if (c.x0 > ox + vw || c.y0 > oy + vh || c.x0 + c.w < ox || c.y0 + c.h < oy)
      continue;
    ctx.drawImage(c.canvas, (c.x0 - ox) * k, (c.y0 - oy) * k, c.w * k, c.h * k);
  }
  // furniture and what's in it (furniture.js), just what's on screen
  const pen = canvasPen(ctx, X, Y, k),
    inView = (f) =>
      f.x >= ox - 1 && f.y >= oy - 1 && f.x <= ox + vw && f.y <= oy + vh;
  for (const l of V.L)
    if (l.furn) for (const f of l.furn) if (inView(f)) drawPiece(pen, f);
  for (let i = 0; i < V.boxes.length; i++)
    if (V.boxes[i]) {
      const l = V.L[V.boxRefs[i * 2]],
        f = l && l.furn && l.furn[V.boxRefs[i * 2 + 1]];
      if (f && inView(f)) drawContents(pen, f, V.boxes[i]);
    }
  for (const l of V.L)
    if (l.bar > 0) {
      ctx.globalAlpha = 0.4 + l.bar / 170;
      ctx.fillStyle = "#7a5530";
      for (const [x, y] of l.doors) {
        ctx.fillRect(X(x), Y(y) + k * 0.15, k, k * 0.22);
        ctx.fillRect(X(x), Y(y) + k * 0.6, k, k * 0.22);
      }
    }
  ctx.globalAlpha = 1;
  for (const wi of V.WIN) {
    const x = wi.i % W,
      y = Math.floor(wi.i / W);
    if (x < ox - 1 || y < oy - 1 || x > ox + vw + 1 || y > oy + vh + 1)
      continue;
    const px = X(x),
      py = Y(y),
      a = k * 0.15,
      b = k * 0.7;
    ctx.fillStyle = wi.broken ? "#161616" : "#9fd3e8";
    ctx.fillRect(px + a, py + a, b, b);
    if (wi.curtain && !wi.broken) {
      ctx.fillStyle = wi.col;
      if (wi.closed) ctx.fillRect(px + a, py + a, b, b);
      else {
        ctx.fillRect(px + a, py + a, b * 0.22, b);
        ctx.fillRect(px + a + b * 0.78, py + a, b * 0.22, b);
      }
    }
    if (wi.broken && wi.shards) {
      ctx.fillStyle = "#cfe9f3";
      ctx.fillRect(px + k * 0.3, py + k * 0.45, k * 0.12, k * 0.12);
      ctx.fillRect(px + k * 0.6, py + k * 0.25, k * 0.1, k * 0.1);
    }
    if (wi.planks > 0) {
      ctx.fillStyle = "#7a5530";
      for (let p = 0; p < wi.planks; p++)
        ctx.fillRect(px, py + k * (0.12 + p * 0.28), k, k * 0.17);
    }
  }
}
// names show under everyone from this many pixels per tile
const NAMES_FROM = 34;
const KIND = ["c", "p", "i", "z"];
// what to call someone who isn't a named survivor (looks.js); the dead from out of town have no name
function folkName(f, code) {
  const l = f && f.look;
  if (!l || !l.first) return code === 3 ? null : "";
  return l.police ? `${l.rank} ${l.first} ${l.sur}` : `${l.first} ${l.sur}`;
}
// the people (not survivors) on screen, furthest back first: [y, x, index into V.dots]
function onScreen(ox, oy, vw, vh) {
  const src = V.dots,
    out = [];
  for (let j = 0; j < src.length; j += 4) {
    const p = V.was.get(src[j + 3]),
      [x, y] = lerp(p && p[0], p && p[1], src[j], src[j + 1]);
    if (x < ox - 1 || y < oy - 1 || x > ox + vw + 1 || y > oy + vh + 2)
      continue;
    out.push([y, x, j]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}
function render() {
  const dpr = Math.min(2, devicePixelRatio || 1),
    w = Math.round(cv.clientWidth * dpr),
    h = Math.round(cv.clientHeight * dpr);
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  for (const s of V.S) [s.dx, s.dy] = lerp(s.px, s.py, s.x, s.y);
  const sel = V.S[V.sel];
  if (cam.follow && sel && !sel.gone) {
    cam.cx = sel.dx;
    cam.cy = sel.dy;
  } else if (cam.follow && V.followPz && V.pz) {
    // following a townsperson patient zero from their roster card
    cam.cx = V.pz.x;
    cam.cy = V.pz.y;
  }
  const { ox, oy, vw, vh } = view(),
    k = w / vw,
    X = (x) => (x - ox) * k,
    Y = (y) => (y - oy) * k;
  const d = darkAt(V.clock),
    r = Math.max(1.6, k * 0.28);
  // the town, windows, night and everyone's dots: on the graphics card when we can (gpu.js)
  if (gpu.ready) {
    gpuDraw(ox, oy, k, w, h, d, r);
    ctx.clearRect(0, 0, w, h);
  } else drawBase(ox, oy, vw, vh, k, w, h, X, Y);
  // doors, once zoomed in: shut, or open while someone's in the doorway (doors.js)
  if (k >= DOORS_FROM) drawDoors(canvasPen(ctx, X, Y, k), ox, oy, vw, vh);
  for (const v of V.cars) drawVehicle(v, X, Y, k, 0);
  // rowing boats: a little wooden hull on the water
  for (const b of V.boats) {
    const bx = X(b.x),
      by = Y(b.y),
      bw = Math.max(3, k * 0.9),
      bh = Math.max(2, k * 0.45);
    ctx.fillStyle = "#7a5530";
    ctx.beginPath();
    ctx.ellipse(bx, by, bw, bh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#a57a48";
    ctx.beginPath();
    ctx.ellipse(bx, by, bw * 0.7, bh * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (d > 0) {
    if (!gpu.ready) {
      ctx.fillStyle = `rgba(8,14,40,${d * 0.5})`;
      ctx.fillRect(0, 0, w, h);
    }
    drawLights(ox, oy, vw, vh, k, X, Y, d);
    ctx.fillStyle = `rgba(255,200,110,${d * 0.3})`;
    for (const s of V.S)
      if (alive(s) && (s.sleeping || s.guarding) && !s.inCar) {
        ctx.beginPath();
        ctx.arc(X(s.dx), Y(s.dy), k * 1.6, 0, 7);
        ctx.fill();
      }
    for (const v of V.cars) if (v.driver) drawVehicle(v, X, Y, k, d);
  }
  if (sel && alive(sel) && sel.t) {
    ctx.lineWidth = Math.min(3 * dpr, Math.max(1, k * 0.12));
    for (const o of V.S) {
      if (o === sel || !alive(o)) continue;
      const t = sel.t[o.id];
      if (t < 55 && t > 20) continue;
      ctx.strokeStyle =
        t >= 55 ? `rgba(80,220,200,${0.25 + t / 250})` : "rgba(255,80,80,.6)";
      ctx.beginPath();
      ctx.moveTo(X(sel.dx), Y(sel.dy));
      ctx.lineTo(X(o.dx), Y(o.dy));
      ctx.stroke();
    }
  }
  ctx.lineWidth = Math.min(3 * dpr, Math.max(1, k * 0.12));
  ctx.strokeStyle = "#fff3b0";
  for (const s of V.shots) {
    ctx.globalAlpha = s.l * 4;
    ctx.beginPath();
    ctx.moveTo(X(s.x1), Y(s.y1));
    ctx.lineTo(X(s.x2), Y(s.y2));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // the torn apart, where they fell: a dark stain and what's left of them (dead.js corpse())
  if (V.corpses && V.corpses.length) {
    const cr = Math.max(1.5, k * 0.45);
    for (const c of V.corpses) {
      const x = X(c.x),
        y = Y(c.y);
      if (x < -20 || y < -20 || x > cv.width + 20 || y > cv.height + 20)
        continue;
      ctx.fillStyle = "rgba(90,10,10,0.55)";
      ctx.beginPath();
      ctx.ellipse(x, y, cr * 1.6, cr * 1.1, c.a, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = "#6b5a4e";
      ctx.beginPath();
      ctx.ellipse(x, y, cr * 0.9, cr * 0.35, c.a, 0, 6.283);
      ctx.fill();
    }
  }
  // zoomed in, everyone is a little figure (figures.js); the graphics card draws the townsfolk
  const figMode = k >= FIGURES_FROM,
    seen = figMode ? onScreen(ox, oy, vw, vh) : null;
  if (figMode && !gpu.ready)
    for (const [y, x, j] of seen) {
      const f = V.folk.get(V.dots[j + 3]);
      paint(ctx, X(x), Y(y + FOOT_DROP), k, f && f.look, KIND[V.dots[j + 2]]);
    }
  for (const [t, c] of gpu.ready || figMode
    ? []
    : [
        ["c", "#8fb3d9"],
        ["p", "#3d6bff"],
        ["i", "#ff8a3d"],
        ["z", "#9be04a"],
      ]) {
    ctx.fillStyle = c;
    ctx.beginPath();
    const rr = t === "z" ? r * 1.2 : r;
    // everyone but the named survivors, as dots (see src/sim/snapshot.js)
    const code = { c: 0, p: 1, i: 2, z: 3 }[t],
      dots = V.dots;
    for (let n = 0; n < dots.length; n += 4)
      if (dots[n + 2] === code) {
        const p = V.was.get(dots[n + 3]),
          [x, y] = lerp(p && p[0], p && p[1], dots[n], dots[n + 1]);
        ctx.moveTo(X(x) + rr, Y(y));
        ctx.arc(X(x), Y(y), rr, 0, 6.283);
      }
    ctx.fill();
  }
  for (const s of V.S) {
    if (s.gone) continue;
    const R2 = r * 1.7;
    if (!s.inCar && figMode)
      paint(
        ctx,
        X(s.dx),
        Y(s.dy + FOOT_DROP),
        k,
        s.look,
        s.type === "s" ? "c" : s.type,
        s.type === "i" ? null : s.col,
      );
    else if (!s.inCar) {
      ctx.beginPath();
      ctx.arc(X(s.dx), Y(s.dy), R2, 0, 7);
      ctx.fillStyle =
        s.type === "s" ? s.col : s.type === "i" ? "#ff8a3d" : "#9be04a";
      ctx.fill();
      ctx.lineWidth = Math.min(3 * dpr, Math.max(1.5, k * 0.14));
      ctx.strokeStyle = s.type === "s" ? "#111" : s.col;
      ctx.stroke();
    }
    if (s === sel) {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      if (figMode && !s.inCar)
        ctx.ellipse(
          X(s.dx),
          Y(s.dy + FOOT_DROP * 0.4),
          k * 0.62,
          k * 0.85,
          0,
          0,
          7,
        );
      else ctx.arc(X(s.dx), Y(s.dy), (s.inCar ? k * 1.2 : R2) + 4 * dpr, 0, 7);
      ctx.stroke();
    }
  }
  ctx.textAlign = "center";
  const fs = Math.min(22 * dpr, Math.max(10 * dpr, k * 1.05)); // stops growing past 16x
  if (V.mallBox)
    label(
      "Kingsmead Mall",
      X(V.mallBox.x0 + V.mallBox.w / 2),
      Y(V.mallBox.y0) - k * 0.2,
      fs * 1.1,
    );
  const MAJOR = [
    "church",
    "police",
    "hospital",
    "school",
    "station",
    "supermarket",
    "leisure",
    "cinema",
    "farmhouse",
    "petrol",
    "park",
    "place",
  ];
  for (const l of V.L) {
    const mine = sel && l.id === sel.home;
    if (["house", "concourse"].includes(l.kind) && !mine) continue;
    if (l.kind === "field" && l.name !== "Allotments") continue;
    if (l.area === "mall") {
      if (k >= 12) label(l.name, X(l.cx), Y(l.cy + 0.4), fs * 0.75);
      continue;
    }
    if (l.area === "industrial" && k < 9) continue;
    if (!MAJOR.includes(l.kind) && !mine && k < 8) continue;
    label(l.name, X(l.cx), Y(l.kind === "place" ? l.cy : l.y0) - k * 0.2, fs);
  }
  // street names, zoomed in (src/world/town-names.js)
  if (k >= 8) {
    ctx.font = `600 ${fs * 0.7}px "Barlow Condensed",sans-serif`;
    for (const rd of V.roads) {
      if (!rd.street || rd.pts.length < 3) continue;
      // a sign every so often along long roads, one in the middle of short ones
      const n = rd.pts.length,
        every = 6;
      for (
        let i = n < every * 2 ? Math.floor(n / 2) : 3;
        i < n - 1;
        i += every
      ) {
        const [x, y] = rd.pts[i];
        if (x < ox || y < oy || x > ox + vw || y > oy + vh) continue;
        const tw = ctx.measureText(rd.street).width;
        ctx.fillStyle = "#0009";
        ctx.fillRect(X(x) - tw / 2 - 3, Y(y) - fs * 0.45, tw + 6, fs * 0.8);
        ctx.fillStyle = "#e8e4d6";
        ctx.fillText(rd.street, X(x), Y(y) + fs * 0.22);
        if (n < every * 2) break;
      }
    }
  }
  if (k < 9) {
    const ind = V.L.filter((l) => l.area === "industrial");
    if (ind.length) {
      const x0 = Math.min(...ind.map((l) => l.x0)),
        x1 = Math.max(...ind.map((l) => l.x0 + l.w));
      label(
        "Industrial estate",
        X((x0 + x1) / 2),
        Y(Math.min(...ind.map((l) => l.y0))) - k * 0.2,
        fs,
      );
    }
  }
  // right in close, everyone's name under their feet
  if (figMode && k >= NAMES_FROM) {
    ctx.font = `600 ${Math.min(15 * dpr, Math.max(9 * dpr, k * 0.26))}px Barlow,sans-serif`;
    // a name is skipped if it would sit on top of one already drawn (survivors' go first)
    const taken = [];
    const tag = (t, x, y, col) => {
      const tw = ctx.measureText(t).width,
        fh = Math.min(15 * dpr, Math.max(9 * dpr, k * 0.26)),
        r = [x - tw / 2 - 3, y, x + tw / 2 + 3, y + fh * 1.2];
      if (
        taken.some(
          (o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1],
        )
      )
        return;
      taken.push(r);
      ctx.fillStyle = "#000a";
      ctx.fillRect(x - tw / 2 - 3, y, tw + 6, fh * 1.2);
      ctx.fillStyle = col;
      ctx.fillText(t, x, y + fh * 0.95);
    };
    for (const s of V.S)
      if (!s.gone && !s.inCar)
        tag(s.name, X(s.dx), Y(s.dy + FOOT_DROP) + k * 0.12, "#fff3b0");
    let n = 0;
    for (const [y, x, j] of seen) {
      if (n++ > 200) break;
      const f = V.folk.get(V.dots[j + 3]),
        nm = folkName(f, V.dots[j + 2]);
      if (nm) tag(nm, X(x), Y(y + FOOT_DROP) + k * 0.12, "#e8e4d6");
    }
  }
  // what each survivor is doing and why, over their head (choices.js intentOf)
  if (k >= INTENT_FROM) {
    const fs = Math.min(13 * dpr, Math.max(10 * dpr, k * 0.22));
    ctx.font = `600 ${fs}px Barlow,sans-serif`;
    ctx.textAlign = "center";
    const up = figMode ? 1.7 : 0.9;
    // the selected survivor's goes first; one that would overlap another is left out
    const boxes = [],
      order = V.S.slice().sort((a, b) => (b.id === V.sel) - (a.id === V.sel));
    for (const s of order) {
      if (s.gone || s.inCar || s.type !== "s" || !s.intent) continue;
      const t = s.intent.length > 44 ? s.intent.slice(0, 43) + "…" : s.intent,
        tw = ctx.measureText(t).width,
        x = X(s.dx),
        y = Y(s.dy) - up * k - fs * 0.6,
        urgent = /^(Froze|Running|Pinned)/.test(t),
        bx = [x - tw / 2 - 5, y - fs, x + tw / 2 + 5, y + fs * 0.35];
      if (
        boxes.some(
          (o) => bx[0] < o[2] && bx[2] > o[0] && bx[1] < o[3] && bx[3] > o[1],
        )
      )
        continue;
      boxes.push(bx);
      ctx.fillStyle = urgent ? "#7a1f18e0" : "#000c";
      ctx.beginPath();
      ctx.roundRect(x - tw / 2 - 5, y - fs, tw + 10, fs * 1.35, 4 * dpr);
      ctx.fill();
      ctx.fillStyle = urgent
        ? "#ffd9d4"
        : s.id === V.sel
          ? "#ffd34d"
          : "#e8e4d6";
      ctx.fillText(t, x, y);
    }
  }
  ctx.textAlign = "left";
  if (sel && !sel.gone && sel.th && sel.thT > -20)
    bubble(X(sel.dx), Y(sel.dy), sel.th, dpr);
}

export { cv, ctx, cam, view, label, bubble, drawVehicle, render, folkName };
