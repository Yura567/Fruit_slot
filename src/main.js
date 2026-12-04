import { Application, Container, Graphics, Text, Sprite, Rectangle, BlurFilter } from 'pixi.js';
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
const UI_FONT = 'Outfit, sans-serif';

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
const CONFETTI_COLORS = [0xffd25c, 0xff4f8b, 0x2fd3c4, 0xffffff, 0xb06cff, 0x8ee05a];

/* ================================================================
   STATE
   ================================================================ */
const state = { balance: 5000, betIndex: 3, busy: false, auto: false, turbo: false, sound: false, free: null };
const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const bet = () => BETS[state.betIndex];
const rand = (a, b) => a + Math.random() * (b - a);
const speed = () => (state.turbo ? 0.5 : 1);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

/* ================================================================
   PIXI SETUP
   ================================================================ */
const app = new Application();
const root = new Container();
const world = new Container();
const bgLayer = new Container();
const farLayer = new Container();
const midLayer = new Container();
const boardLayer = new Container();
const symbolLayer = new Container();
const fxLayer = new Container();
const labelLayer = new Container();
const nearLayer = new Container();
const uiLayer = new Container();
const TEX = {};
let grid = [];
let shakeAmount = 0;
let skyLagoon;
let rays;
let sunGlow;
let cascadePill;
let nextAttract = 0;
const parallax = { x: 0, y: 0, tx: 0, ty: 0 };
const views = new Set();
const floaters = [];
const motes = [];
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
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  outCubic: (t) => 1 - (1 - t) ** 3,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outBack: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
};

function animate(duration, update, easing = ease.outCubic, delay = 0, ctrl = null) {
  return new Promise((resolve) => {
    tweens.add({ t: -delay * speed(), d: Math.max(1, duration * speed()), update, easing, resolve, ctrl });
  });
}
const wait = (ms) => animate(ms, () => {}, ease.linear);
const cellPos = (c, r) => ({ x: c * CELL + CELL / 2, y: r * CELL + CELL / 2 });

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
  if (opts.shadow !== false) style.dropShadow = { color: opts.shadow ?? 0x000000, blur: opts.shadowBlur ?? 4, distance: opts.shadowDistance ?? 3, angle: Math.PI / 2, alpha: opts.shadowAlpha ?? 0.7 };
  const t = new Text({ text: str, resolution: 2, style });
  t.anchor.set(0.5);
  return t;
}

/** Text with a stacked extrusion so it reads as a solid 3D block. */
function text3D(str, size, fill, sideColor, depth = 8) {
  const c = new Container();
  for (let i = depth; i > 0; i--) {
    const s = text(str, size, { fill: lerpColor(sideColor, 0x000000, (i / depth) * 0.55), stroke: 0x1a0320, shadow: false });
    s.y = i * (size / 70) + 1;
    c.addChild(s);
  }
  c.addChild(text(str, size, { fill, stroke: 0x3a0a1a, shadow: false }));
  const shine = text(str, size, { fill: 0xffffff, stroke: false, shadow: false });
  shine.alpha = 0.32;
  shine.y = -size * 0.04;
  const mask = new Graphics().rect(-1200, -size, 2400, size * 0.62).fill(0xffffff);
  shine.mask = mask;
  c.addChild(mask, shine);
  c.setText = (v) => c.children.forEach((ch) => { if (ch instanceof Text) ch.text = v; });
  return c;
}

/* ================================================================
   TEXTURES (procedural, baked once)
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
  g.circle(x, y, r).fill(dark);
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    g.circle(x - r * 0.22 * t, y - r * 0.26 * t, r * (1 - t * 0.8)).fill(lerpColor(dark, light, t));
  }
  g.circle(x, y, r).stroke({ color: lerpColor(light, 0xffffff, 0.5), alpha: 0.5, width: 2 });
  g.ellipse(x - r * 0.28, y - r * 0.5, r * 0.4, r * 0.18).fill({ color: 0xffffff, alpha: 0.6 });
  g.circle(x + r * 0.4, y + r * 0.45, r * 0.1).fill({ color: 0xffffff, alpha: 0.2 });
}

function buildTextures() {
  const S = CELL;
  const h = S / 2;
  TEX.sym = SYMBOLS.map((sym) => {
    const c = new Container();
    const g = new Graphics();
    softGlow(g, h, h, 46, sym.color, 10, sym.premium ? 0.06 : 0.04);
    c.addChild(g);
    const e = text(sym.emoji, sym.premium ? 74 : 68, { font: EMOJI_FONT, weight: '400', stroke: false, shadow: 0x0c0218, shadowBlur: 5, shadowDistance: 4, shadowAlpha: 0.55 });
    e.position.set(h, h);
    c.addChild(e);
    if (sym.premium) {
      const sp = new Graphics();
      sp.star(h - 28, h - 30, 4, 8, 1.6).fill({ color: 0xffffff, alpha: 0.95 });
      sp.star(h + 30, h + 22, 4, 5, 1.2).fill({ color: 0xffffff, alpha: 0.7 });
      c.addChild(sp);
    }
    return bake(c, S, S);
  });

  {
    const c = new Container();
    const g = new Graphics();
    softGlow(g, h, h, 54, SCATTER_COLOR, 12, 0.07);
    sphere(g, h, h, 42, 0x6a0840, 0xff9fd2);
    c.addChild(g);
    const e = text('🌺', 60, { font: EMOJI_FONT, weight: '400', stroke: false, shadow: 0x2a0018, shadowDistance: 4 });
    e.position.set(h, h - 4);
    c.addChild(e);
    const ribbon = new Graphics().roundRect(h - 40, h + 26, 80, 20, 10).fill(0xffd25c).stroke({ color: 0x7a3a02, width: 2 });
    c.addChild(ribbon);
    const label = text('SCATTER', 13, { font: UI_FONT, fill: 0x5a1a00, stroke: false, shadow: false, letterSpacing: 1 });
    label.position.set(h, h + 36);
    c.addChild(label);
    TEX.scatter = bake(c, S, S);
  }
  {
    const c = new Container();
    const g = new Graphics();
    g.star(70, 70, 14, 70, 30).fill({ color: 0xffe08a, alpha: 0.45 });
    g.star(70, 70, 14, 58, 26, Math.PI / 14).fill({ color: 0xff7ac0, alpha: 0.4 });
    c.addChild(g);
    TEX.burst = bake(c, 140, 140);
  }
  const ORB_COLORS = [[0x0a5a24, 0x9dffbf], [0x0a3478, 0x9fd8ff], [0x40087a, 0xe6b0ff], [0x7a1404, 0xffe58a]];
  TEX.orbs = ORB_COLORS.map(([dark, light]) => {
    const c = new Container();
    const g = new Graphics();
    softGlow(g, h, h, 54, light, 12, 0.05);
    sphere(g, h, h, 42, dark, light);
    c.addChild(g);
    return bake(c, S, S);
  });
  {
    const c = new Container();
    const g = new Graphics();
    softGlow(g, 80, 80, 80, 0xffffff, 18, 0.07);
    c.addChild(g);
    TEX.glow = bake(c, 160, 160);
  }
  {
    const c = new Container();
    const g = new Graphics();
    for (let i = 10; i > 0; i--) g.ellipse(55, 17, 5 + i * 5, 2 + i * 1.5).fill({ color: 0x000000, alpha: 0.07 });
    c.addChild(g);
    TEX.shadow = bake(c, 110, 34);
  }
  {
    const c = new Container();
    const g = new Graphics();
    for (let i = 0; i < 6; i++) g.circle(80, 80, 70 - i).stroke({ color: 0xffffff, width: 2 + i * 1.6, alpha: 0.12 });
    g.circle(80, 80, 70).stroke({ color: 0xffffff, width: 3, alpha: 0.9 });
    c.addChild(g);
    TEX.ring = bake(c, 160, 160);
  }
  {
    const c = new Container();
    const g = new Graphics().poly([2, 18, 10, 0, 20, 12, 14, 22]).fill(0xffffff);
    g.poly([10, 0, 20, 12, 12, 10]).fill({ color: 0x000000, alpha: 0.25 });
    c.addChild(g);
    TEX.shard = bake(c, 22, 22);
  }
  {
    const c = new Container();
    const g = new Graphics().circle(8, 8, 7).fill(0xffffff);
    g.circle(6, 5, 2.4).fill({ color: 0xffffff, alpha: 0.9 });
    c.addChild(g);
    TEX.drop = bake(c, 16, 16);
  }
  {
    const c = new Container();
    const g = new Graphics();
    softGlow(g, 16, 16, 16, 0xffffff, 6, 0.12);
    g.star(16, 16, 4, 15, 3).fill(0xffffff);
    c.addChild(g);
    TEX.star = bake(c, 32, 32);
  }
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
  {
    const c = new Container();
    c.addChild(new Graphics().roundRect(0, 0, 10, 16, 2).fill(0xffffff));
    TEX.confetti = bake(c, 10, 16);
  }
}

const orbTier = (m) => (m >= 50 ? 3 : m >= 12 ? 2 : m >= 6 ? 1 : 0);
const colorOf = (sym) => (sym === SCATTER ? SCATTER_COLOR : sym === ORB ? 0xffd25c : SYMBOLS[sym].color);

/* ================================================================
   SCENE
   ================================================================ */
