// Pressure: five rooms, one drop of blood. The rooms and every rule are in game/; this file reads keys and paints.
import { Ink, grey, red } from "./ink.js";
import { Painter } from "./road.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const touch = matchMedia("(pointer: coarse)").matches;

async function openGame() {
  const raw = Uint8Array.from(atob($("game-wasm").textContent.trim()), (c) => c.charCodeAt(0));
  const bytes = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const e = (await WebAssembly.instantiate(bytes, {})).instance.exports;
  e.__wasm_call_ctors?.();
  const g = e.game_new(), ROOM = 1 << 13, out = e.blood_alloc(ROOM * 4, 16) >>> 0;
  /** A copy of what `game_read` writes; `size` floats for each thing it counts. */
  const read = (what, size) => { const n = e.game_read(g, what, out, ROOM) >>> 0; return new Float32Array(e.memory.buffer, out, n * size).slice(); };
  return {
    enter: (room) => e.game_enter(g, room),
    step: (keys) => e.game_step(g, keys),
    back: (steps) => e.game_back(g, steps) >>> 0,
    poses: () => read(0, 4), state: () => read(1, 1), ropes: () => read(2, 1), blows: () => read(3, 1), walls: () => read(4, 1), shapes: () => read(5, 1),
  };
}

const LEFT = 1, RIGHT = 2, JUMP = 4, DOWN = 8, STEP = 1 / 60;
const CRATE = 1, LEDGE = 2, HERO = 3, PLATE = 4, GATE = 5, LIFT = 6, HEART = 7, LINK = 8, BALL = 9, CUP = 10;
const keysHelp = touch ? "" : " arrows walk, up jumps.";
const ROOMS = [
  { tab: "weight", say: "the plate asks for 29. you weigh 22." + keysHelp, ask: "something else here is heavier." },
  { tab: "boards", say: "boards let you through from below. " + (touch ? "down" : "the down arrow") + " drops you through.", ask: "the crate is at the top." },
  { tab: "lift", say: "the plate is upstairs and the crate is not. the lift waits for you.", ask: "bring company." },
  { tab: "bucket", say: "the first plate opens the hopper. the second opens the gate and asks for 62.", ask: "mind where the balls land." },
  { tab: "chain", say: "eight crates in the way, and a rope that the plate lets go of.", ask: "do not stand there for long." },
];

/** Paints a room with the road's brushes. */
class RoomPainter extends Painter {
  constructor(ink) { super(ink, { bodies: [], ground: [] }, -1, []); this.at = { x: 12, y: 0 }; this.face = 1; }
  enter(walls, shapes) {
    this.walls = walls; this.parts = []; this.sparks = [];
    for (let i = 0; i < shapes.length;) {
      const [body, look, r, n] = shapes.subarray(i, i + 4);
      this.parts.push({ body, look, r, pts: Array.from(shapes.subarray(i + 4, i + 4 + n * 2)) });
      i += 4 + n * 2;
    }
    this.hero = this.parts.find((p) => p.look === HERO).body;
    this.goal = this.parts.find((p) => p.look === HEART).body;
  }
  scale() { return this.ink.h / 13.4; }
  sy(y) { return this.ink.h - (y + 0.5) * this.scale(); }
  /** Keeps the hero in the picture when the room is wider than it. */
  follow(x, dt) {
    const half = this.width() / 2, to = half >= 12 ? 12 : Math.max(half, Math.min(24 - half, x));
    this.at.x += (to - this.at.x) * (1 - Math.exp(-dt * 7));
  }

