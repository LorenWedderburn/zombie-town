// Drawing on the graphics card with PixiJS: the town, windows and barricades, the night, and every
// townsperson and zombie as a dot. These are the heavy parts of each frame. Survivors, cars, labels,
// lines and speech bubbles stay on the ordinary canvas laid over the top (renderer.js), since there
// are only ever a few of them. If the browser can't start WebGL, gpu.ready stays false and
// renderer.js draws everything itself, as before.
import {
  Application,
  CanvasSource,
  Container,
  Graphics,
  Particle,
  Rectangle,
  ParticleContainer,
  Sprite,
  Texture,
} from "pixi.js";
import { T, W } from "../core.js";
import { V, lerp } from "../ui/client.js";
import { town } from "./town.js";
import { drawContents, drawPiece, pixiPen } from "./furniture.js";
import {
  FEET,
  FIGURES_FROM,
  FOOT_DROP,
  SC,
  UNIT,
  atlas,
  layers,
} from "./figures.js";

const gpu = { ready: false };
let townVer = -1,
  app,
  world,
  townSprite,
  panes,
  night,
  dots,
  dotTex,
  figs,
  figTex,
  furn,
  stuff,
  lastBoxes,
  lastWIN,
  panesAt;
const COL = [0x8fb3d9, 0x3d6bff, 0xff8a3d, 0x9be04a]; // townsfolk, police, infected, zombies

async function initGPU(under) {
  try {
    const c = document.createElement("canvas");
    c.className = "gpu";
    under.parentNode.insertBefore(c, under);
    app = new Application();
    await app.init({
      canvas: c,
      width: 2,
      height: 2,
      background: "#222",
      antialias: false,
      autoStart: false,
      preference: "webgl",
    });
    // Pixi falls back to plain canvas drawing without WebGL; ours is better tuned for that case
    if (app.renderer.type === 4) throw new Error("no WebGL");
    world = new Container();
    townSprite = new Container(); // one sprite per baked chunk of the map (town.js)
    panes = new Graphics();
    furn = new Graphics();
    stuff = new Graphics();
    world.addChild(townSprite, furn, stuff, panes);
    night = new Graphics();
    // a soft round dot, tinted per kind of person
    const g = document.createElement("canvas");
    g.width = g.height = 32;
    const x = g.getContext("2d");
    x.fillStyle = "#fff";
    x.beginPath();
    x.arc(16, 16, 15, 0, 7);
    x.fill();
    dotTex = Texture.from(g);
    dots = new ParticleContainer({
      dynamicProperties: { position: true, color: true, vertex: true },
    });
    // zoomed in, everyone is a little figure instead (figures.js): layers cut from one atlas
    const at = atlas(),
      src = new CanvasSource({
        resource: at.canvas,
        autoGenerateMipmaps: true, // smooth when shrunk right down
      });
    figTex = {};
    for (const [n, f] of Object.entries(at.frames))
      figTex[n] = new Texture({
        source: src,
        frame: new Rectangle(f.x, f.y, f.w, f.h),
      });
    figs = new ParticleContainer({
      dynamicProperties: {
        position: true,
        color: true,
        vertex: true,
        uvs: true,
      },
    });
    app.stage.addChild(world, night, dots, figs);
    gpu.ready = true;
  } catch {
    gpu.ready = false;
    app?.destroy({ removeView: true });
  }
  return gpu.ready;
}

// windows and barricades, in tile units; rebuilt only when they change
function drawPanes() {
  panes.clear();
  for (const l of V.L)
    if (l.bar > 0)
      for (const [x, y] of l.doors) {
        panes.rect(x, y + 0.15, 1, 0.22).rect(x, y + 0.6, 1, 0.22);
        panes.fill({ color: 0x7a5530, alpha: 0.4 + l.bar / 170 });
      }
  for (const wi of V.WIN) {
    const x = wi.i % W,
      y = Math.floor(wi.i / W),
      a = 0.15,
      b = 0.7;
    panes.rect(x + a, y + a, b, b).fill(wi.broken ? 0x161616 : 0x9fd3e8);
    if (wi.curtain && !wi.broken) {
      if (wi.closed) panes.rect(x + a, y + a, b, b).fill(wi.col);
      else
        panes
          .rect(x + a, y + a, b * 0.22, b)
          .rect(x + a + b * 0.78, y + a, b * 0.22, b)
          .fill(wi.col);
    }
    if (wi.broken && wi.shards)
      panes
        .rect(x + 0.3, y + 0.45, 0.12, 0.12)
        .rect(x + 0.6, y + 0.25, 0.1, 0.1)
        .fill(0xcfe9f3);
    if (wi.planks > 0) {
      for (let p = 0; p < wi.planks; p++)
        panes.rect(x, y + 0.12 + p * 0.28, 1, 0.17);
      panes.fill(0x7a5530);
    }
  }
}