function buildSky(top, mid, bottom) {
  const g = new Graphics();
  const steps = 48;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const color = t < 0.55 ? lerpColor(top, mid, t / 0.55) : lerpColor(mid, bottom, (t - 0.55) / 0.45);
    g.rect(-60, -60 + ((LH + 120) / steps) * i, LW + 120, (LH + 120) / steps + 1).fill(color);
  }
  return g;
}

function makeFloater(layer, depth) {
  const s = new Sprite(TEX.sym[Math.floor(Math.random() * SYMBOLS.length)]);
  s.anchor.set(0.5);
  layer.addChild(s);
  const f = { s, depth, phase: rand(0, 6), spin: rand(0.4, 1.4), vy: rand(0.15, 0.45) * (1.4 - depth), x: 0, y: 0 };
  resetFloater(f, true);
  floaters.push(f);
}
function resetFloater(f, anywhere) {
  if (f.depth >= 1) {
    f.x = Math.random() < 0.5 ? rand(-50, BX + 6) : rand(LW - BX - 6, LW + 50);
  } else {
    f.x = rand(-40, LW + 40);
  }
  f.y = anywhere ? rand(-60, LH + 60) : LH + 90;
}

function buildScene() {
  app.stage.addChild(root);
  root.addChild(world);
  world.pivot.set(LW / 2, LH / 2);
  world.position.set(LW / 2, LH / 2);
  world.addChild(bgLayer, boardLayer, nearLayer, uiLayer);

  bgLayer.addChild(buildSky(0x170a40, 0x5a1872, 0xf06a3a));
  skyLagoon = buildSky(0x03102c, 0x0b3a6a, 0x13a89a);
  skyLagoon.alpha = 0;
  bgLayer.addChild(skyLagoon);

  sunGlow = new Sprite(TEX.glow);
  sunGlow.anchor.set(0.5);
  sunGlow.position.set(LW / 2, LH * 0.78);
  sunGlow.scale.set(5.5, 3.2);
  sunGlow.tint = 0xffb04a;
  sunGlow.alpha = 0.55;
  bgLayer.addChild(sunGlow);

  rays = new Graphics();
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const b = a + Math.PI / 30;
    rays.poly([0, 0, Math.cos(a) * 1000, Math.sin(a) * 1000, Math.cos(b) * 1000, Math.sin(b) * 1000]).fill({ color: 0xffffff, alpha: 0.04 });
  }
  rays.position.set(LW / 2, LH * 0.78);
  bgLayer.addChild(rays);

  // depth-of-field layers: far (blurred), mid (soft) and near (very blurred, in front of the board edges)
  farLayer.filters = [new BlurFilter({ strength: 5, quality: 3 })];
  midLayer.filters = [new BlurFilter({ strength: 1.5, quality: 2 })];
  nearLayer.filters = [new BlurFilter({ strength: 9, quality: 3 })];
  bgLayer.addChild(farLayer, midLayer);
  for (let i = 0; i < 14; i++) makeFloater(farLayer, 0.25);
  for (let i = 0; i < 8; i++) makeFloater(midLayer, 0.5);
  for (let i = 0; i < 4; i++) makeFloater(nearLayer, 1);
  for (let i = 0; i < 40; i++) {
    const s = new Sprite(TEX.star);
    s.anchor.set(0.5);
    midLayer.addChild(s);
    motes.push({ s, x: rand(0, LW), y: rand(0, LH), z: rand(0.2, 1), phase: rand(0, 6) });
  }

  // board panel
  const panel = new Graphics();
  panel.roundRect(BX - 10, BY - 10, BW + 20, BH + 20, 24).fill({ color: 0x0c0524, alpha: 0.7 });
  panel.roundRect(BX - 10, BY - 10, BW + 20, BH + 20, 24).stroke({ color: 0xffffff, width: 1, alpha: 0.12 });
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const x = BX + c * CELL + 4;
      const y = BY + r * CELL + 4;
      panel.roundRect(x, y, CELL - 8, CELL - 8, 18).fill({ color: 0xffffff, alpha: (c + r) % 2 ? 0.03 : 0.05 });
      panel.roundRect(x, y, CELL - 8, (CELL - 8) * 0.5, 18).fill({ color: 0xffffff, alpha: 0.015 });
    }
  }
  boardLayer.addChild(panel);

  symbolLayer.position.set(BX, BY);
  fxLayer.position.set(BX, BY);
  labelLayer.position.set(BX, BY);
  const mask = new Graphics().rect(BX - 8, BY - 4, BW + 16, BH + 8).fill(0xffffff);
  boardLayer.addChild(mask, symbolLayer, fxLayer, labelLayer);
  symbolLayer.mask = mask;

  // cascade pill
  cascadePill = new Container();
  const pillBg = new Graphics().roundRect(-130, -13, 260, 26, 13).fill({ color: 0x0c0524, alpha: 0.9 }).stroke({ color: 0xffd25c, width: 1.5, alpha: 0.7 });
  const pillText = text('', 15, { font: UI_FONT, weight: '800', fill: 0xffe39a, stroke: false, shadow: false, letterSpacing: 1 });
  cascadePill.addChild(pillBg, pillText);
  cascadePill.label = pillText;
  cascadePill.position.set(LW / 2, LH - 15);
  cascadePill.scale.set(1, 0);
  uiLayer.addChild(cascadePill);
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
   SYMBOL VIEWS — each view carries 3D params rendered every frame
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
  v.sortableChildren = true;
  const shadow = new Sprite(TEX.shadow);
  shadow.anchor.set(0.5);
  shadow.y = 44;
  shadow.zIndex = 0;
  const glow = new Sprite(TEX.glow);
  glow.anchor.set(0.5);
  glow.tint = colorOf(cell.sym);
  glow.alpha = 0;
  glow.zIndex = 1;
  v.addChild(shadow, glow);
  if (cell.sym === SCATTER) {
    v.burst = new Sprite(TEX.burst);
    v.burst.anchor.set(0.5);
    v.burst.zIndex = 1;
    v.addChild(v.burst);
  }
  const body = new Container();
  body.zIndex = 2;
  const tex = cell.sym === ORB ? TEX.orbs[orbTier(cell.mult)] : cell.sym === SCATTER ? TEX.scatter : TEX.sym[cell.sym];
  const art = new Sprite(tex);
  art.anchor.set(0.5);
  body.addChild(art);
  if (cell.sym === ORB) {
    const label = text(`×${cell.mult}`, cell.mult >= 100 ? 28 : 34, { fill: 0xfff6c8, stroke: 0x2a0640, strokeWidth: 6 });
    label.y = 1;
    body.addChild(label);
    v.orbits = [0, 1, 2].map(() => {
      const s = new Sprite(TEX.star);
      s.anchor.set(0.5);
      v.addChild(s);
      return s;
    });
  }
  v.addChild(body);
  Object.assign(v, { body, glow, shadow, sym: cell.sym, phase: Math.random() * Math.PI * 2, busy: false, z: 0, flip: 0, tilt: 0, sq: 0, rot: 0, glowA: 0 });
  cell.view = v;
  symbolLayer.addChild(v);
  views.add(v);
  return v;
}
function killView(v) {
  views.delete(v);
  v.destroy({ children: true });
}