  room(poses, state, ropes, dt, now) {
    const { ink } = this, g = ink.g, S = this.scale();
    ink.clear();
    this.rock(g, S);
    const down = state[1];
    let plate = 0;
    g.strokeStyle = "#f00"; g.lineWidth = 1.4;
    for (let k = 0; k < ropes.length; k += 4) { g.beginPath(); g.moveTo(this.sx(ropes[k]), this.sy(ropes[k + 1])); g.lineTo(this.sx(ropes[k + 2]), this.sy(ropes[k + 3])); g.stroke(); }
    for (const p of this.parts) {
      const [x, y, c, s] = poses.subarray(p.body * 4, p.body * 4 + 4);
      if (p.look === HERO || p.look === HEART) continue;
      if (p.look === BALL) this.ball(g, x, y, p.r, c, s, S, grey, 1, false);
      else if (p.look === LINK) this.rod(g, x, y, c, s, { ax: p.pts[0], ay: p.pts[1], bx: p.pts[2], by: p.pts[3], r: p.r }, S, grey, 1);
      else {
        const pressed = p.look === PLATE && (down >> plate++) & 1;
        this.poly(g, x, y, c, s, p.pts, S, p.look === PLATE ? (pressed ? red : grey) : grey, p.look === LEDGE ? 0.8 : p.look === GATE ? 0.6 : 1, 0);
        if (p.look === CRATE) this.brace(g, x, y, c, s, p.pts, S);
        if (p.look === GATE) this.bars(g, x, y, c, s, p.pts, S);
      }
    }
    const [hx, hy] = poses.subarray(this.goal * 4);
    this.heart(g, hx, hy, S, now);
    this.drop(g, poses, S, dt);
    this.fly(g, dt, S);
    ink.print(Math.round(this.at.x * S) & 3);
  }

  rock(g, S) {
    const { w, h } = this.ink, p = this.walls;
    const round = () => { for (let k = 0; k < p.length; k += 2) g[k ? "lineTo" : "moveTo"](this.sx(p[k]), this.sy(p[k + 1])); g.closePath(); };
    g.save();
    g.beginPath(); g.rect(-9, -9, w + 18, h + 18); round(); g.clip("evenodd");
    g.lineJoin = "round";
    // The rock is lit by the room and goes dark away from it.
    for (const [wide, tone] of [[7, 0.04], [3, 0.1], [1.1, 0.16]]) { g.beginPath(); round(); g.strokeStyle = grey(tone); g.lineWidth = wide * 2 * S; g.stroke(); }
    g.restore();
    g.beginPath(); round(); g.strokeStyle = "#fff"; g.lineWidth = 1.6; g.stroke();
  }

  brace(g, x, y, c, s, pts, S) {
    const at = (k) => [this.sx(x + (pts[k] * c - pts[k + 1] * s) * 0.72), this.sy(y + (pts[k] * s + pts[k + 1] * c) * 0.72)];
    g.strokeStyle = "#000"; g.lineWidth = 1.2; g.beginPath();
    g.moveTo(...at(0)); g.lineTo(...at(4)); g.moveTo(...at(2)); g.lineTo(...at(6)); g.stroke();
  }

  bars(g, x, y, c, s, pts, S) {
    let w = 0, h = 0;
    for (let k = 0; k < pts.length; k += 2) { w = Math.max(w, Math.abs(pts[k])); h = Math.max(h, Math.abs(pts[k + 1])); }
    const n = Math.round(Math.max(w, h) * 2.5);
    g.strokeStyle = "#000"; g.lineWidth = 1.4; g.beginPath();
    for (let k = -n + 1; k < n; k += 2) {
      if (h > w) { g.moveTo(this.sx(x - w), this.sy(y + (k / n) * h - 0.12)); g.lineTo(this.sx(x + w), this.sy(y + (k / n) * h + 0.12)); }
      else { g.moveTo(this.sx(x + (k / n) * w - 0.1), this.sy(y - h)); g.lineTo(this.sx(x + (k / n) * w + 0.1), this.sy(y + h)); }
    }
    g.stroke();
  }

  heart(g, x, y, S, now) {
    const beat = 1 + 0.1 * Math.max(0, Math.sin(now * 5.2)) ** 6 + 0.06 * Math.max(0, Math.sin(now * 5.2 - 0.9)) ** 6;
    const r = 0.55 * S * beat, px = this.sx(x), py = this.sy(y + 0.05 * Math.sin(now * 1.7));
    const glow = g.createRadialGradient(px, py, 0, px, py, r * 3);
    glow.addColorStop(0, red(0.4)); glow.addColorStop(1, red(0));
    g.globalCompositeOperation = "lighten";
    g.fillStyle = glow; g.beginPath(); g.arc(px, py, r * 3, 0, 7); g.fill();
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#f00"; g.beginPath(); g.moveTo(px, py + r);
    g.bezierCurveTo(px - r * 1.9, py - r * 0.2, px - r * 0.9, py - r * 1.4, px, py - r * 0.45);
    g.bezierCurveTo(px + r * 0.9, py - r * 1.4, px + r * 1.9, py - r * 0.2, px, py + r); g.fill();
    g.fillStyle = "#fff"; g.fillRect(px - r * 0.55, py - r * 0.55, Math.max(1, r * 0.2), Math.max(1, r * 0.2));
  }