const same = (a, b) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};
let frame = 0;
// one frame: the view's top-left (ox, oy) in tiles, k pixels per tile, size w x h, darkness d, dot radius r
function gpuDraw(ox, oy, k, w, h, d, r) {
  if (app.renderer.width !== w || app.renderer.height !== h)
    app.renderer.resize(w, h);
  if (town.ver !== townVer) {
    for (const s of townSprite.removeChildren()) s.texture.destroy(true);
    for (const c of town.chunks) {
      const s = new Sprite(Texture.from(c.canvas, true));
      s.texture.source.scaleMode = "nearest";
      s.texture.source.update();
      s.scale.set(1 / town.RES);
      s.position.set(c.x0, c.y0);
      townSprite.addChild(s);
    }
    townVer = town.ver;
    // furniture: sharp shapes in tile units, drawn once per town (furniture.js)
    furn.clear();
    const pen = pixiPen(furn);
    for (const l of V.L) if (l.furn) for (const f of l.furn) drawPiece(pen, f);
    lastBoxes = null;
    lastWIN = null;
  }
  // what's left in each cupboard and on each shelf, redrawn when it changes
  if (V.boxes !== lastBoxes) {
    if (!lastBoxes || !same(V.boxes, lastBoxes)) {
      stuff.clear();
      const pen = pixiPen(stuff);
      for (let i = 0; i < V.boxes.length; i++)
        if (V.boxes[i]) {
          const l = V.L[V.boxRefs[i * 2]],
            f = l && l.furn && l.furn[V.boxRefs[i * 2 + 1]];
          if (f) drawContents(pen, f, V.boxes[i]);
        }
    }
    lastBoxes = V.boxes;
  }
  if (V.WIN !== lastWIN || frame - panesAt > 30) {
    drawPanes();
    lastWIN = V.WIN;
    panesAt = frame;
  }
  frame++;
  world.scale.set(k);
  world.position.set(-ox * k, -oy * k);
  night.clear();
  if (d > 0) night.rect(0, 0, w, h).fill({ color: 0x080e28, alpha: d * 0.5 });
  // everyone but the named survivors, gliding between snapshots
  const asFigs = k >= FIGURES_FROM;
  dots.visible = !asFigs;
  figs.visible = asFigs;
  if (asFigs) {
    drawFigs(ox, oy, k, w, h);
    app.render();
    return;
  }
  const src = V.dots,
    n = src.length / 4,
    ps = dots.particleChildren;
  if (ps.length !== n) {
    while (ps.length < n)
      ps.push(new Particle({ texture: dotTex, anchorX: 0.5, anchorY: 0.5 }));
    ps.length = n;
    dots.update();
  }
  for (let i = 0; i < n; i++) {
    const j = i * 4,
      p = V.was.get(src[j + 3]),
      [x, y] = lerp(p && p[0], p && p[1], src[j], src[j + 1]),
      t = src[j + 2],
      q = ps[i],
      s = ((t === 3 ? 1.2 : 1) * r * 2) / 32;
    q.x = (x - ox) * k;
    q.y = (y - oy) * k;
    q.scaleX = q.scaleY = s;
    q.tint = COL[t];
  }
  app.render();
}

// Zoomed in: the people on screen as little figures, furthest back first so nearer ones overlap them.
const KIND = ["c", "p", "i", "z"],
  vis = [];
function drawFigs(ox, oy, k, w, h) {
  const src = V.dots,
    ps = figs.particleChildren,
    vw = w / k,
    vh = h / k;
  vis.length = 0;
  for (let j = 0; j < src.length; j += 4) {
    const p = V.was.get(src[j + 3]),
      [x, y] = lerp(p && p[0], p && p[1], src[j], src[j + 1]);
    if (x < ox - 1 || y < oy - 1 || x > ox + vw + 1 || y > oy + vh + 2)
      continue;
    vis.push([y, x, j]);
  }
  vis.sort((a, b) => a[0] - b[0]);
  const s = (k * UNIT) / SC;
  let n = 0;
  for (const [y, x, j] of vis) {
    const f = V.folk.get(src[j + 3]),
      L = layers(f && f.look, KIND[src[j + 2]], null),
      px = (x - ox) * k,
      py = (y + FOOT_DROP - oy) * k;
    for (const l of L) {
      let q = ps[n];
      if (!q) {
        q = new Particle({
          texture: figTex[l[0]],
          anchorX: 0.5,
          anchorY: FEET / 36,
        });
        ps.push(q);
      }
      q.texture = figTex[l[0]];
      q.x = px;
      q.y = py;
      q.scaleX = q.scaleY = s;
      q.tint = l[3];
      q.alpha = l[2];
      n++;
    }
  }
  ps.length = n;
  figs.update();
}

export { gpu, initGPU, gpuDraw };
