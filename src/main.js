import { Application, Container, Graphics, Text, Sprite, Rectangle } from 'pixi.js';
import './style.css';

/* ================================================================
   CONFIG
   ================================================================ */
const COLS = 6;
const ROWS = 5;
const CELL = 112;
const BW = COLS * CELL;
const BH = ROWS * CELL;
const LW = 740;
const LH = 624;
const BX = (LW - BW) / 2;
const BY = (LH - BH) / 2;
const FOCAL = 620;
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const DISPLAY_FONT = '"Lilita One", Outfit, sans-serif';

const SYMBOLS = [
  { emoji: '🍌', name: 'Банан', color: 0xffd93b, weight: 5, pays: [10, 25, 50], premium: true },
  { emoji: '🥭', name: 'Манго', color: 0xff9a3c, weight: 7, pays: [2.5, 10, 25], premium: true },
  { emoji: '🍉', name: 'Кавун', color: 0xff5470, weight: 9, pays: [2, 5, 15], premium: true },
  { emoji: '🍑', name: 'Персик', color: 0xffa27a, weight: 11, pays: [1.5, 2, 12] },
  { emoji: '🍏', name: 'Яблуко', color: 0x8ee05a, weight: 12, pays: [1, 1.5, 10] },
  { emoji: '🍇', name: 'Виноград', color: 0xb06cff, weight: 13, pays: [0.8, 1.2, 8] },
  { emoji: '🍋', name: 'Лимон', color: 0xfff06a, weight: 14, pays: [0.5, 1, 5] },
  { emoji: '🍒', name: 'Вишня', color: 0xff3b5c, weight: 15, pays: [0.25, 0.75, 2] },
];
const SCATTER = 8;
const ORB = 9;
const SCATTER_COLOR = 0xff4fa3;
const ORB_VALUES = [[2, 30], [3, 22], [4, 16], [5, 12], [6, 8], [8, 6], [10, 5], [12, 3], [15, 2.5], [20, 2], [25, 1.4], [50, 0.6], [100, 0.25]];
const BETS = [0.2, 0.4, 1, 2, 4, 10, 20, 40, 100];
const FREE_SPINS_AWARD = 10;
const FREE_SPINS_RETRIGGER = 5;

/* ================================================================
   STATE
   ================================================================ */
const state = {
  balance: 5000,
  betIndex: 3,
  busy: false,
  auto: false,
  turbo: false,
  sound: false,
  free: null,
};
const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const bet = () => BETS[state.betIndex];
const rand = (a, b) => a + Math.random() * (b - a);
const speed = () => (state.turbo ? 0.5 : 1);

/* ================================================================
   PIXI SETUP
   ================================================================ */
const app = new Application();
const root = new Container();
const world = new Container();
const bgLayer = new Container();
const boardLayer = new Container();
const symbolLayer = new Container();
const fxLayer = new Container();
const labelLayer = new Container();
const uiLayer = new Container();
const TEX = {};
let grid = [];
let shakeAmount = 0;
let skySun;
let skyLagoon;
let rays;
const floaters = [];
const particles = [];
const tweens = new Set();

/* ---------- helpers ---------- */
function lerpColor(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t);
}
const ease = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outCubic: (t) => 1 - (1 - t) ** 3,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outBack: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  inBack: (t) => 2.7 * t * t * t - 1.7 * t * t,
};

function animate(duration, update, easing = ease.outCubic, delay = 0, ctrl = null) {
  return new Promise((resolve) => {
    tweens.add({ t: -delay * speed(), d: Math.max(1, duration * speed()), update, easing, resolve, ctrl });
  });
}
const wait = (ms) => animate(ms, () => {}, ease.linear);

function cellPos(c, r) {
  return { x: c * CELL + CELL / 2, y: r * CELL + CELL / 2 };
}

function text(str, size, opts = {}) {
  const style = {
    fontFamily: opts.font ?? DISPLAY_FONT,
    fontSize: size,
    fontWeight: opts.weight ?? '900',
    fill: opts.fill ?? 0xffffff,
    align: 'center',
    letterSpacing: opts.letterSpacing ?? 0,
  };
  if (opts.stroke !== false) style.stroke = { color: opts.stroke ?? 0x2a0640, width: opts.strokeWidth ?? Math.max(3, size / 7), join: 'round' };
  if (opts.shadow !== false) style.dropShadow = { color: opts.shadow ?? 0x000000, blur: opts.shadowBlur ?? 4, distance: opts.shadowDistance ?? 3, angle: Math.PI / 2, alpha: 0.7 };
  const t = new Text({ text: str, resolution: 2, style });
  t.anchor.set(0.5);
  return t;
}

/** Text with a stacked "extrusion" so it reads as a 3D block. */
function text3D(str, size, fill, sideColor, depth = 8) {
  const c = new Container();
  for (let i = depth; i > 0; i--) {
    const s = text(str, size, { fill: lerpColor(sideColor, 0x000000, i / depth * 0.5), stroke: 0x1a0320, shadow: false });
    s.y = i * (size / 70) + 1;
    c.addChild(s);
  }
  const front = text(str, size, { fill, stroke: 0x3a0a1a, shadow: false });
  c.addChild(front);
  const shine = text(str, size, { fill: 0xffffff, stroke: false, shadow: false });
  shine.alpha = 0.35;
  shine.y = -size * 0.04;
  shine.scale.y = 0.98;
  const mask = new Graphics().rect(-1000, -size, 2000, size * 0.62).fill(0xffffff);
  shine.mask = mask;
  c.addChild(mask, shine);
  return c;
}

/* ================================================================
   TEXTURES (generated once, procedural "3D" art)
   ================================================================ */
function bake(container, w, h) {
  const tex = app.renderer.generateTexture({ target: container, frame: new Rectangle(0, 0, w, h), resolution: 2, antialias: true });
  container.destroy({ children: true });
  return tex;
}

function softGlow(g, x, y, r, color, steps = 12, alpha = 0.06) {
  for (let i = steps; i > 0; i--) g.circle(x, y, (r * i) / steps).fill({ color, alpha });
}