  /** The hero: a drop whose tip lags behind and whose foot spreads when it lands. */
  drop(g, poses, S, dt) {
    const x = poses[this.hero * 4], y = poses[this.hero * 4 + 1], was = this.was ?? [x, y];
    if (dt > 0) {
      const vx = Math.max(-9, Math.min(9, (x - was[0]) / dt)), vy = Math.max(-14, Math.min(14, (y - was[1]) / dt)), k = 1 - Math.exp(-dt * 14);
      this.lean = (this.lean ?? 0) + (vx - (this.lean ?? 0)) * k;
      this.tall = (this.tall ?? 0) + (vy - (this.tall ?? 0)) * k;
      if (Math.abs(vx) > 0.8) this.face = Math.sign(vx);
      this.was = [x, y];
    }
    const lean = this.lean ?? 0, tall = this.tall ?? 0, long = 1 + Math.min(0.22, Math.abs(tall) * 0.018), r = (0.33 * S) / Math.sqrt(long);
    const px = this.sx(x), py = this.sy(y - 0.45) - r, tx = px - lean * 0.035 * S, ty = py - r * 2 * long;
    const f = g.createRadialGradient(px - r * 0.4, py - r * 0.4, 1, px, py, r * 1.7);
    f.addColorStop(0, "#f00"); f.addColorStop(1, red(0.62));
    g.beginPath(); g.moveTo(tx, ty);
    g.quadraticCurveTo(px + r * 0.5, py - r * 1.1, px + r * 0.94, py - r * 0.3);
    g.arc(px, py, r, -0.3, Math.PI + 0.3);
    g.quadraticCurveTo(px - r * 0.5, py - r * 1.1, tx, ty); g.closePath();
    g.strokeStyle = "#000"; g.lineWidth = 2.5; g.stroke(); g.fillStyle = f; g.fill();
    const e = Math.max(1, r * 0.2);
    g.fillStyle = "#fff";
    for (const side of [-0.32, 0.32]) g.fillRect(px + (this.face * 0.28 + side) * r - e / 2, py - r * 0.35, e, e * 1.9);
  }
}

// ---- Playing ---------------------------------------------------------------------------------------------------

const game = await openGame();
const stage = $("stage"), ink = new Ink($("ink"), devicePixelRatio >= 2 ? 1.5 : 2), painter = new RoomPainter(ink);
const held = new Map();              // what holds a key down, and which key
let room = 0, clock = 0, last = 0, back = false, steps = 0, undone = 0, shown = null, state = [0, 0], over = 0, gauges = [];
let solved = new Set();
try { solved = new Set(JSON.parse(localStorage.getItem("pressure") ?? "[]")); } catch { /* a page without storage forgets */ }

function enter(k) {
  room = k;
  game.enter(k);
  painter.enter(game.walls(), game.shapes());
  painter.was = undefined;
  shown = null; steps = undone = over = clock = 0; back = false;
  state = game.state();
  painter.at.x = Math.max(painter.width() / 2 || 12, 0);
  gauges = [];
  for (let i = 2; i < state.length; i += 4) gauges.push(el("span"));
  $("gauges").replaceChildren(...gauges);
  $("done").hidden = true;
  $("prompt").replaceChildren(ROOMS[k].say + " ", el("span", "do", ROOMS[k].ask));
  say("", touch ? "stuck? hold the red words to undo as much as you like." : "stuck? hold Z to undo as much as you like. R starts the room over.");
  tabs();
}

function tabs() {
  $("rooms").replaceChildren(...ROOMS.map((r, i) => {
    const b = el("button", solved.has(i) ? "solved" : "", `${i + 1} ${r.tab}`);
    b.setAttribute("role", "tab"); b.setAttribute("aria-selected", i === room);
    b.onclick = (e) => { enter(i); if (e.detail) document.activeElement.blur(); };
    return b;
  }));
}
function say(stamp, text) { $("verdict").replaceChildren(...(stamp ? [el("b", "stamp", stamp), " "] : []), text); }
const seconds = (n) => (n / 60).toFixed(1) + " s";