function renderView(v, t) {
  const idle = v.busy ? 0 : 1;
  const isOrb = v.sym === ORB;
  const persp = FOCAL / (FOCAL - Math.min(v.z, FOCAL * 0.6));
  let flip = v.flip;
  if (idle) flip += isOrb ? Math.sin(t * 2.2 + v.phase) * 0.6 : Math.sin(t * 1.3 + v.phase) * 0.14;
  const breathe = idle * Math.sin(t * 2 + v.phase) * 0.02;
  const cf = Math.cos(flip);
  v.body.scale.set(cf * persp * (1 + v.sq * 0.8 + breathe), Math.cos(v.tilt) * persp * (1 - v.sq + breathe));
  v.body.skew.y = Math.sin(flip) * 0.12;
  v.body.rotation = v.rot + idle * Math.sin(t * 1.5 + v.phase) * 0.035;
  v.body.y = -v.z * 0.5 + v.sq * CELL * 0.18 + (isOrb && idle ? Math.sin(t * 2 + v.phase) * 3 : 0);
  const sh = Math.max(0.2, Math.min(1, 1 - v.z / 160));
  v.shadow.scale.set((0.5 + 0.5 * Math.abs(cf)) * sh, sh);
  v.shadow.alpha = 0.6 * sh * Math.abs(Math.cos(v.tilt));
  v.glow.alpha = v.glowA + (isOrb && idle ? 0.3 + 0.15 * Math.sin(t * 4 + v.phase) : 0);
  v.glow.scale.set(1 + v.glowA * 0.3);
  if (v.burst) v.burst.rotation = t * 0.6;
  if (v.orbits) {
    v.orbits.forEach((s, i) => {
      const a = t * 2.4 + v.phase + (i * Math.PI * 2) / 3;
      const front = Math.sin(a) > 0;
      s.x = Math.cos(a) * 54 * persp;
      s.y = v.body.y + Math.sin(a) * 15 - Math.cos(a) * 8;
      s.zIndex = front ? 3 : 1;
      s.scale.set(front ? 0.6 : 0.35);
      s.alpha = front ? 1 : 0.45;
    });
  }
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
    s, vpx, vpy, x, y, z: o.z ?? 0, vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0, g: o.g ?? 0.35, life, max: life,
    spin: o.spin ?? rand(-0.2, 0.2), flip: o.flip ?? rand(0.08, 0.25), flipA: rand(0, 6), tilt: o.tilt ?? 0, tiltA: rand(0, 6),
    size: o.size ?? 1, drag: o.drag ?? 0.985, sway: o.sway ?? 0,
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
      vz: rand(-16, 4), size: rand(0.7, 1.5), spin: rand(-0.35, 0.35), flip: rand(0.15, 0.4), tilt: rand(0.1, 0.3), life: rand(0.7, 1.1),
    });
  }
  for (let i = 0; i < 10 * power; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = rand(2, 7);
    spawn(TEX.drop, fxLayer, vpx, vpy, x, y, { tint: color, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 3, vz: rand(-12, 2), size: rand(0.5, 1.2), flip: 0, life: rand(0.5, 0.9) });
  }
  for (let i = 0; i < 5; i++) {
    spawn(TEX.star, fxLayer, vpx, vpy, x + rand(-20, 20), y + rand(-20, 20), { vx: rand(-2, 2), vy: rand(-4, -1), vz: rand(-8, 0), g: 0.05, size: rand(0.6, 1.2), flip: 0, spin: 0.1, life: rand(0.5, 0.9) });
  }
}