function sphere(g, x, y, r, dark, light) {
  g.ellipse(x, y + r * 0.9, r * 0.75, r * 0.2).fill({ color: 0x000000, alpha: 0.3 });
  g.circle(x, y, r).fill(dark);
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    g.circle(x - r * 0.22 * t, y - r * 0.26 * t, r * (1 - t * 0.78)).fill(lerpColor(dark, light, t));
  }
  g.ellipse(x - r * 0.3, y - r * 0.48, r * 0.42, r * 0.2).fill({ color: 0xffffff, alpha: 0.55 });
  g.circle(x + r * 0.42, y + r * 0.42, r * 0.12).fill({ color: 0xffffff, alpha: 0.18 });
  g.circle(x, y, r).stroke({ color: 0xffffff, alpha: 0.35, width: 2 });
}

function buildTextures() {
  const S = CELL;
  const h = S / 2;
  TEX.sym = SYMBOLS.map((sym) => {
    const c = new Container();
    const g = new Graphics();
    g.ellipse(h, h + 40, 32, 7).fill({ color: 0x000000, alpha: 0.32 });
    softGlow(g, h, h, 50, sym.color, 10, 0.05);
    if (sym.premium) {
      g.circle(h, h, 49).stroke({ color: 0xffd25c, width: 3.5, alpha: 0.9 });
      g.circle(h, h, 45).stroke({ color: 0xffffff, width: 1, alpha: 0.35 });
    }
    c.addChild(g);
    const e = text(sym.emoji, sym.premium ? 70 : 66, {
      font: EMOJI_FONT, weight: '400', stroke: false, shadow: 0x12021f, shadowBlur: 6, shadowDistance: 7,
    });
    e.position.set(h, h);
    c.addChild(e);
    const sp = new Graphics().star(h - 26, h - 28, 4, 7, 1.6).fill({ color: 0xffffff, alpha: 0.9 });
    c.addChild(sp);
    return bake(c, S, S);
  });

  // scatter
  {
    const c = new Container();
    const g = new Graphics();
    softGlow(g, h, h, 54, SCATTER_COLOR, 12, 0.07);
    sphere(g, h, h, 44, 0x7a0a4a, 0xff9fd2);
    c.addChild(g);
    const e = text('🌺', 62, { font: EMOJI_FONT, weight: '400', stroke: false, shadow: 0x2a0018, shadowDistance: 5 });
    e.position.set(h, h - 2);
    c.addChild(e);
    const ribbon = new Graphics().roundRect(h - 40, h + 26, 80, 20, 10).fill(0xffd25c).stroke({ color: 0x7a3a02, width: 2 });
    c.addChild(ribbon);
    const label = text('SCATTER', 13, { font: 'Outfit, sans-serif', fill: 0x5a1a00, stroke: false, shadow: false, letterSpacing: 1 });
    label.position.set(h, h + 36);
    c.addChild(label);
    TEX.scatter = bake(c, S, S);
  }

  // scatter starburst
  {
    const c = new Container();
    const g = new Graphics();
    g.star(70, 70, 14, 70, 30).fill({ color: 0xffe08a, alpha: 0.5 });
    g.star(70, 70, 14, 58, 26, Math.PI / 14).fill({ color: 0xff7ac0, alpha: 0.45 });
    c.addChild(g);
    TEX.burst = bake(c, 140, 140);
  }

  // multiplier orbs (4 tiers)
  const ORB_COLORS = [[0x0d6b2a, 0x8dffb0], [0x0b3f8a, 0x8fd0ff], [0x4a0b8a, 0xe0a0ff], [0x8a1a05, 0xffe07a]];
  TEX.orbs = ORB_COLORS.map(([dark, light]) => {
    const c = new Container();
    const g = new Graphics();
    softGlow(g, h, h, 54, light, 12, 0.06);
    sphere(g, h, h, 42, dark, light);
    // orbit ring
    g.ellipse(h, h + 4, 50, 14).stroke({ color: 0xffd25c, width: 3, alpha: 0.85 });
    c.addChild(g);
    return bake(c, S, S);
  });

  // glow
  {
    const c = new Container();
    const g = new Graphics();
    softGlow(g, 80, 80, 80, 0xffffff, 18, 0.07);
    c.addChild(g);
    TEX.glow = bake(c, 160, 160);
  }
  // shard (3D fruit chunk)
  {
    const c = new Container();
    const g = new Graphics().poly([2, 18, 10, 0, 20, 12, 14, 22]).fill(0xffffff);
    g.poly([10, 0, 20, 12, 12, 10]).fill({ color: 0x000000, alpha: 0.25 });
    c.addChild(g);
    TEX.shard = bake(c, 22, 22);
  }
  // juice drop
  {
    const c = new Container();
    const g = new Graphics().circle(8, 8, 7).fill(0xffffff);
    g.circle(6, 5, 2.4).fill({ color: 0xffffff, alpha: 0.9 });
    c.addChild(g);
    TEX.drop = bake(c, 16, 16);
  }
  // sparkle star
  {
    const c = new Container();
    const g = new Graphics();
    softGlow(g, 16, 16, 16, 0xffffff, 6, 0.12);
    g.star(16, 16, 4, 15, 3).fill(0xffffff);
    c.addChild(g);
    TEX.star = bake(c, 32, 32);
  }
  // gold coin
  {
    const c = new Container();
    const g = new Graphics();
    g.circle(24, 24, 22).fill(0xa8560a);
    g.circle(24, 23, 21).fill(0xffc93c);
    g.circle(24, 23, 15).fill(0xf0a21c);
    g.circle(24, 23, 15).stroke({ color: 0xfff0a0, width: 2, alpha: 0.8 });
    g.star(24, 23, 5, 9, 4).fill(0xfff2b0);
    g.ellipse(17, 14, 7, 3.5).fill({ color: 0xffffff, alpha: 0.6 });
    c.addChild(g);
    TEX.coin = bake(c, 48, 48);
  }
}

function orbTier(mult) {
  if (mult >= 50) return 3;
  if (mult >= 12) return 2;
  if (mult >= 6) return 1;
  return 0;
}
function colorOf(sym) {
  if (sym === SCATTER) return SCATTER_COLOR;
  if (sym === ORB) return 0xffd25c;
  return SYMBOLS[sym].color;
}

/* ================================================================
   SCENE
   ================================================================ */
function buildSky(top, mid, bottom) {
  const g = new Graphics();
  const steps = 48;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const color = t < 0.55 ? lerpColor(top, mid, t / 0.55) : lerpColor(mid, bottom, (t - 0.55) / 0.45);
    g.rect(0, (LH / steps) * i, LW, LH / steps + 1).fill(color);
  }
  return g;
}