function won() {
  over = performance.now();
  solved.add(room);
  try { localStorage.setItem("pressure", JSON.stringify([...solved])); } catch { /* as above */ }
  tabs();
  $("done").hidden = false;
  $("next").textContent = room + 1 < ROOMS.length ? "next room" : solved.size === ROOMS.length ? "all five. from the top" : "first room";
  say("", `${ROOMS[room].tab} took ${seconds(steps)}` + (undone ? `, and ${seconds(undone)} that never happened.` : "."));
}
function next() { enter((room + 1) % ROOMS.length); }

function step() {
  if (back) {
    const now = game.back(2);
    undone += steps - now;
    if (now < steps && !$("done").hidden) $("done").hidden = true;
    steps = now;
    over = 0;
  } else {
    let keys = 0;
    for (const k of held.values()) keys |= k;
    game.step(over ? 0 : keys);
    if (!over) steps++;
    const hits = game.blows();
    for (let k = 0; k < hits.length; k += 3) if (hits[k + 2] > 3) painter.spark(hits[k], hits[k + 1], hits[k + 2]);
  }
  state = game.state();
  if (state[0] && !over && !back) won();
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (ink.fit()) shown = null;
  let went = 0;
  for (clock += dt; clock >= STEP; clock -= STEP) { step(); went += STEP; }
  const poses = went || !shown ? (shown = game.poses()) : shown;
  painter.follow(poses[painter.hero * 4], dt);
  painter.room(poses, state, game.ropes(), went, now / 1000);
  const S = painter.scale() * ink.dot;
  gauges.forEach((node, k) => {
    const [x, , load, need] = state.slice(2 + k * 4), full = (state[1] >> k) & 1;
    node.textContent = `${Math.max(0, Math.round(load))} of ${need}`;
    node.className = full ? "full" : "";
    node.style.transform = `translate(${Math.round(painter.sx(x) * ink.dot)}px,${Math.round(painter.sy(state[3 + k * 4]) * ink.dot + S * 0.55)}px) translateX(-50%)`;
  });
}

const KEYS = { ArrowLeft: LEFT, KeyA: LEFT, ArrowRight: RIGHT, KeyD: RIGHT, ArrowUp: JUMP, KeyW: JUMP, Space: JUMP, ArrowDown: DOWN, KeyS: DOWN };
let seen = true;
new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(stage);
addEventListener("keydown", (e) => {
  if (!seen || e.metaKey || e.ctrlKey || e.altKey) return;
  const pressing = e.target.tagName === "BUTTON" || e.target.tagName === "A";
  if (e.code === "KeyZ") back = true;
  else if (e.code === "KeyR" && !e.repeat) enter(room);
  else if (e.code === "Enter" && !pressing && over) next();
  else if (KEYS[e.code] && !(pressing && e.code === "Space")) {
    e.preventDefault();
    if (e.repeat) return;
    if (over && KEYS[e.code] === JUMP && performance.now() - over > 500) return next();
    held.set(e.code, KEYS[e.code]);
  }
});
addEventListener("keyup", (e) => { held.delete(e.code); if (e.code === "KeyZ") back = false; });
addEventListener("blur", () => { held.clear(); back = false; });
for (const b of $("pads").children) {
  b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); held.set(b, Number(b.dataset.key)); b.classList.add("on"); };
  b.onpointerup = b.onpointercancel = () => { held.delete(b); b.classList.remove("on"); };
}
$("back").onpointerdown = (e) => { $("back").setPointerCapture(e.pointerId); back = true; };
$("back").onpointerup = $("back").onpointercancel = () => { back = false; };
$("back").onkeydown = (e) => { if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); back = true; } };
$("back").onkeyup = () => { back = false; };
$("back").oncontextmenu = (e) => e.preventDefault();
$("again").onclick = (e) => { enter(room); if (e.detail) e.target.blur(); };
$("next").onclick = next;

ink.fit();
enter([0, 1, 2, 3, 4].find((k) => !solved.has(k)) ?? 0);
requestAnimationFrame((t) => { last = t; frame(t); });
