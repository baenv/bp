// The page: a road to drive on, time that runs backwards, and a race against Rapier.
import { openBP, openRapier, TRIALS } from "./engines.js";
import { Ink, printedRed } from "./ink.js";
import { Painter, readScript } from "./road.js";
import { BUILDS, LOSSES, SCENES } from "./numbers.js";
import * as blood from "./blood.js";
import { bits, heats } from "./acts.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const unpack = async (id) => {
  const raw = Uint8Array.from(atob($(id).textContent.trim()), (c) => c.charCodeAt(0));
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
};
const num = (x, digits = 0) => x.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const hex = (n) => n.toString(16).padStart(16, "0");

const bp = await openBP(await unpack("bp-wasm"));

// ---- The road ------------------------------------------------------------------------------------------------

const CAR = 1, WHEELS = [2, 3], STEP = 1 / 60, KEPT = 1200;
/** Where to look, how high the label hangs, and what to do there. */
const PLACES = [
  { tab: "follow the car", say: "the car drives itself.", ask: (matchMedia("(pointer: coarse)").matches ? "hold drive to take the wheel." : "hold the left or right arrow to drive.") + " drag anything. press an empty spot to drop a weight." },
  { tab: "rope bridge", at: 58, high: 2.6, label: ["rope bridge", "24 planks"], say: "24 planks held by pins.", ask: "drop a weight on it." },
  { tab: "crate wall", at: 85.4, high: 7.6, label: ["wall", "28 crates"], say: "light crates, stacked.", ask: "pull one out at the bottom." },
  { tab: "dolls", at: 143, high: 11.4, label: ["dolls", "10 of them"], say: "11 parts each, with joints that bend only so far.", ask: "grab an arm and throw." },
  { tab: "wrecking ball", at: 159.7, high: 9.2, label: ["wrecking ball", "9 links"], say: "it hangs from 9 links.", ask: "pull it left and let go." },
  { tab: "tower", at: 168, look: 173, high: 15, label: ["tower", "14 high"], say: "one crate wide, beside a pyramid of 45.", ask: "nudge its foot." },
  { tab: "ball pit", at: 202, high: 7, label: ["ball pit", "170 pieces"], say: "170 balls and polygons.", ask: "drop a few weights in." },
];

const stage = $("stage"), ink = new Ink($("ink"), devicePixelRatio >= 2 ? 1.5 : 2);
const painter = new Painter(ink, readScript(bp.road()), CAR, WHEELS);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
let place = 0, auto = !calm, slow = false, rate = 1, seen = true, racing = false, clock = 0, last = 0, ended = 0;
let film = [], first = 0, shown = null;      // poses of the last twenty seconds, and the one being looked at
let pointer = null, drop = null, cost = 0, held = -1;
const keys = new Set();

function restart() {
  bp.start();
  film = [bp.poses().slice()]; first = 0; shown = null; ended = 0;
  painter.at = { x: 6, y: 3 };
}

function step() {
  const drive = auto ? (film.at(-1)[5] < 230 ? 1 : 0) : (keys.has("go") ? 1 : 0) - (keys.has("back") ? 1 : 0);
  let x = 0, y = 0;
  if (drop) [x, y] = drop;
  else if (pointer) {
    // The first step takes hold where the finger came down, however fast it has moved on since.
    [x, y] = pointer.fresh ? painter.world(pointer.x0, pointer.y0) : painter.world(pointer.px, pointer.py);
    pointer.fresh = false;
  }
  const from = performance.now();
  bp.step(drive, pointer && !drop, drop, x, y);
  cost += (performance.now() - from - cost) * 0.04;
  drop = null;
  film.push(bp.poses().slice());
  if (film.length > KEPT + 1) { film.shift(); first++; }
  const hits = bp.blows();
  for (let k = 0; k < hits.length; k += 3) if (hits[k + 2] > 3.5) painter.spark(hits[k], hits[k + 1], hits[k + 2]);
  const hand = bp.hand();
  if (hand && pointer) { pointer.caught = true; if (held < 0) held = nearest(hand[2], hand[3]); }
  if (!hand) held = -1;
  if (auto && film.at(-1)[5] > 229 && ++ended > 240) restart();
}