/** A flat ring lying in perspective on the board, expanding outward. */
function shockwave(x, y, color, layer = fxLayer, scale = 1) {
  const s = new Sprite(TEX.ring);
  s.anchor.set(0.5);
  s.tint = color;
  s.position.set(x, y);
  layer.addChild(s);
  animate(650, (p) => {
    const k = (0.2 + p * 1.3) * scale;
    s.scale.set(k, k * 0.36);
    s.alpha = (1 - p) * 0.9;
  }, ease.outCubic).then(() => s.destroy());
}

function coinShower(count) {
  for (let i = 0; i < count; i++) {
    spawn(TEX.coin, uiLayer, LW / 2, LH / 2, LW / 2 + rand(-60, 60), LH * 0.58 + rand(-20, 20), {
      vx: rand(-9, 9), vy: rand(-17, -8), vz: rand(-14, 6), g: 0.45, size: rand(0.6, 1.1), flip: rand(0.15, 0.35), spin: rand(-0.05, 0.05), life: rand(1.6, 2.4), drag: 0.995,
    });
  }
}
function confetti(count) {
  for (let i = 0; i < count; i++) {
    spawn(TEX.confetti, uiLayer, LW / 2, LH / 2, rand(-20, LW + 20), rand(-80, -10), {
      tint: CONFETTI_COLORS[i % CONFETTI_COLORS.length], vx: rand(-1.5, 1.5), vy: rand(1, 3), vz: rand(-6, 6), z: rand(-200, 200),
      g: 0.04, size: rand(0.6, 1.1), flip: rand(0.15, 0.3), tilt: rand(0.1, 0.25), spin: rand(-0.08, 0.08), life: rand(3, 4.5), drag: 0.99, sway: rand(0.4, 1),
    });
  }
}

/* ================================================================
   ANIMATIONS
   ================================================================ */
async function land(v, sound) {
  if (sound) sfx.land();
  await animate(340, (p) => { v.sq = 0.22 * Math.cos(p * Math.PI * 3) * (1 - p); }, ease.linear);
  v.sq = 0;
}

/** New board: symbols fall from depth while spinning around their Y axis. */
async function dropNew() {
  const ps = [];
  forEachCell((cell, c, r) => {
    const v = createView(cell);
    const t = cellPos(c, r);
    const y0 = t.y - BH * 0.75 - rand(0, 40);
    v.x = t.x;
    v.y = y0;
    v.busy = true;
    v.z = -280;
    v.flip = Math.PI * 2;
    v.alpha = 0;
    const dir = Math.random() < 0.5 ? -1 : 1;
    ps.push(animate(560, (p) => {
      v.y = y0 + (t.y - y0) * ease.inQuad(p);
      v.z = -280 * (1 - ease.outQuad(p));
      v.flip = dir * Math.PI * 2 * (1 - ease.outCubic(p));
      v.alpha = Math.min(1, p * 3);
    }, ease.linear, c * 70 + (ROWS - 1 - r) * 40).then(() => land(v, r === ROWS - 1)).then(() => { v.busy = false; v.flip = 0; v.z = 0; }));
  });
  await Promise.all(ps);
}

/** Old board: symbols tip backwards in 3D like cards and sink into depth. */
async function clearBoard() {
  const ps = [];
  forEachCell((cell, c, r) => {
    const v = cell.view;
    if (!v) return;
    cell.view = null;
    v.busy = true;
    const y0 = v.y;
    ps.push(animate(380, (p) => {
      v.tilt = p * Math.PI * 0.5;
      v.z = -180 * p;
      v.y = y0 + 40 * p * p;
      v.alpha = 1 - p * 0.5;
    }, ease.inQuad, c * 40 + r * 22).then(() => killView(v)));
  });
  await Promise.all(ps);
}