function buildScene() {
  app.stage.addChild(root);
  root.addChild(world);
  world.addChild(bgLayer, boardLayer, uiLayer);

  skySun = buildSky(0x1a0848, 0x6a1a78, 0xff7a3d);
  skyLagoon = buildSky(0x041030, 0x0b3f6e, 0x16b0a0);
  skyLagoon.alpha = 0;
  bgLayer.addChild(skySun, skyLagoon);

  rays = new Graphics();
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const b = a + Math.PI / 30;
    rays.poly([0, 0, Math.cos(a) * 1000, Math.sin(a) * 1000, Math.cos(b) * 1000, Math.sin(b) * 1000]).fill({ color: 0xffffff, alpha: 0.045 });
  }
  rays.position.set(LW / 2, LH * 0.42);
  bgLayer.addChild(rays);

  // 3D field of fruit flying toward the camera
  for (let i = 0; i < 26; i++) {
    const s = new Sprite(TEX.sym[i % SYMBOLS.length]);
    s.anchor.set(0.5);
    bgLayer.addChild(s);
    floaters.push({ s, x: rand(-900, 900), y: rand(-700, 700), z: rand(120, 1800), spin: rand(0.6, 1.8), phase: rand(0, 6) });
  }

  // board panel
  const panel = new Graphics();
  panel.roundRect(BX - 10, BY - 10, BW + 20, BH + 20, 26).fill({ color: 0x12052e, alpha: 0.62 }).stroke({ color: 0xffd25c, width: 2, alpha: 0.5 });
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      panel.roundRect(BX + c * CELL + 4, BY + r * CELL + 4, CELL - 8, CELL - 8, 20).fill({ color: 0xffffff, alpha: (c + r) % 2 ? 0.035 : 0.06 });
    }
  }
  panel.roundRect(BX - 6, BY - 6, BW + 12, 40, 20).fill({ color: 0xffffff, alpha: 0.04 });
  boardLayer.addChild(panel);

  symbolLayer.position.set(BX, BY);
  fxLayer.position.set(BX, BY);
  labelLayer.position.set(BX, BY);
  const mask = new Graphics().rect(BX - 6, BY, BW + 12, BH).fill(0xffffff);
  boardLayer.addChild(mask, symbolLayer, fxLayer, labelLayer);
  symbolLayer.mask = mask;
}

function resize() {
  const wrap = $('canvas-wrap');
  const width = wrap.clientWidth;
  const height = wrap.clientHeight;
  if (!width || !height) return;
  app.renderer.resize(width, height);
  const s = Math.min(width / LW, height / LH);
  root.scale.set(s);
  root.position.set((width - LW * s) / 2, (height - LH * s) / 2);
}

/* ================================================================
   SYMBOL VIEWS
   ================================================================ */
function weightedPick(isFree) {
  const scatterW = isFree ? 2.4 : 3.4;
  const orbW = isFree ? 2.6 : 0;
  const total = SYMBOLS.reduce((a, s) => a + s.weight, 0) + scatterW + orbW;
  let r = Math.random() * total;
  for (let i = 0; i < SYMBOLS.length; i++) {
    r -= SYMBOLS[i].weight;
    if (r < 0) return i;
  }
  r -= scatterW;
  return r < 0 ? SCATTER : ORB;
}
function orbValue() {
  const total = ORB_VALUES.reduce((a, [, w]) => a + w, 0);
  let r = Math.random() * total;
  for (const [v, w] of ORB_VALUES) { r -= w; if (r < 0) return v; }
  return 2;
}
function randomCell(isFree) {
  const sym = weightedPick(isFree);
  return { sym, mult: sym === ORB ? orbValue() : 0, view: null };
}
function generateGrid(isFree, forceScatters = 0) {
  const g = Array.from({ length: COLS }, () => Array.from({ length: ROWS }, () => randomCell(isFree)));
  if (forceScatters) {
    const spots = [];
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) spots.push([c, r]);
    spots.sort(() => Math.random() - 0.5);
    let placed = g.flat().filter((cell) => cell.sym === SCATTER).length;
    for (const [c, r] of spots) {
      if (placed >= forceScatters) break;
      if (g[c][r].sym !== SCATTER) { g[c][r] = { sym: SCATTER, mult: 0, view: null }; placed++; }
    }
  }
  return g;
}

function createView(cell) {
  const v = new Container();
  const glow = new Sprite(TEX.glow);
  glow.anchor.set(0.5);
  glow.tint = colorOf(cell.sym);
  glow.alpha = 0;
  glow.scale.set(1.05);
  v.addChild(glow);
  if (cell.sym === SCATTER) {
    v.burst = new Sprite(TEX.burst);
    v.burst.anchor.set(0.5);
    v.burst.scale.set(0.95);
    v.addChild(v.burst);
  }
  const body = new Container();
  const tex = cell.sym === ORB ? TEX.orbs[orbTier(cell.mult)] : cell.sym === SCATTER ? TEX.scatter : TEX.sym[cell.sym];
  const art = new Sprite(tex);
  art.anchor.set(0.5);
  body.addChild(art);
  if (cell.sym === ORB) {
    const label = text(`×${cell.mult}`, cell.mult >= 100 ? 28 : 34, { fill: 0xfff6c8, stroke: 0x2a0640, strokeWidth: 6 });
    label.y = 1;
    body.addChild(label);
  }
  v.addChild(body);
  v.body = body;
  v.glow = glow;
  v.phase = Math.random() * Math.PI * 2;
  v.busy = false;
  cell.view = v;
  symbolLayer.addChild(v);
  return v;
}

function forEachCell(fn) {
  grid.forEach((col, c) => col.forEach((cell, r) => fn(cell, c, r)));
}

/* ================================================================
   3D PARTICLES
   ================================================================ */
function spawn(tex, layer, vpx, vpy, x, y, o = {}) {
  const s = new Sprite(tex);
  s.anchor.set(0.5);
  s.tint = o.tint ?? 0xffffff;
  layer.addChild(s);
  const life = o.life ?? rand(0.7, 1.2);
  particles.push({
    s, layer, vpx, vpy, x, y, z: o.z ?? 0,
    vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0,
    g: o.g ?? 0.35, life, max: life, spin: o.spin ?? rand(-0.2, 0.2),
    flip: o.flip ?? rand(0.08, 0.25), flipA: rand(0, 6), size: o.size ?? 1, drag: o.drag ?? 0.985,
  });
}