/** The body whose middle is closest to a point, to paint what is held in red. */
function nearest(x, y) {
  const p = film.at(-1);
  let best = 3, found = -1;
  for (let b = 1; b * 5 < p.length; b++) { const d = Math.hypot(p[b * 5] - x, p[b * 5 + 1] - y); if (d < best) { best = d; found = b; } }
  return found;
}

function look(poses, dt) {
  const [x, y] = [poses[CAR * 5], poses[CAR * 5 + 1]];
  const old = film[Math.max(0, film.length - 12)], ahead = Math.max(-1, Math.min(1, (x - old[CAR * 5]) / 2));
  const wide = painter.width();
  const to = place ? { x: PLACES[place].look ?? PLACES[place].at, y: PLACES[place].at === 58 ? -1.6 : 0 }
    : { x: x + ahead * wide * 0.16, y: Math.max(-1.6, Math.min(3, y - 1.5)) * 0.8 };
  const k = 1 - Math.exp(-dt * (Math.abs(to.x - painter.at.x) > wide ? 9 : 4.5));
  painter.at.x += (to.x - painter.at.x) * k;
  painter.at.y += (to.y - painter.at.y) * k;
}

const mixed = new Float32Array(1 << 14);
/** Poses a share of the way from one step to the next, so that slow motion is smooth. */
function between(a, b, share) {
  for (let k = 0; k < b.length; k++) mixed[k] = k < a.length ? a[k] + (b[k] - a[k]) * share : b[k];
  for (let k = 4; k < b.length; k += 5) mixed[k] = b[k];
  return mixed.subarray(0, b.length);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!seen || racing) return;
  ink.fit();
  rate += ((slow ? 0.2 : 1) - rate) * 0.15;
  let poses, before = null, hand = null;
  if (shown === null) {
    for (clock += dt * rate; clock >= STEP; clock -= STEP) step();
    const n = film.length;
    before = film[Math.max(0, n - 2)];
    poses = between(before, film[n - 1], clock / STEP);
    hand = bp.hand();
  } else {
    poses = film[shown];
    before = film[Math.max(0, shown - 1)];
  }
  look(poses, dt);
  painter.paint(poses, before, hand, held, shown === null ? dt * rate : 0);
  tell(poses);
}