async function fallTo(v, y1, delay, sound) {
  const y0 = v.y;
  const dist = y1 - y0;
  v.busy = true;
  await animate(230 + Math.sqrt(Math.abs(dist)) * 11, (p) => {
    v.y = y0 + dist * p;
    v.sq = -0.1 * p;
  }, ease.inQuad, delay);
  v.y = y1;
  await land(v, sound);
  v.busy = false;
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

/** Winning symbol rises toward the camera and spins a full turn. */
function highlight(cell, i) {
  const v = cell.view;
  v.busy = true;
  symbolLayer.addChild(v);
  return animate(760, (p, now, first) => {
    if (first) shockwave(v.x, v.y + 40, colorOf(cell.sym));
    v.z = 80 * ease.outCubic(Math.min(1, p * 2.2));
    v.flip = Math.PI * 2 * ease.inOutCubic(p);
    v.glowA = Math.min(1, p * 3) * 0.95;
  }, ease.linear, i * 18);
}

function explode(cell) {
  const v = cell.view;
  burst3D(v.x, v.y - v.z * 0.5, colorOf(cell.sym));
  cell.view = null;
  return animate(180, (p) => {
    v.z = 80 + 140 * p;
    v.alpha = 1 - p;
  }, ease.linear).then(() => killView(v));
}

/** Idle attract: a random symbol occasionally does a showy 3D turn. */
function attract() {
  const pool = grid.flat().filter((c) => c.view && !c.view.busy);
  if (!pool.length) return;
  const v = pool[Math.floor(Math.random() * pool.length)].view;
  v.busy = true;
  let sparkled = false;
  animate(1000, (p) => {
    if (v.destroyed) return;
    v.flip = Math.PI * 2 * ease.inOutCubic(p);
    v.z = 36 * Math.sin(p * Math.PI);
    v.glowA = 0.55 * Math.sin(p * Math.PI);
    if (!sparkled && p > 0.5) {
      sparkled = true;
      for (let i = 0; i < 4; i++) spawn(TEX.star, fxLayer, BW / 2, BH / 2, v.x + rand(-34, 34), v.y + rand(-34, 20), { vx: rand(-1, 1), vy: rand(-2, -0.5), vz: rand(-6, 0), g: 0, flip: 0, size: rand(0.4, 0.8), life: 0.6 });
    }
  }, ease.linear).then(() => { if (!v.destroyed) Object.assign(v, { busy: false, flip: 0, z: 0, glowA: 0 }); });
}

function floatText(str, x, y, color, layer = labelLayer, size = 40) {
  const t = text(str, size, { fill: 0xffffff, stroke: 0x3a0a4a, strokeWidth: 7, shadow: color, shadowBlur: 12, shadowDistance: 0, shadowAlpha: 1 });
  t.position.set(x, y);
  t.scale.set(0);
  layer.addChild(t);
  animate(1300, (p) => {
    const pop = p < 0.2 ? ease.outBack(p / 0.2) : 1;
    // swings in on the Y axis, then floats up
    t.scale.set(pop * Math.cos((1 - Math.min(1, p * 4)) * Math.PI * 0.5), pop);
    t.y = y - 50 * ease.outCubic(p);
    t.alpha = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1;
  }, ease.linear).then(() => t.destroy());
}

function showCascade(str) {
  const from = cascadePill.scale.y;
  cascadePill.label.text = str;
  animate(420, (p) => { cascadePill.scale.y = from > 0.5 ? Math.abs(Math.cos(p * Math.PI)) : ease.outBack(p); }, ease.linear);
}
function hideCascade() {
  if (cascadePill.scale.y < 0.01) return;
  animate(260, (p) => { cascadePill.scale.y = 1 - p; }, ease.inQuad);
}

function shake(amount) {
  shakeAmount = Math.max(shakeAmount, amount);
}
function punch() {
  const tilt = $('board-tilt');
  tilt.classList.remove('punch');
  void tilt.offsetWidth;
  tilt.classList.add('punch');
  animate(360, (p) => world.scale.set(1 - 0.035 * Math.sin(p * Math.PI)), ease.linear);
}

async function collectOrbs(orbs) {
  const badge = new Container();
  const plate = new Graphics().roundRect(-92, -44, 184, 88, 44).fill({ color: 0x1a0638, alpha: 0.94 }).stroke({ color: 0xffd25c, width: 3 });
  const label = text3D('×0', 54, 0xffe27a, 0xc2560a, 6);
  label.y = -4;
  badge.addChild(plate, label);
  badge.position.set(BW / 2, BH / 2);
  badge.scale.set(0);
  labelLayer.addChild(badge);
  await animate(380, (p) => badge.scale.set(ease.outBack(p) * Math.max(0.01, Math.cos((1 - p) * Math.PI * 0.5)), ease.outBack(p)), ease.linear);

  let total = 0;
  for (const cell of orbs) {
    const v = cell.view;
    if (!v) continue;
    v.busy = true;
    fxLayer.addChild(v);
    const x0 = v.x;
    const y0 = v.y;
    const cx = (x0 + badge.x) / 2 + rand(-120, 120);
    const cy = Math.min(y0, badge.y) - 170;
    sfx.orb();
    await animate(540, (p) => {
      const q = 1 - p;
      v.x = q * q * x0 + 2 * q * p * cx + p * p * badge.x;
      v.y = q * q * y0 + 2 * q * p * cy + p * p * badge.y;
      v.flip = p * Math.PI * 4;
      v.z = 120 * Math.sin(p * Math.PI) - 60 * p;
      if (Math.random() < 0.7) spawn(TEX.star, fxLayer, BW / 2, BH / 2, v.x, v.y - v.z * 0.5, { g: 0, vz: rand(-3, 3), size: rand(0.4, 0.8), life: 0.45, flip: 0 });
    }, ease.inOutCubic);
    total += cell.mult;
    cell.view = null;
    killView(v);
    label.setText(`×${total}`);
    burst3D(badge.x, badge.y, 0xffd25c, 0.6);
    shockwave(badge.x, badge.y + 30, 0xffd25c, fxLayer, 1.4);
    await animate(240, (p) => { badge.scale.set(1 + 0.3 * Math.sin(p * Math.PI)); badge.rotation = Math.sin(p * Math.PI * 2) * 0.06; }, ease.linear);
  }
  await wait(420);
  await animate(320, (p) => { badge.scale.set(1 + p * 0.6); badge.alpha = 1 - p; }, ease.inQuad);
  badge.destroy({ children: true });
  return total;
}

async function celebrateScatters(cells) {
  sfx.scatter();
  cells.forEach((cell) => shockwave(cell.view.x, cell.view.y + 40, SCATTER_COLOR, fxLayer, 1.3));
  await Promise.all(cells.map((cell, i) => {
    const v = cell.view;
    v.busy = true;
    symbolLayer.addChild(v);
    return animate(1400, (p) => {
      const pulse = Math.sin(p * Math.PI * 4) * 0.5 + 0.5;
      v.z = 30 + 40 * pulse;
      v.flip = p * Math.PI * 2;
      v.rot = Math.sin(p * Math.PI * 6) * 0.12;
      v.glowA = 0.6 + 0.4 * pulse;
      if (Math.random() < 0.25) spawn(TEX.star, fxLayer, BW / 2, BH / 2, v.x + rand(-40, 40), v.y + rand(-40, 40), { g: -0.05, vz: rand(-8, 0), size: rand(0.5, 1.1), flip: 0, life: 0.7 });
    }, ease.linear, i * 60);
  }));
  cells.forEach((cell) => { const v = cell.view; if (v) Object.assign(v, { busy: false, glowA: 0, z: 0, flip: 0, rot: 0 }); });
}

/* ---------- full-screen overlays ---------- */
function makeOverlay() {
  const o = new Container();
  o.sortableChildren = true;
  const dim = new Graphics().rect(-80, -80, LW + 160, LH + 160).fill({ color: 0x07021a, alpha: 0.8 });
  const r = new Graphics();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const b = a + Math.PI / 24;
    r.poly([0, 0, Math.cos(a) * 700, Math.sin(a) * 700, Math.cos(b) * 700, Math.sin(b) * 700]).fill({ color: 0xffd25c, alpha: 0.08 });
  }
  r.position.set(LW / 2, LH / 2);
  const g = new Sprite(TEX.glow);
  g.anchor.set(0.5);
  g.position.set(LW / 2, LH * 0.45);
  g.scale.set(4, 3);
  g.tint = 0xffb04a;
  g.alpha = 0.35;
  dim.zIndex = 0; r.zIndex = 1; g.zIndex = 2;
  o.addChild(dim, r, g);
  o.rays = r;
  o.alpha = 0;
  o.eventMode = 'static';
  o.cursor = 'pointer';
  uiLayer.addChild(o);
  return o;
}

