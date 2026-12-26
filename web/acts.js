// The moving pictures under the road: a heat against Rapier, and 64 bits that fall into place.

/** Two drops run the same way, each as fast as its engine. `beaten` is asked for the next heat when one is over. */
export function heats(kit, over) {
  const { ACCENT, CORAL, DEEP, clamp, ease, fade, dot, vessel, scene, heart, bead, tube, line, write, stamp, beat, mist, still } = kit;
  const TEXT = (px) => `${px}px Mono`, BOLD = (px) => `700 ${px}px Mono`, RUN = 2.4, REST = 2.4;
  let now = { pair: [1, 1], unit: "ms" }, lanes, hs, hx;
  const s = scene("heat", (W) => (W < 700 ? 300 : 300), ({ W, small }) => {
    hs = small ? 50 : 100; hx = W - hs * 0.75;
    lanes = [small ? 96 : 92, small ? 214 : 212].map((y) => ({ y, x0: 14, x1: hx - hs * 0.62, wet: vessel(line([14, y], [hx - hs * 0.62, y]), small ? 3 : 5, false), dry: vessel(line([14, y], [hx - hs * 0.62, y]), 1, true) }));
  }, (g, { W, t, small }) => {
    const [a, b] = now.pair, names = ["BP", "Rapier"], label = (x) => (now.unit === "ms" ? x.toFixed(x < 0.1 ? 4 : 2) : x) + " " + now.unit;
    if (now.unit !== "ms") {
      // A dot is a kilobyte.
      const cell = small ? 7 : 11, across = Math.floor((W - (small ? 0 : 130)) / cell), left = small ? 0 : 130;
      let y = 24;
      now.pair.forEach((n, i) => {
        write(g, names[i], 0, small ? y : y + 12, TEXT(16), i ? "#8d8d8d" : "#fff");
        if (small) y += 14;
        for (let k = 0; k < n * clamp(t / 1.2); k++) dot(g, left + (k % across + 0.5) * cell, y + (Math.floor(k / across) + 0.5) * cell, cell * 0.36, i ? "#5a5a5a" : mist(k * 1.3, 2) > 0.7 ? CORAL : mist(k * 1.3, 2) < 0.3 ? DEEP : ACCENT);
        y += Math.ceil(n / across) * cell + 22;
        write(g, label(n), left, y, TEXT(15), i ? "#8d8d8d" : "#ff4258");
        y += small ? 40 : 44;
      });
      return;
    }
    const best = Math.min(a, b), all = RUN * Math.max(a, b) / best;
    if (!still && t > all + REST) { s.t = t = 0; over(); }
    let knock = beat(t) * 0.5;
    lanes.forEach(({ y, x0, x1, wet, dry }, i) => {
      const mine = RUN * now.pair[i] / best, k = clamp(t / mine), x = x0 + (x1 - x0) * k;
      tube(g, dry, 1, []);
      if (i === 0) tube(g, wet, k, k < 1 ? [k] : []);
      else { g.globalAlpha = 0.85; for (let px = x0; px < x; px += 4) for (let q = -2; q <= 2; q++) dot(g, px + (q & 1) * 2, y + q * (small ? 2 : 3), 1, "#6d6d6d"); g.globalAlpha = 1; }
      if (k < 1) bead(g, x, y, 11, !i, 0, small ? 1 : 1.7);
      else knock = Math.max(knock, (i ? 0.5 : 1.1) * fade(t, mine, 0.2));
      write(g, names[i], 0, y - (small ? 32 : 46), TEXT(16), i ? "#8d8d8d" : "#fff");
      write(g, label(now.pair[i]), small ? 84 : 110, y - (small ? 32 : 46), TEXT(16), i ? "#8d8d8d" : "#ff4258");
    });
    heart(g, hx, 160, hs, knock);
    if (t > all) {
      const k = b / a, level = Math.abs(a - b) < 0.05 * Math.max(a, b);
      g.globalAlpha = ease((t - all) / 0.2);
      stamp(g, level ? "level" : k > 1 ? `${k.toFixed(2)}× faster` : `${(1 / k).toFixed(2)}× slower`, small ? 0 : (hx - hs) / 2, 284, BOLD(small ? 16 : 20), small ? "left" : "center");
      g.globalAlpha = 1;
    }
  }, 99);
  return (what, unit = "ms") => { now = { pair: what, unit }; if (!still) s.t = 0; s.paint(); };
}