function burst3D(x, y, color, power = 1) {
  const vpx = BW / 2;
  const vpy = BH / 2;
  for (let i = 0; i < 14 * power; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = rand(3, 9);
    spawn(TEX.shard, fxLayer, vpx, vpy, x, y, {
      tint: lerpColor(color, 0xffffff, Math.random() * 0.3), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 4,
      vz: rand(-14, 4), size: rand(0.7, 1.5), spin: rand(-0.35, 0.35), flip: rand(0.15, 0.4), life: rand(0.7, 1.1),
    });
  }
  for (let i = 0; i < 10 * power; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = rand(2, 7);
    spawn(TEX.drop, fxLayer, vpx, vpy, x, y, {
      tint: color, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 3, vz: rand(-10, 2), size: rand(0.5, 1.2), flip: 0, life: rand(0.5, 0.9),
    });
  }
  for (let i = 0; i < 5; i++) {
    spawn(TEX.star, fxLayer, vpx, vpy, x + rand(-20, 20), y + rand(-20, 20), {
      vx: rand(-2, 2), vy: rand(-4, -1), vz: rand(-6, 0), g: 0.05, size: rand(0.6, 1.2), flip: 0, spin: 0.1, life: rand(0.5, 0.9),
    });
  }
}

function coinShower(count) {
  for (let i = 0; i < count; i++) {
    spawn(TEX.coin, uiLayer, LW / 2, LH / 2, LW / 2 + rand(-60, 60), LH * 0.55 + rand(-20, 20), {
      vx: rand(-9, 9), vy: rand(-17, -8), vz: rand(-12, 6), g: 0.45, size: rand(0.6, 1.1), flip: rand(0.15, 0.35), spin: rand(-0.05, 0.05), life: rand(1.6, 2.4), drag: 0.995,
    });
  }
}

/* ================================================================
   ANIMATIONS
   ================================================================ */
async function fallTo(v, y1, delay, sound) {
  const y0 = v.y;
  const dist = y1 - y0;
  v.busy = true;
  await animate(230 + Math.sqrt(Math.abs(dist)) * 11, (p) => {
    v.y = y0 + dist * p;
    v.body.scale.set(1 - 0.06 * p, 1 + 0.12 * p);
  }, ease.inQuad, delay);
  if (sound) sfx.land();
  await animate(320, (p) => {
    const s = Math.cos(p * Math.PI * 3) * (1 - p);
    v.body.scale.set(1 + 0.16 * s, 1 - 0.2 * s);
    v.body.y = 0.2 * s * CELL * 0.45;
  }, ease.linear);
  v.body.scale.set(1);
  v.body.y = 0;
  v.y = y1;
  v.busy = false;
}

async function clearBoard() {
  const ps = [];
  forEachCell((cell, c, r) => {
    const v = cell.view;
    if (!v) return;
    v.busy = true;
    const y0 = v.y;
    const rot = rand(-0.5, 0.5);
    ps.push(animate(380, (p) => {
      v.y = y0 + p * (BH + CELL * 1.2);
      v.rotation = rot * p;
      v.body.scale.set(1 - 0.08 * p, 1 + 0.15 * p);
    }, ease.inBack, c * 45 + (ROWS - 1 - r) * 22).then(() => v.destroy({ children: true })));
    cell.view = null;
  });
  await Promise.all(ps);
}

async function dropNew() {
  const ps = [];
  forEachCell((cell, c, r) => {
    const v = createView(cell);
    const t = cellPos(c, r);
    v.x = t.x;
    v.y = t.y - BH - CELL * 0.6;
    ps.push(fallTo(v, t.y, c * 75 + (ROWS - 1 - r) * 38, r === ROWS - 1));
  });
  await Promise.all(ps);
}

async function tumble(isFree) {
  const ps = [];
  for (let c = 0; c < COLS; c++) {
    const remaining = grid[c].filter((cell) => cell.view);
    const missing = ROWS - remaining.length;
    if (!missing) continue;
    const fresh = Array.from({ length: missing }, () => randomCell(isFree));
    const col = [...fresh, ...remaining];
    col.forEach((cell, r) => {
      const t = cellPos(c, r);
      if (!cell.view) {
        const v = createView(cell);
        v.x = t.x;
        v.y = t.y - missing * CELL - CELL * 0.5;
      }
      if (Math.abs(cell.view.y - t.y) > 1) ps.push(fallTo(cell.view, t.y, c * 40 + (ROWS - 1 - r) * 30, r === ROWS - 1));
    });
    grid[c] = col;
  }
  await Promise.all(ps);
}

/** 3D card flip + glow on a winning symbol. */
function highlight(cell, i) {
  const v = cell.view;
  v.busy = true;
  symbolLayer.addChild(v);
  return animate(720, (p) => {
    const a = p * Math.PI * 2;
    const lift = Math.sin(p * Math.PI);
    v.body.scale.x = Math.cos(a) * (1 + 0.22 * lift);
    v.body.scale.y = 1 + 0.22 * lift;
    v.body.skew.y = Math.sin(a) * 0.18;
    v.glow.alpha = Math.min(1, p * 3) * 0.95;
    v.glow.scale.set(1 + 0.25 * lift);
  }, ease.inOutCubic, i * 18);
}

function explode(cell) {
  const v = cell.view;
  burst3D(v.x, v.y, colorOf(cell.sym));
  cell.view = null;
  return animate(170, (p) => {
    v.body.scale.set(1.15 + 0.45 * p);
    v.alpha = 1 - p;
  }, ease.linear).then(() => v.destroy({ children: true }));
}

function floatText(str, x, y, color, layer = labelLayer, size = 40) {
  const t = text(str, size, { fill: 0xffffff, stroke: 0x3a0a4a, strokeWidth: 7, shadow: color, shadowBlur: 12, shadowDistance: 0 });
  t.position.set(x, y);
  t.scale.set(0);
  layer.addChild(t);
  animate(1300, (p) => {
    const pop = p < 0.2 ? ease.outBack(p / 0.2) : 1;
    t.scale.set(pop * (1 + 0.1 * Math.sin(p * 10) * (1 - p)));
    t.y = y - 50 * ease.outCubic(p);
    t.alpha = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1;
  }, ease.linear).then(() => t.destroy());
}