/** Title swinging in like a sign rotating on its Y axis. */
function swingIn(node, duration = 700) {
  return animate(duration, (p) => {
    const k = ease.outBack(p);
    node.scale.set(Math.max(0.001, Math.cos((1 - p) * Math.PI * 1.5)) * k, k);
    node.rotation = (1 - p) * -0.5;
  }, ease.linear);
}

/** Ring of coins orbiting a point in 3D, z-sorted around the title. */
function coinOrbit(o, cx, cy, radius, count = 16) {
  const coins = Array.from({ length: count }, (_, i) => {
    const s = new Sprite(TEX.coin);
    s.anchor.set(0.5);
    s.offset = (i / count) * Math.PI * 2;
    o.addChild(s);
    return s;
  });
  return (t) => coins.forEach((s) => {
    const a = t * 1.4 + s.offset;
    const depth = Math.sin(a);
    s.x = cx + Math.cos(a) * radius;
    s.y = cy + depth * radius * 0.22 + Math.cos(a) * radius * 0.05;
    const k = 0.55 + 0.35 * (depth + 1) / 2;
    s.scale.set(k * Math.cos(t * 5 + s.offset), k);
    s.zIndex = depth > 0 ? 20 : 3;
    s.alpha = 0.6 + 0.4 * (depth + 1) / 2;
  });
}

async function showBigWin(amount, betValue) {
  const x = amount / betValue;
  if (x < 15) return;
  const tier = x >= 100 ? 'ЕПІЧНИЙ ВИГРАШ' : x >= 50 ? 'МЕГА ВИГРАШ' : 'ВЕЛИКИЙ ВИГРАШ';
  const color = x >= 100 ? 0xff8ac8 : x >= 50 ? 0x9fe8ff : 0xffe27a;
  const o = makeOverlay();
  const ctrl = { skip: false };
  o.on('pointerdown', () => { ctrl.skip = true; });
  const title = text3D(tier, 62, color, 0xa03a0a, 9);
  title.position.set(LW / 2, LH * 0.36);
  title.zIndex = 10;
  const value = text('0,00', 72, { fill: 0xffffff, stroke: 0x5a2600, strokeWidth: 10, shadow: 0xffb238, shadowBlur: 18, shadowDistance: 0, shadowAlpha: 1 });
  value.position.set(LW / 2, LH * 0.56);
  value.zIndex = 10;
  const hint = text('натисни, щоб продовжити', 16, { font: UI_FONT, weight: '600', fill: 0xd9c9f5, strokeWidth: 3 });
  hint.position.set(LW / 2, LH * 0.74);
  hint.alpha = 0;
  hint.zIndex = 10;
  o.addChild(title, value, hint);
  const orbit = coinOrbit(o, LW / 2, LH * 0.38, 300);
  title.scale.set(0);
  sfx.big();
  confetti(70);
  await animate(250, (p) => { o.alpha = p; }, ease.linear);
  shake(14);
  punch();
  let lastCoin = 0;
  await animate(2800, (p, now) => {
    orbit(now / 1000);
    if (p < 0.25) {
      const q = p / 0.25;
      title.scale.set(Math.max(0.001, Math.cos((1 - q) * Math.PI * 1.5)) * ease.outBack(q), ease.outBack(q));
    } else {
      title.scale.set(1 + Math.sin(p * 9) * 0.04, 1);
    }
    value.text = fmt(amount * p);
    value.scale.set(1 + 0.05 * Math.sin(p * 40));
    o.rays.rotation += 0.01;
    title.y = LH * 0.36 + Math.sin(p * 12) * 4;
    title.rotation = Math.sin(p * 7) * 0.025;
    if (now - lastCoin > 70) { coinShower(3); lastCoin = now; }
    if (Math.random() < 0.25) sfx.tick();
  }, ease.outCubic, 0, ctrl);
  value.text = fmt(amount);
  coinShower(30);
  confetti(40);
  shockwave(LW / 2, LH * 0.6, 0xffd25c, uiLayer, 3);
  hint.alpha = 1;
  ctrl.skip = false;
  await animate(1700, (p, now) => { orbit(now / 1000); o.rays.rotation += 0.01; }, ease.linear, 0, ctrl);
  await animate(320, (p, now) => { orbit(now / 1000); o.alpha = 1 - p; }, ease.linear);
  o.destroy({ children: true });
}

async function showBanner(lines, sub, color = 0x8ff5ff) {
  const o = makeOverlay();
  const ctrl = { skip: false };
  o.on('pointerdown', () => { ctrl.skip = true; });
  const title = text3D(lines[0], 60, color, 0x0b5a6e, 9);
  title.position.set(LW / 2, LH * 0.32);
  const big = text3D(lines[1], 108, 0xffe27a, 0xa03a0a, 12);
  big.position.set(LW / 2, LH * 0.53);
  const subtitle = text(sub, 18, { font: UI_FONT, weight: '700', fill: 0xe9dcff, strokeWidth: 4 });
  subtitle.position.set(LW / 2, LH * 0.73);
  subtitle.alpha = 0;
  [title, big, subtitle].forEach((n) => { n.zIndex = 10; });
  title.scale.set(0);
  big.scale.set(0);
  o.addChild(title, big, subtitle);
  const orbit = coinOrbit(o, LW / 2, LH * 0.53, 230, 12);
  sfx.scatter();
  await animate(250, (p, now) => { o.alpha = p; orbit(now / 1000); }, ease.linear);
  await swingIn(title, 600);
  coinShower(24);
  confetti(40);
  await swingIn(big, 650);
  shockwave(LW / 2, LH * 0.62, 0xffd25c, uiLayer, 2.6);
  subtitle.alpha = 1;
  await animate(2200, (p, now) => {
    orbit(now / 1000);
    o.rays.rotation -= 0.008;
    big.scale.set(1 + Math.sin(p * 18) * 0.04);
    big.rotation = Math.sin(p * 7) * 0.04;
  }, ease.linear, 0, ctrl);
  await animate(300, (p, now) => { orbit(now / 1000); o.alpha = 1 - p; }, ease.linear);
  o.destroy({ children: true });
}