let told = 0;
function tell(poses) {
  const S = painter.scale() * ink.dot;
  for (const p of PLACES) if (p.node) {
    const x = painter.sx(p.at) * ink.dot, y = Math.max(4, painter.sy(p.high) * ink.dot - 50);
    p.node.hidden = Math.abs(p.at - painter.at.x) * S > stage.clientWidth * 0.62;
    if (!p.node.hidden) p.node.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translateX(-50%)`;
  }
  if (performance.now() - told < 250) return;
  told = performance.now();
  if (shown === null) { $("time").max = Math.max(1, film.length - 1); $("time").value = $("time").max; }
  const ago = (film.length - 1) / 60;
  $("ago").textContent = ago < 1 ? "just started" : `${num(ago)} s ago`;
  let awake = 0;
  for (let k = 9; k < poses.length; k += 5) awake += poses[k] < 0.5;
  $("stats").textContent = `${num(poses.length / 5 - 1)} bodies, ${num(awake)} moving, ${num(cost, 2)} ms a step`;
}

function goTo(k) {
  place = k;
  [...$("places").children].forEach((b, i) => b.setAttribute("aria-selected", i === k));
  const p = PLACES[k];
  $("prompt").replaceChildren((k || auto ? p.say : "you have the wheel.") + " ", el("span", "do", p.ask));
}
function takeOver() { if (auto) { auto = false; if (!place) goTo(0); } }
function say(stamp, text) { $("verdict").replaceChildren(...(stamp ? [el("b", "stamp", stamp), " "] : []), text); }

PLACES.forEach((p, k) => {
  const b = el("button", "", p.tab);
  b.setAttribute("role", "tab");
  b.onclick = () => goTo(k);
  $("places").append(b);
  if (p.label) { p.node = el("span"); p.node.append(p.label[0] + ": ", el("i", "", p.label[1])); $("labels").append(p.node); }
});

const KEY = { ArrowRight: "go", KeyD: "go", ArrowLeft: "back", KeyA: "back" };
addEventListener("keydown", (e) => {
  if (!KEY[e.code] || e.target === $("time") || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault(); takeOver(); keys.add(KEY[e.code]); if (place) goTo(0);
});
addEventListener("keyup", (e) => keys.delete(KEY[e.code]));
addEventListener("blur", () => keys.clear());
for (const [id, way] of [["gas", "go"], ["rev", "back"]]) {
  const b = $(id);
  b.onpointerdown = (e) => { e.stopPropagation(); b.setPointerCapture(e.pointerId); takeOver(); keys.add(way); if (place) goTo(0); };
  b.onpointerup = b.onpointercancel = () => keys.delete(way);
}

const spot = (e) => { const r = $("ink").getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
stage.onpointerdown = (e) => {
  if (shown !== null || e.button) return;
  const [px, py] = spot(e);
  stage.setPointerCapture(e.pointerId);
  pointer = { px, py, id: e.pointerId, x0: px, y0: py, fresh: true, caught: false };
  stage.classList.add("holding");
};
stage.onpointermove = (e) => { if (pointer && pointer.id === e.pointerId) [pointer.px, pointer.py] = spot(e); };
stage.onpointerup = stage.onpointercancel = (e) => {
  if (!pointer || pointer.id !== e.pointerId) return;
  // Nothing was under the finger and it did not wander: let a weight fall there.
  if (e.type === "pointerup" && !pointer.caught && Math.hypot(pointer.px - pointer.x0, pointer.py - pointer.y0) < 8) drop = painter.world(pointer.px, pointer.py);
  pointer = null;
  stage.classList.remove("holding");
};

const time = $("time");
time.oninput = () => {
  shown = Number(time.value);
  say("", `looking at ${num((film.length - 1 - shown) / 60, 1)} s ago. let go to play on from there.`);
};
time.onchange = () => {
  if (shown === null) return;
  const want = first + shown, got = bp.back(want);
  film.length = got - first + 1;
  const gone = Number(time.max) - shown;
  shown = null; clock = 0; ended = 0;
  if (gone > 0) say("went back", `the last ${num(gone / 60, 1)} s never happened.`);
};
$("prove").onclick = () => {
  const n = bp.now() - bp.oldest(), same = bp.prove();
  say(same ? "every bit equal" : "different",
    same ? `replayed the last ${num(n)} steps on a copy with the same input: all ${num(film.at(-1).length / 5 - 1)} bodies ended where they are. checksum ${hex(bp.checksum())}.`
      : `replaying ${num(n)} steps ended elsewhere. that is a bug in BP.`);
};
$("slow").onclick = () => { slow = !slow; $("slow").setAttribute("aria-pressed", slow); };
$("again").onclick = () => { restart(); goTo(0); say("", "the road is as new."); };

new IntersectionObserver(([e]) => (seen = e.isIntersecting)).observe(stage);

// ---- The race ------------------------------------------------------------------------------------------------

document.documentElement.style.setProperty("--print", `url(${printedRed()}) repeat 0 0/320px 16px`);
let kind = 0, heat = 3;
/** The heats go through the scenes by themselves until one is chosen. */
const run = heats(blood, () => { if (!chosen) heat = (heat + 1) % SCENES.length; chosen = false; line(); });
let chosen = false;
SCENES.forEach((s, i) => { const b = el("button", "", s.name); b.type = "button"; b.onclick = () => { heat = i; chosen = true; line(); }; $("heats").append(b); });
/** Puts the chosen scene on the line. */
function line() {
  const now = (mine.times ? [mine, ...BUILDS] : BUILDS)[kind];
  if (!now.size && !now.times[SCENES[heat].key]) heat = 0;
  $("heats").hidden = !!now.size;
  [...$("heats").children].forEach((b, i) => { b.setAttribute("aria-pressed", i === heat); b.disabled = !now.size && !now.times[SCENES[i].key]; });
  if (now.size) run(now.size[0].pair, "KB"); else run(now.times[SCENES[heat].key]);
}
const mine = { tab: "this machine", times: null };
const times = (a, b) => (Math.abs(a - b) < 0.05 * Math.max(a, b) ? ["level", "them"] : a <= b ? [`${num(b / a, 2)}× faster`, "win"] : [`${num(a / b, 2)}× slower`, "loss"]);

function bars() {
  const kinds = mine.times ? [mine, ...BUILDS] : BUILDS, now = kinds[kind];
  $("kinds").replaceChildren(...kinds.map((k, i) => {
    const b = el("button", "", k.tab);
    b.setAttribute("role", "tab"); b.setAttribute("aria-selected", i === kind);
    b.onclick = () => { kind = i; bars(); };
    return b;
  }));
  const cap = el("div", "row cap"), bar = el("span", "capbar");
  bar.append(el("span", "win", "BP"), el("span", "", "Rapier (100%)"));
  cap.append(el("span", "", now.size ? "wasm module" : "scene"), bar, el("span"), el("span", "", "BP"), el("span", "", "Rapier"));
  const rows = now.size ?? SCENES.map((s) => ({ name: s.name, pair: now.times[s.key], unit: "ms" })).filter((r) => r.pair);
  $("bars").replaceChildren(cap, ...rows.map((r) => {
    const [a, b] = r.pair, [text, cls] = now.size ? [`${num(b / a, 1)}× smaller`, "win"] : times(a, b);
    const row = el("div", "row"), track = el("span", "track");
    track.style.setProperty("--w", Math.min(100, (a / b) * 78) + "%");
    const show = (x) => (r.unit === "ms" ? num(x, x < 0.1 ? 3 : 2) : num(x)) + " " + r.unit;
    row.append(el("span", "", r.name), track, el("span", cls, text), el("span", "", show(a)), el("span", "them", show(b)));
    return row;
  }));
  $("barnote").textContent = now.note;
  line();
}

/**
 * Both engines take turns, a few steps each. A turn is long enough to be seen by a clock that ticks in whole
 * milliseconds, and small scenes go round more often, so that the ticks even out.
 */
async function race() {
  $("measure").disabled = true; racing = true;
  $("progress").textContent = "opening Rapier";
  const rapier = race.rapier ??= await openRapier(await unpack("rapier-wasm"));
  mine.times = {};
  mine.note = "measured in this browser just now, both sides taking turns, mean of all steps.";
  const got = {};
  for (const [nth, t] of TRIALS.entries()) {
    const name = SCENES.find((s) => s.key === t.key).name;
    const script = bp.script(t.scene, t.size), [few, rounds] = { tower: [600, 20], bridge: [200, 5], wrecker: [100, 4] }[t.key] ?? [20, 2];
    let a = 0, b = 0;
    for (let round = 0; round < rounds; round++) {
      bp.trial.load(t.scene, t.size); rapier.load(script);
      for (let k = 0; k < t.steps; k += few) {
        const t0 = performance.now(); for (let i = 0; i < few; i++) bp.trial.step();
        const t1 = performance.now(); for (let i = 0; i < few; i++) rapier.step();
        b += performance.now() - t1; a += t1 - t0;
        $("progress").textContent = `measuring ${name}, ${num((100 * (nth + (round + k / t.steps) / rounds)) / TRIALS.length)}%`;
        await new Promise((r) => setTimeout(r));
      }
    }
    mine.times[t.key] = [a / t.steps / rounds, b / t.steps / rounds];
    got[t.key] = hex(bp.trial.checksum());
    kind = 0; heat = SCENES.findIndex((s) => s.key === t.key); bars();
  }
  const wins = Object.values(mine.times).filter(([a, b]) => times(a, b)[1] === "win").length;
  $("progress").textContent = `done. on this machine BP is faster in ${wins} of ${TRIALS.length} scenes.`;
  if (Object.entries(got).some(([k, v]) => SCENES.find((s) => s.key === k).sum !== v)) $("progress").textContent += " but it got other checksums. that is a bug in BP.";
  $("measure").disabled = false; racing = false;
}
$("measure").onclick = race;

{
  const pairs = SCENES.map((s) => [s, BUILDS[0].times[s.key]]).map(([s, [a, b]]) => [s, b / a]).sort((p, q) => q[1] - p[1]);
  const [best, worst] = [pairs[0], pairs.at(-1)];
  $("speedline").append(el("b", "stamp", num(best[1], 2) + "×"), ` faster on the ${best[0].name}.` + (worst[1] < 1 ? ` ${num(1 / worst[1], 2)}× slower on the ${worst[0].name}.` : worst[1] < 1.05 ? ` level on the ${worst[0].name}.` : ""));
}
LOSSES.forEach(([what, why]) => $("losses").append(el("dt", "", what), el("dd", "", why)));
bars(); bits(blood, bp, TRIALS, SCENES, () => racing); restart(); goTo(0);
requestAnimationFrame((t) => { last = t; frame(t); });