/** A scene runs here, in this browser, and its checksum is laid beside the one that native code got. */
export function bits(kit, bp, TRIALS, SCENES, busy) {
  const { ACCENT, CORAL, ROSE, fade, clamp, dot, bead, scene, write, stamp, still } = kit;
  const TEXT = (px) => `${px}px Mono`, BOLD = (px) => `700 ${px}px Mono`;
  let at = -1, trial = null, left = 0, sum = 0n, ended = -99, poses = null, view = null, idle = 0;
  const digit = (n, i) => Number((n >> BigInt(63 - i)) & 1n), box = document.getElementById("runs");
  const keys = SCENES.map((s, i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = s.name; b.onclick = () => { idle = 12; load(i); if (still) { while (left) work(); s1.paint(); } }; box.append(b); return b; });
  function load(i) {
    if (busy()) return;
    at = i; trial = TRIALS.find((t) => t.key === SCENES[i].key); left = trial.steps; ended = -99;
    bp.trial.load(trial.scene, trial.size); poses = bp.trial.poses().slice(); view = null;
    keys.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
  }
  /** As many steps as fit in a few milliseconds, and never so many that nothing is seen. */
  function work() {
    const from = performance.now(), most = Math.ceil(trial.steps / 150);
    for (let n = 0; n < most && left && performance.now() - from < 7; n++, left--) bp.trial.step();
    sum = bp.trial.checksum(); poses = bp.trial.poses().slice();
    if (!left) ended = s1.t;
  }
  const s1 = scene("same-bits", (W) => (W < 700 ? 480 : 380), () => {}, (g, { W, t, small }) => {
    if (busy()) { left = 0; if (ended < 0) at = -1; }
    else if (at < 0) { load(SCENES.findIndex((s) => s.key === "dolls")); if (still) while (left) work(); }
    else if (left && !still) work();
    else if (!still && t - ended > 3.5 + idle) { idle = 0; load((at + 1) % SCENES.length); }
    if (at < 0) return;
    const wide = small ? W : W * 0.42, high = small ? 210 : 340, cell = small ? 17 : Math.min(30, (W * 0.5 - 70) / 16);
    // The world, a dot for each body. The first is the ground.
    if (!view) {
      let l = 1e9, r = -1e9, d = 1e9, u = -1e9;
      for (let k = 5; k < poses.length; k += 5) { l = Math.min(l, poses[k]); r = Math.max(r, poses[k]); d = Math.min(d, poses[k + 1]); u = Math.max(u, poses[k + 1]); }
      const z = Math.min(wide * 0.8 / Math.max(4, r - l), high * 0.86 / Math.max(4, u - d));
      view = { x: (l + r) / 2, d, z };
    }
    g.save(); g.beginPath(); g.rect(0, 0, wide, high + 8); g.clip();
    const r = Math.max(1, Math.min(5, view.z * 0.4));
    for (let k = 5; k < poses.length; k += 5) dot(g, wide / 2 + (poses[k] - view.x) * view.z, high - 6 - (poses[k + 1] - view.d) * view.z, r, poses[k + 4] > 0.5 ? "#7a1a28" : k % 35 ? ACCENT : CORAL);
    g.restore();
    const want = BigInt("0x" + SCENES[at].sum), done = !left && ended > -9, hit = done ? fade(t, ended, 0.35) : 0, y0 = small ? 262 : 56;
    let same = 0;
    ["native", "this browser"].forEach((name, side) => {
      const x0 = small ? side * (W - cell * 8) : W * 0.5 + side * (W * 0.5 - cell * 8);
      write(g, name, x0, y0 - 16, TEXT(small ? 13 : 16), side ? "#fff" : "#8d8d8d");
      for (let i = 0; i < 64; i++) {
        const bit = digit(side ? sum : want, i), x = x0 + (i % 8 + 0.5) * cell, y = y0 + (Math.floor(i / 8) + 0.5) * cell, eq = bit === digit(want, i);
        if (side) same += eq;
        if (bit) dot(g, x, y, cell * (0.34 + 0.1 * hit), side && !done ? "#8d8d8d" : hit > 0.5 ? ROSE : hit > 0.15 ? CORAL : ACCENT); else dot(g, x, y, cell * 0.1, "#5a5a5a");
      }
    });
    const low = y0 + cell * 8 + (small ? 40 : 48), mid = small ? W / 2 : W * 0.75;
    if (done) stamp(g, same === 64 ? "every bit equal" : "different", mid, low, BOLD(small ? 15 : 19), "center");
    else write(g, `step ${trial.steps - left} of ${trial.steps}`, mid, low, TEXT(small ? 14 : 16), "#8d8d8d", "center");
  }, 0);
}