/** Free-spin theme switch: the whole board flips around its Y axis. */
async function setTheme(free) {
  const tilt = $('board-tilt');
  tilt.classList.remove('flip');
  void tilt.offsetWidth;
  tilt.classList.add('flip');
  sfx.whoosh();
  await new Promise((r) => setTimeout(r, 480));
  skyLagoon.alpha = free ? 1 : 0;
  sunGlow.tint = free ? 0x2fd3c4 : 0xffb04a;
  document.body.classList.toggle('free-spins', free);
  await new Promise((r) => setTimeout(r, 540));
  tilt.classList.remove('flip');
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
  hideCascade();
  await clearBoard();
  grid = generateGrid(isFree, forceScatters);
  await dropNew();

  let roundWin = 0;
  let cascade = 0;
  for (;;) {
    const wins = evaluate(betValue);
    if (!wins.length) break;
    cascade++;
    roundWin += wins.reduce((a, w) => a + w.pay, 0);
    setWin(roundWin);
    showCascade(cascade > 1 ? `КАСКАД ×${cascade}  ·  ${fmt(roundWin)}` : `ВИГРАШ  ·  ${fmt(roundWin)}`);
    sfx.win(cascade);
    let i = 0;
    await Promise.all(wins.flatMap((w) => w.cells.map((cell) => highlight(cell, i++))));
    wins.forEach((w) => {
      const cx = w.cells.reduce((a, c) => a + c.view.x, 0) / w.cells.length;
      const cy = w.cells.reduce((a, c) => a + c.view.y, 0) / w.cells.length;
      floatText(`+${fmt(w.pay)}`, cx, cy, SYMBOLS[w.sym].color);
      say(`${SYMBOLS[w.sym].emoji} ${SYMBOLS[w.sym].name} × ${w.cells.length} = ${fmt(w.pay)}${cascade > 1 ? ` · каскад ${cascade}` : ''}`, true);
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
      showCascade(`${fmt(before)} × ${mult} = ${fmt(roundWin)}`);
      say(`Множник ×${mult}: ${fmt(before)} → ${fmt(roundWin)}`, true);
      shake(10);
      punch();
    }
  }

  const scatters = grid.flat().filter((c) => c.sym === SCATTER && c.view);
  let award = 0;
  if (!isFree && scatters.length >= 4) {
    roundWin += betValue * (scatters.length >= 6 ? 100 : scatters.length === 5 ? 5 : 3);
    setWin(roundWin);
    award = FREE_SPINS_AWARD;
    await celebrateScatters(scatters);
  } else if (isFree && scatters.length >= 3) {
    award = FREE_SPINS_RETRIGGER;
    await celebrateScatters(scatters);
  }
  return { win: roundWin, award };
}

async function runFreeSpins(count, betValue) {
  state.free = { left: count, total: 0 };
  updateFreeHud();
  await showBanner(['ФРІСПІНИ', `${count}`], 'Сфери-множники до ×100 активні');
  await setTheme(true);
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
      await showBanner(['ЩЕ', `+${r.award}`], 'Додаткові фріспіни', 0xffb2e0);
    }
    await wait(350);
  }
  const total = state.free.total;
  hideCascade();
  await showBanner(['ВСЬОГО ВИГРАНО', fmt(total)], `за бонусну гру · ×${(total / betValue).toFixed(1)} ставки`, 0xffe27a);
  $('fs-hud').hidden = true;
  state.free = null;
  await setTheme(false);
  setWin(total);
  say(`Фріспіни завершено · +${fmt(total)}`, true);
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
  say(options.buy ? 'Бонус куплено · чекаємо квітки…' : 'Удачі!');
  sfx.spin();
  punch();
  try {
    const r = await playRound(false, options.buy ? 4 + (Math.random() < 0.25 ? 1 : 0) : 0);
    state.balance += r.win;
    updateBalance();
    if (r.win) {
      await showBigWin(r.win, betValue);
      if (!r.award) say(`Виграш ${fmt(r.win)}`, true);
    } else if (!r.award) {
      say('Спробуй ще раз — фрукти вже дозрівають');
    }
    if (r.award) await runFreeSpins(r.award, betValue);
  } catch (err) {
    console.error(err);
  }
  state.busy = false;
  setControlsLocked(false);
  nextAttract = performance.now() + 2500;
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
  $('bet-down').disabled = state.busy || state.betIndex === 0;
  $('bet-up').disabled = state.busy || state.betIndex === BETS.length - 1;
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
  $('buy-button').disabled = locked;
  updateBalance();
}
function setAuto(on) {
  state.auto = on;
  $('auto-button').setAttribute('aria-pressed', String(on));
}
function setSound(on) {
  state.sound = on;
  $('sound-icon').setAttribute('href', on ? '#i-sound' : '#i-mute');
  $('sound-toggle').classList.toggle('on', on);
  $('sound-toggle').setAttribute('aria-label', on ? 'Вимкнути звук' : 'Увімкнути звук');
  if (on) {
    audioCtx ??= new AudioContext();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  }
}

function buildPaytable() {
  const rows = ['<span></span><span class="pt-head">8–9</span><span class="pt-head">10–11</span><span class="pt-head">12+</span>'];
  SYMBOLS.forEach((s) => {
    rows.push(`<span class="pt-sym"><span>${s.emoji}</span>${s.name}</span>${s.pays.map((p) => `<span class="pt-val">×${p}</span>`).join('')}`);
  });
  $('paytable').innerHTML = rows.join('');
  $('paymini').innerHTML = SYMBOLS.slice(0, 5)
    .map((s) => `<div class="pm-row"><span>${s.emoji}</span><span>${s.name}</span><b>×${s.pays[2]}</b></div>`)
    .join('');
}