function shake(amount) {
  shakeAmount = Math.max(shakeAmount, amount);
  const tilt = $('board-tilt');
  tilt.classList.remove('shake');
  void tilt.offsetWidth;
  tilt.classList.add('shake');
}

async function collectOrbs(orbs) {
  const badge = new Container();
  const plate = new Graphics().roundRect(-90, -42, 180, 84, 42).fill({ color: 0x2a0640, alpha: 0.92 }).stroke({ color: 0xffd25c, width: 4 });
  const label = text3D('×0', 54, 0xffe27a, 0xc2560a, 6);
  label.y = -4;
  badge.addChild(plate, label);
  badge.position.set(BW / 2, BH / 2);
  badge.scale.set(0);
  fxLayer.addChild(badge);
  await animate(320, (p) => badge.scale.set(ease.outBack(p)), ease.linear);

  let total = 0;
  for (const cell of orbs) {
    const v = cell.view;
    if (!v) continue;
    v.busy = true;
    fxLayer.addChildAt(v, 0);
    const x0 = v.x;
    const y0 = v.y;
    const cx = (x0 + badge.x) / 2 + rand(-120, 120);
    const cy = Math.min(y0, badge.y) - 160;
    sfx.orb();
    await animate(520, (p) => {
      const q = 1 - p;
      v.x = q * q * x0 + 2 * q * p * cx + p * p * badge.x;
      v.y = q * q * y0 + 2 * q * p * cy + p * p * badge.y;
      v.body.scale.set(Math.cos(p * Math.PI * 4) * (1.2 - p * 0.7), 1.2 - p * 0.7);
      if (Math.random() < 0.6) spawn(TEX.star, fxLayer, BW / 2, BH / 2, v.x, v.y, { g: 0, vz: rand(-3, 3), size: rand(0.4, 0.8), life: 0.45, flip: 0 });
    }, ease.inOutCubic);
    total += cell.mult;
    cell.view = null;
    v.destroy({ children: true });
    label.children.forEach((t) => { if (t.text !== undefined) t.text = `×${total}`; });
    burst3D(badge.x, badge.y, 0xffd25c, 0.6);
    await animate(220, (p) => badge.scale.set(1 + 0.3 * Math.sin(p * Math.PI)), ease.linear);
  }
  await wait(420);
  await animate(320, (p) => { badge.scale.set(1 + p * 0.6); badge.alpha = 1 - p; }, ease.inQuad);
  badge.destroy({ children: true });
  return total;
}

async function celebrateScatters(cells) {
  sfx.scatter();
  await Promise.all(cells.map((cell, i) => {
    const v = cell.view;
    v.busy = true;
    symbolLayer.addChild(v);
    return animate(1300, (p) => {
      const pulse = Math.sin(p * Math.PI * 4) * 0.5 + 0.5;
      v.body.scale.set(1 + 0.25 * pulse);
      v.body.rotation = Math.sin(p * Math.PI * 6) * 0.15;
      v.glow.alpha = 0.6 + 0.4 * pulse;
      v.glow.scale.set(1.2 + 0.3 * pulse);
      if (v.burst) { v.burst.rotation += 0.12; v.burst.scale.set(1.1 + 0.4 * pulse); }
      if (Math.random() < 0.25) spawn(TEX.star, fxLayer, BW / 2, BH / 2, v.x + rand(-40, 40), v.y + rand(-40, 40), { g: -0.05, vz: rand(-8, 0), size: rand(0.5, 1.1), flip: 0, life: 0.7 });
    }, ease.linear, i * 60);
  }));
  cells.forEach((cell) => { if (cell.view) { cell.view.busy = false; cell.view.glow.alpha = 0; } });
}

/* ---------- full-screen overlays ---------- */
function makeOverlay() {
  const o = new Container();
  const dim = new Graphics().rect(-50, -50, LW + 100, LH + 100).fill({ color: 0x08021a, alpha: 0.78 });
  const r = new Graphics();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const b = a + Math.PI / 24;
    r.poly([0, 0, Math.cos(a) * 700, Math.sin(a) * 700, Math.cos(b) * 700, Math.sin(b) * 700]).fill({ color: 0xffd25c, alpha: 0.09 });
  }
  r.position.set(LW / 2, LH / 2);
  o.addChild(dim, r);
  o.rays = r;
  o.alpha = 0;
  o.eventMode = 'static';
  o.cursor = 'pointer';
  uiLayer.addChild(o);
  return o;
}

/** A title that swings in like a 3D sign rotating on its X/Y axes. */
function swingIn(node, duration = 700) {
  return animate(duration, (p) => {
    const k = ease.outBack(p);
    node.scale.set(Math.max(0.001, Math.cos((1 - p) * Math.PI * 1.5)) * k, k);
    node.rotation = (1 - p) * -0.6;
  }, ease.linear);
}

async function showBigWin(amount, betValue) {
  const x = amount / betValue;
  if (x < 15) return;
  const tier = x >= 100 ? 'ЕПІЧНИЙ ВИГРАШ' : x >= 50 ? 'МЕГА ВИГРАШ' : 'ВЕЛИКИЙ ВИГРАШ';
  const color = x >= 100 ? 0xff7ac0 : x >= 50 ? 0x8fe3ff : 0xffe27a;
  const o = makeOverlay();
  const ctrl = { skip: false };
  o.on('pointerdown', () => { ctrl.skip = true; });
  const title = text3D(tier, 64, color, 0xa03a0a, 9);
  title.position.set(LW / 2, LH * 0.36);
  const value = text('0,00', 72, { fill: 0xffffff, stroke: 0x5a2600, strokeWidth: 10, shadow: 0xffb238, shadowBlur: 18, shadowDistance: 0 });
  value.position.set(LW / 2, LH * 0.56);
  const hint = text('натисни, щоб продовжити', 16, { font: 'Outfit, sans-serif', weight: '700', fill: 0xd9c9f5, strokeWidth: 3 });
  hint.position.set(LW / 2, LH * 0.72);
  hint.alpha = 0;
  o.addChild(title, value, hint);
  title.scale.set(0);
  sfx.big();
  await animate(250, (p) => { o.alpha = p; }, ease.linear);
  shake(14);
  await swingIn(title);
  let lastCoin = 0;
  await animate(2600, (p, now) => {
    value.text = fmt(amount * p);
    value.scale.set(1 + 0.05 * Math.sin(p * 40));
    o.rays.rotation += 0.01;
    title.y = LH * 0.36 + Math.sin(p * 12) * 4;
    title.scale.x = 1 + Math.sin(p * 9) * 0.04;
    if (now - lastCoin > 60) { coinShower(4); lastCoin = now; }
    if (Math.random() < 0.25) sfx.tick();
  }, ease.outCubic, 0, ctrl);
  value.text = fmt(amount);
  coinShower(30);
  hint.alpha = 1;
  ctrl.skip = false;
  await animate(1600, () => { o.rays.rotation += 0.01; }, ease.linear, 0, ctrl);
  await animate(300, (p) => { o.alpha = 1 - p; }, ease.linear);
  o.destroy({ children: true });
}