function setupControls() {
  $('spin-button').addEventListener('click', () => spin());
  $('bet-down').addEventListener('click', () => { if (state.busy) return; state.betIndex = Math.max(0, state.betIndex - 1); updateBalance(); sfx.click(); });
  $('bet-up').addEventListener('click', () => { if (state.busy) return; state.betIndex = Math.min(BETS.length - 1, state.betIndex + 1); updateBalance(); sfx.click(); });
  $('turbo-button').addEventListener('click', () => {
    state.turbo = !state.turbo;
    $('turbo-button').setAttribute('aria-pressed', String(state.turbo));
    toast(state.turbo ? 'Турбо-режим увімкнено' : 'Турбо-режим вимкнено');
  });
  $('auto-button').addEventListener('click', () => {
    setAuto(!state.auto);
    if (state.auto && !state.busy) spin();
  });
  $('sound-toggle').addEventListener('click', () => { setSound(!state.sound); sfx.click(); });
  $('full-button').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => toast('Повноекранний режим недоступний'));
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
    const blocked = document.querySelector('.modal-backdrop.open') || !$('loader').classList.contains('done');
    if (e.code === 'Space' && !blocked && !e.target.closest?.('button')) { e.preventDefault(); spin(); }
  });

  // 3D tilt of the board + parallax of the PIXI depth layers, following the pointer
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tilt = $('board-tilt');
  if (!reduced) {
    window.addEventListener('pointermove', (e) => {
      const b = tilt.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, (e.clientX - (b.left + b.width / 2)) / b.width));
      const ny = Math.max(-1, Math.min(1, (e.clientY - (b.top + b.height / 2)) / b.height));
      tilt.style.setProperty('--ry', `${(nx * 6).toFixed(2)}deg`);
      tilt.style.setProperty('--rx', `${(-ny * 5).toFixed(2)}deg`);
      parallax.tx = nx;
      parallax.ty = ny;
    });
    document.addEventListener('pointerleave', () => {
      tilt.style.setProperty('--ry', '0deg');
      tilt.style.setProperty('--rx', '0deg');
      parallax.tx = 0;
      parallax.ty = 0;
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
  whoosh: () => tone(120, 0.6, 'sawtooth', 0.025, 0, 900),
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
    const first = tw.t < 0 && tw.t + dms >= 0;
    tw.t += dms;
    if (tw.t < 0) continue;
    let p = tw.ctrl?.skip ? 1 : Math.min(1, tw.t / tw.d);
    try {
      tw.update(tw.easing(p), now, first || !tw.started);
    } catch (err) {
      console.error(err);
      p = 1;
    }
    tw.started = true;
    if (p >= 1) { tweens.delete(tw); tw.resolve(); }
  }

  // camera parallax
  parallax.x += (parallax.tx - parallax.x) * 0.06;
  parallax.y += (parallax.ty - parallax.y) * 0.06;
  farLayer.position.set(-parallax.x * 8, -parallax.y * 6);
  midLayer.position.set(-parallax.x * 16, -parallax.y * 12);
  nearLayer.position.set(-parallax.x * 34, -parallax.y * 24);
  rays.rotation += 0.0012 * dt * (state.free ? 3 : 1);
  sunGlow.alpha = 0.5 + Math.sin(t * 0.8) * 0.06;

  const fast = state.busy ? 2 : 1;
  for (const f of floaters) {
    f.y -= f.vy * dt * fast;
    if (f.y < -90) resetFloater(f, false);
    f.s.x = f.x + Math.sin(t * 0.5 + f.phase) * 20 * f.depth;
    f.s.y = f.y;
    const base = f.depth >= 1 ? 1.1 : f.depth * 0.9;
    f.s.scale.set(base * Math.cos(t * f.spin + f.phase), base);
    f.s.rotation = Math.sin(t * 0.6 + f.phase) * 0.4;
    f.s.alpha = f.depth >= 1 ? 0.55 : 0.25 + f.depth * 0.6;
  }
  for (const m of motes) {
    m.y -= 0.25 * m.z * dt;
    if (m.y < -10) { m.y = LH + 10; m.x = rand(0, LW); }
    m.s.position.set(m.x + Math.sin(t + m.phase) * 6, m.y);
    m.s.scale.set(0.15 + m.z * 0.2);
    m.s.alpha = (0.3 + 0.5 * Math.abs(Math.sin(t * 1.5 + m.phase))) * m.z;
  }

  for (const v of views) renderView(v, t);
  if (!state.busy && $('loader').classList.contains('done') && now > nextAttract) {
    attract();
    nextAttract = now + rand(1600, 3200);
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dms / 1000;
    if (p.life <= 0) { p.s.destroy(); particles.splice(i, 1); continue; }
    p.vx *= p.drag; p.vy *= p.drag; p.vz *= p.drag;
    p.vy += p.g * dt;
    p.x += (p.vx + (p.sway ? Math.sin(t * 3 + p.flipA) * p.sway : 0)) * dt;
    p.y += p.vy * dt;
    p.z = Math.max(-FOCAL * 0.75, p.z + p.vz * dt);
    p.flipA += p.flip * dt;
    p.tiltA += p.tilt * dt;
    const persp = FOCAL / (FOCAL + p.z);
    p.s.x = p.vpx + (p.x - p.vpx) * persp;
    p.s.y = p.vpy + (p.y - p.vpy) * persp;
    p.s.scale.set(p.size * persp * (p.flip ? Math.cos(p.flipA) : 1), p.size * persp * (p.tilt ? Math.cos(p.tiltA) : 1));
    p.s.rotation += p.spin * dt;
    p.s.alpha = Math.min(1, (p.life / p.max) * 2);
  }

  if (shakeAmount > 0.1) {
    world.position.set(LW / 2 + rand(-1, 1) * shakeAmount, LH / 2 + rand(-1, 1) * shakeAmount);
    shakeAmount *= 0.88;
  } else {
    world.position.set(LW / 2, LH / 2);
  }
}

/* ================================================================
   START
   ================================================================ */
function progress(pct, status) {
  $('loader-fill').style.width = `${pct}%`;
  if (status) $('loader-status').textContent = status;
}

async function start() {
  progress(8, 'Ініціалізація графіки…');
  await app.init({ backgroundAlpha: 0, antialias: true, autoDensity: true, resolution: Math.min(window.devicePixelRatio || 1, 2), preference: 'webgl' });
  $('game-canvas').appendChild(app.canvas);
  progress(30, 'Завантаження шрифтів…');
  try {
    await Promise.race([
      Promise.all([document.fonts.load('400 40px "Lilita One"'), document.fonts.load('800 20px Outfit')]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch { /* fonts are optional */ }
  progress(55, 'Готуємо фрукти…');
  await nextFrame();
  buildTextures();
  progress(80, 'Будуємо сцену…');
  await nextFrame();
  buildScene();
  resize();
  new ResizeObserver(resize).observe($('canvas-wrap'));
  app.ticker.add(tick);
  buildPaytable();
  setupControls();
  updateBalance();
  progress(100, 'Готово');
  await new Promise((r) => setTimeout(r, 250));
  $('loader-actions').hidden = false;

  let begun = false;
  const begin = async (withSound) => {
    if (begun) return;
    begun = true;
    setSound(withSound);
    $('loader').classList.add('done');
    grid = generateGrid(false);
    forEachCell((cell, c, r) => { if (cell.sym === SCATTER && c % 2) grid[c][r] = { sym: 0, mult: 0, view: null }; });
    state.busy = true;
    setControlsLocked(true);
    await wait(350);
    await dropNew();
    state.busy = false;
    setControlsLocked(false);
    nextAttract = performance.now() + 1500;
  };
  $('play-sound').addEventListener('click', () => begin(true), { once: true });
  $('play-mute').addEventListener('click', () => begin(false), { once: true });
}

start().catch((error) => {
  console.error('Не вдалося запустити PIXI:', error);
  progress(100, 'Не вдалося завантажити гру. Онови сторінку.');
});