async function showFreeSpinsBanner(lines, sub, color = 0x8ff5ff) {
  const o = makeOverlay();
  const ctrl = { skip: false };
  o.on('pointerdown', () => { ctrl.skip = true; });
  const title = text3D(lines[0], 62, color, 0x0b5a6e, 9);
  title.position.set(LW / 2, LH * 0.33);
  const big = text3D(lines[1], 110, 0xffe27a, 0xa03a0a, 12);
  big.position.set(LW / 2, LH * 0.53);
  const subtitle = text(sub, 18, { font: 'Outfit, sans-serif', weight: '800', fill: 0xe9dcff, strokeWidth: 4 });
  subtitle.position.set(LW / 2, LH * 0.72);
  subtitle.alpha = 0;
  title.scale.set(0);
  big.scale.set(0);
  o.addChild(title, big, subtitle);
  sfx.scatter();
  await animate(250, (p) => { o.alpha = p; }, ease.linear);
  await swingIn(title, 600);
  coinShower(24);
  await swingIn(big, 650);
  subtitle.alpha = 1;
  await animate(2200, (p) => {
    o.rays.rotation -= 0.008;
    big.scale.set(1 + Math.sin(p * 18) * 0.04);
    big.rotation = Math.sin(p * 7) * 0.04;
  }, ease.linear, 0, ctrl);
  await animate(300, (p) => { o.alpha = 1 - p; }, ease.linear);
  o.destroy({ children: true });
}

function setTheme(free) {
  const from = skyLagoon.alpha;
  const to = free ? 1 : 0;
  document.body.classList.toggle('free-spins', free);
  animate(900, (p) => { skyLagoon.alpha = from + (to - from) * p; }, ease.inOutCubic);
}

/* ================================================================
   GAME LOGIC
   ================================================================ */
function evaluate(betValue) {
  const groups = new Map();
  forEachCell((cell) => {
    if (cell.sym >= SYMBOLS.length || !cell.view) return;
    if (!groups.has(cell.sym)) groups.set(cell.sym, []);
    groups.get(cell.sym).push(cell);
  });
  const wins = [];
  for (const [sym, cells] of groups) {
    if (cells.length < 8) continue;
    const tier = cells.length >= 12 ? 2 : cells.length >= 10 ? 1 : 0;
    wins.push({ sym, cells, pay: betValue * SYMBOLS[sym].pays[tier] });
  }
  return wins;
}

async function playRound(isFree, forceScatters = 0) {
  const betValue = bet();
  await clearBoard();
  grid = generateGrid(isFree, forceScatters);
  await dropNew();

  let roundWin = 0;
  let cascade = 0;
  for (;;) {
    const wins = evaluate(betValue);
    if (!wins.length) break;
    cascade++;
    const step = wins.reduce((a, w) => a + w.pay, 0);
    roundWin += step;
    setWin(roundWin);
    sfx.win(cascade);
    let i = 0;
    await Promise.all(wins.flatMap((w) => w.cells.map((cell) => highlight(cell, i++))));
    wins.forEach((w) => {
      const cx = w.cells.reduce((a, c) => a + c.view.x, 0) / w.cells.length;
      const cy = w.cells.reduce((a, c) => a + c.view.y, 0) / w.cells.length;
      floatText(`+${fmt(w.pay)}`, cx, cy, SYMBOLS[w.sym].color);
      say(`${SYMBOLS[w.sym].emoji} ${SYMBOLS[w.sym].name.toUpperCase()} × ${w.cells.length} = ${fmt(w.pay)}${cascade > 1 ? ` · КАСКАД ${cascade}` : ''}`, true);
    });
    shake(5 + cascade * 2);
    sfx.pop();
    await Promise.all(wins.flatMap((w) => w.cells.map(explode)));
    await wait(160);
    await tumble(isFree);
  }

  if (isFree && roundWin > 0) {
    const orbs = grid.flat().filter((c) => c.sym === ORB && c.view);
    if (orbs.length) {
      const mult = await collectOrbs(orbs);
      const before = roundWin;
      roundWin *= mult;
      setWin(roundWin);
      say(`${fmt(before)} × ${mult} = ${fmt(roundWin)}`, true);
      shake(10);
    }
  }

  const scatters = grid.flat().filter((c) => c.sym === SCATTER && c.view);
  let award = 0;
  if (!isFree && scatters.length >= 4) {
    const pay = betValue * (scatters.length >= 6 ? 100 : scatters.length === 5 ? 5 : 3);
    roundWin += pay;
    setWin(roundWin);
    award = FREE_SPINS_AWARD;
    await celebrateScatters(scatters);
  } else if (isFree && scatters.length >= 3) {
    award = FREE_SPINS_RETRIGGER;
    await celebrateScatters(scatters);
  }
  return { win: roundWin, award, betValue };
}

async function runFreeSpins(count, betValue) {
  state.free = { left: count, total: 0 };
  updateFreeHud();
  setTheme(true);
  await showFreeSpinsBanner(['ФРІСПІНИ', `${count}`], 'Сфери-множники до ×100 активні!');
  $('fs-hud').hidden = false;
  while (state.free.left > 0) {
    state.free.left--;
    updateFreeHud();
    setWin(0);
    const r = await playRound(true);
    state.free.total += r.win;
    state.balance += r.win;
    updateBalance();
    updateFreeHud();
    if (r.win) await showBigWin(r.win, betValue);
    if (r.award) {
      state.free.left += r.award;
      updateFreeHud();
      await showFreeSpinsBanner(['ЩЕ', `+${r.award}`], 'Додаткові фріспіни!', 0xffb2e0);
    }
    await wait(350);
  }
  const total = state.free.total;
  await showFreeSpinsBanner(['ВСЬОГО ВИГРАНО', fmt(total)], `за бонусну гру · ×${(total / betValue).toFixed(1)} ставки`, 0xffe27a);
  $('fs-hud').hidden = true;
  state.free = null;
  setTheme(false);
  setWin(total);
  say(`ФРІСПІНИ ЗАВЕРШЕНО · +${fmt(total)}`, true);
}

async function spin(options = {}) {
  if (state.busy) return;
  const betValue = bet();
  const cost = options.buy ? betValue * 100 : betValue;
  if (state.balance < cost) {
    if (options.buy) { toast('Недостатньо кредитів для купівлі бонусу.'); return; }
    state.balance = 5000;
    updateBalance();
    toast('Демо-бонус: баланс поповнено до 5 000 кредитів.');
    setAuto(false);
    return;
  }
  state.busy = true;
  setControlsLocked(true);
  state.balance -= cost;
  updateBalance();
  setWin(0);
  say(options.buy ? 'БОНУС КУПЛЕНО · ЧЕКАЄМО КВІТКИ…' : 'УДАЧІ!');
  sfx.spin();
  try {
    const r = await playRound(false, options.buy ? 4 + (Math.random() < 0.25 ? 1 : 0) : 0);
    state.balance += r.win;
    updateBalance();
    if (r.win) {
      await showBigWin(r.win, betValue);
      if (!r.award) say(`ВИГРАШ ${fmt(r.win)}`, true);
    } else if (!r.award) {
      say('СПРОБУЙ ЩЕ РАЗ — ФРУКТИ ВЖЕ ДОЗРІВАЮТЬ');
    }
    if (r.award) await runFreeSpins(r.award, betValue);
  } catch (err) {
    console.error(err);
  }
  state.busy = false;
  setControlsLocked(false);
  if (state.auto) setTimeout(() => state.auto && spin(), 450 * speed());
}

/* ================================================================
   UI
   ================================================================ */
let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}
function say(msg, pop = false) {
  const m = $('message');
  m.textContent = msg;
  m.classList.remove('pop');
  if (pop) { void m.offsetWidth; m.classList.add('pop'); }
}
function updateBalance() {
  $('balance').textContent = fmt(state.balance);
  $('bet').textContent = fmt(bet());
  $('buy-price').textContent = fmt(bet() * 100);
  $('buy-modal-price').textContent = fmt(bet() * 100);
}
let shownWin = 0;
function setWin(v) {
  const el = $('win-amount');
  const from = shownWin;
  shownWin = v;
  if (v === 0) { el.textContent = fmt(0); return; }
  animate(450, (p) => { el.textContent = fmt(from + (v - from) * p); }, ease.outCubic);
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}
function updateFreeHud() {
  if (!state.free) return;
  $('fs-left').textContent = state.free.left;
  $('fs-win').textContent = fmt(state.free.total);
}
function setControlsLocked(locked) {
  $('spin-button').disabled = locked;
  $('spin-button').classList.toggle('spinning', locked);
  ['bet-down', 'bet-up', 'buy-button'].forEach((id) => { $(id).disabled = locked; });
}
function setAuto(on) {
  state.auto = on;
  $('auto-button').setAttribute('aria-pressed', String(on));
}

function buildPaytable() {
  const rows = ['<span></span><span class="pt-head">8–9</span><span class="pt-head">10–11</span><span class="pt-head">12+</span>'];
  SYMBOLS.forEach((s) => {
    rows.push(`<span class="pt-sym"><span>${s.emoji}</span>${s.name}</span>${s.pays.map((p) => `<span class="pt-val">×${p}</span>`).join('')}`);
  });
  $('paytable').innerHTML = rows.join('');
}

function setupControls() {
  $('spin-button').addEventListener('click', () => spin());
  $('bet-down').addEventListener('click', () => { state.betIndex = Math.max(0, state.betIndex - 1); updateBalance(); sfx.click(); });
  $('bet-up').addEventListener('click', () => { state.betIndex = Math.min(BETS.length - 1, state.betIndex + 1); updateBalance(); sfx.click(); });
  $('turbo-button').addEventListener('click', () => {
    state.turbo = !state.turbo;
    $('turbo-button').setAttribute('aria-pressed', String(state.turbo));
    toast(state.turbo ? 'Турбо-режим увімкнено' : 'Турбо-режим вимкнено');
  });
  $('auto-button').addEventListener('click', () => {
    setAuto(!state.auto);
    if (state.auto && !state.busy) spin();
  });
  $('sound-toggle').addEventListener('click', async () => {
    state.sound = !state.sound;
    $('sound-icon').textContent = state.sound ? '🔊' : '🔇';
    $('sound-toggle').classList.toggle('sound-on', state.sound);
    $('sound-toggle').setAttribute('aria-label', state.sound ? 'Вимкнути звук' : 'Увімкнути звук');
    if (state.sound) { audioCtx ??= new AudioContext(); if (audioCtx.state === 'suspended') await audioCtx.resume(); sfx.click(); }
  });

  const openModal = (id, open) => {
    $(id).classList.toggle('open', open);
    $(id).setAttribute('aria-hidden', String(!open));
  };
  document.querySelectorAll('.modal-backdrop').forEach((m) => {
    m.addEventListener('click', (e) => {
      if (e.target === m || e.target.closest('[data-close]')) openModal(m.id, false);
    });
  });
  $('info-button').addEventListener('click', () => openModal('modal', true));
  $('buy-button').addEventListener('click', () => { if (!state.busy) openModal('buy-modal', true); });
  $('buy-confirm').addEventListener('click', () => { openModal('buy-modal', false); spin({ buy: true }); });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { openModal('modal', false); openModal('buy-modal', false); }
    const modalOpen = document.querySelector('.modal-backdrop.open');
    if (e.code === 'Space' && !modalOpen && !e.target.closest?.('button')) { e.preventDefault(); spin(); }
  });

  // 3D tilt of the board following the pointer
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tilt = $('board-tilt');
  const cabinet = $('cabinet');
  if (!reduced) {
    cabinet.addEventListener('pointermove', (e) => {
      const b = tilt.getBoundingClientRect();
      const nx = (e.clientX - (b.left + b.width / 2)) / b.width;
      const ny = (e.clientY - (b.top + b.height / 2)) / b.height;
      tilt.style.setProperty('--ry', `${(nx * 7).toFixed(2)}deg`);
      tilt.style.setProperty('--rx', `${(-ny * 6).toFixed(2)}deg`);
    });
    cabinet.addEventListener('pointerleave', () => {
      tilt.style.setProperty('--ry', '0deg');
      tilt.style.setProperty('--rx', '0deg');
    });
  }
}

/* ================================================================
   SOUND (Web Audio synth)
   ================================================================ */
let audioCtx;
function tone(freq, dur = 0.12, type = 'sine', vol = 0.05, delay = 0, slide = 0) {
  if (!state.sound) return;
  audioCtx ??= new AudioContext();
  const t0 = audioCtx.currentTime + delay;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(audioCtx.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}
const sfx = {
  click: () => tone(660, 0.06, 'square', 0.025),
  spin: () => tone(220, 0.25, 'sawtooth', 0.03, 0, 520),
  land: () => tone(150, 0.1, 'triangle', 0.07, 0, 70),
  pop: () => { tone(900, 0.12, 'square', 0.03, 0, 200); tone(1400, 0.08, 'sine', 0.03, 0.03); },
  win: (n) => { const base = 523 * 2 ** (Math.min(n - 1, 6) / 12); [0, 4, 7, 12].forEach((s, i) => tone(base * 2 ** (s / 12), 0.22, 'triangle', 0.05, i * 0.07)); },
  orb: () => tone(500, 0.4, 'sine', 0.06, 0, 1600),
  scatter: () => [0, 3, 7, 10, 12, 15].forEach((s, i) => tone(440 * 2 ** (s / 12), 0.3, 'triangle', 0.05, i * 0.08)),
  big: () => [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone(392 * 2 ** (s / 12), 0.4, 'square', 0.035, i * 0.09)),
  tick: () => tone(1800 + Math.random() * 400, 0.03, 'sine', 0.015),
};

/* ================================================================
   MAIN LOOP
   ================================================================ */
function tick(ticker) {
  const dt = Math.min(ticker.deltaTime, 3);
  const dms = ticker.deltaMS;
  const now = performance.now();
  const t = now / 1000;

  for (const tw of tweens) {
    tw.t += dms;
    if (tw.t < 0) continue;
    const p = tw.ctrl?.skip ? 1 : Math.min(1, tw.t / tw.d);
    tw.update(tw.easing(p), now);
    if (p >= 1) { tweens.delete(tw); tw.resolve(); }
  }

  // background
  const fast = state.busy ? 2.4 : 1;
  rays.rotation += 0.0012 * dt * (state.free ? 3 : 1);
  for (const f of floaters) {
    f.z -= 2.4 * dt * fast;
    if (f.z < 60) { f.z = 1800; f.x = rand(-900, 900); f.y = rand(-700, 700); }
    const persp = FOCAL / f.z;
    f.s.x = LW / 2 + f.x * persp;
    f.s.y = LH / 2 + f.y * persp;
    const sc = persp * 0.5;
    f.s.scale.set(sc * Math.cos(t * f.spin + f.phase), sc);
    f.s.rotation = Math.sin(t * 0.7 + f.phase) * 0.4;
    f.s.alpha = Math.min(1, (1800 - f.z) / 500) * Math.min(1, (f.z - 60) / 260) * 0.5;
  }

  // idle symbols: gentle 3D sway
  for (const col of grid) {
    for (const cell of col) {
      const v = cell.view;
      if (!v) continue;
      if (v.burst) v.burst.rotation += 0.02 * dt;
      if (v.busy) continue;
      if (cell.sym === ORB) {
        v.body.scale.set(0.82 + 0.18 * Math.cos(t * 2.4 + v.phase), 1 + 0.03 * Math.sin(t * 3 + v.phase));
        v.body.y = Math.sin(t * 2 + v.phase) * 3;
        v.glow.alpha = 0.35 + 0.2 * Math.sin(t * 4 + v.phase);
      } else {
        v.body.rotation = Math.sin(t * 1.5 + v.phase) * 0.04;
        v.body.skew.y = Math.sin(t * 1.1 + v.phase) * 0.05;
        v.body.scale.set(1 + Math.sin(t * 2 + v.phase) * 0.02);
      }
    }
  }

  // particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dms / 1000;
    if (p.life <= 0) { p.s.destroy(); particles.splice(i, 1); continue; }
    p.vx *= p.drag; p.vy *= p.drag; p.vz *= p.drag;
    p.vy += p.g * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z = Math.max(-FOCAL * 0.75, p.z + p.vz * dt);
    p.flipA += p.flip * dt;
    const persp = FOCAL / (FOCAL + p.z);
    p.s.x = p.vpx + (p.x - p.vpx) * persp;
    p.s.y = p.vpy + (p.y - p.vpy) * persp;
    p.s.scale.set(p.size * persp * (p.flip ? Math.cos(p.flipA) : 1), p.size * persp);
    p.s.rotation += p.spin * dt;
    p.s.alpha = Math.min(1, (p.life / p.max) * 2);
  }

  // camera shake
  if (shakeAmount > 0.1) {
    world.x = rand(-1, 1) * shakeAmount;
    world.y = rand(-1, 1) * shakeAmount;
    shakeAmount *= 0.88;
  } else { world.x = 0; world.y = 0; }
}

/* ================================================================
   START
   ================================================================ */
async function start() {
  await app.init({ backgroundAlpha: 0, antialias: true, autoDensity: true, resolution: Math.min(window.devicePixelRatio || 1, 2), preference: 'webgl' });
  $('game-canvas').appendChild(app.canvas);
  try {
    await Promise.race([
      Promise.all([document.fonts.load('900 40px "Lilita One"'), document.fonts.load('800 20px Outfit')]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch { /* fonts are optional */ }
  buildTextures();
  buildScene();
  resize();
  new ResizeObserver(resize).observe($('canvas-wrap'));
  app.ticker.add(tick);
  buildPaytable();
  setupControls();
  updateBalance();
  grid = generateGrid(false);
  // avoid an accidental free-spin trigger on the intro board
  forEachCell((cell, c, r) => { if (cell.sym === SCATTER && c % 2) grid[c][r] = randomCell(false); });
  state.busy = true;
  setControlsLocked(true);
  await dropNew();
  state.busy = false;
  setControlsLocked(false);
}

start().catch((error) => {
  console.error('Не вдалося запустити PIXI:', error);
  toast('Не вдалося завантажити слот. Онови сторінку.');
});
