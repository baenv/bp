// Draws the road: reads the scene's script for the shapes, then paints them where the world says they are.
import { grey, red } from "./ink.js";

const SUN = [-0.51, 0.86];

/** The script's shapes and joints, body by body. The operations are listed in scenes/script.blood. */
export function readScript(ops) {
  const bodies = [], pins = [];
  let ground = [], i = 0;
  const poly = (b, pts) => {
    let area = 0;
    for (let k = 0; k < pts.length; k += 2) { const n = (k + 2) % pts.length; area += pts[k] * pts[n + 1] - pts[n] * pts[k + 1]; }
    if (area < 0) { const r = []; for (let k = pts.length - 2; k >= 0; k -= 2) r.push(pts[k], pts[k + 1]); pts = r; }
    bodies[b].push({ kind: "poly", pts });
  };
  while (i < ops.length) {
    const o = ops.subarray(i);
    switch (o[0]) {
      case 1: bodies.push([]); i += 9; break;
      case 2: bodies[o[1]].push({ kind: "ball", x: o[2], y: o[3], r: o[4] }); i += 8; break;
      case 3: bodies[o[1]].push({ kind: "rod", ax: o[2], ay: o[3], bx: o[4], by: o[5], r: o[6] }); i += 10; break;
      case 4: {
        const [w, h, x, y] = [o[2], o[3], o[4], o[5]], c = Math.cos(o[6]), s = Math.sin(o[6]);
        poly(o[1], [-w, -h, w, -h, w, h, -w, h].flatMap((_, k, a) => (k % 2 ? [] : [x + a[k] * c - a[k + 1] * s, y + a[k] * s + a[k + 1] * c])));
        i += 10; break;
      }
      case 5: poly(o[1], Array.from(o.subarray(3, 3 + o[2] * 2))); i += 6 + o[2] * 2; break;
      case 6: ground = Array.from(o.subarray(4, 4 + o[3] * 2)); i += 5 + o[3] * 2; break;
      case 7: i += 11; break;
      case 8: i += 10; break;
      case 9: i += 8; break;
      case 10: i += 14; break;
      case 11: i += 3; break;
      default: throw new Error("unknown operation " + o[0]);
    }
  }
  return { bodies, ground };
}

/** A round thing lit from the upper left, painted once and stamped at any size. */
function pearl(paint) {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const g = c.getContext("2d");
  const f = g.createRadialGradient(34, 28, 2, 48, 48, 48);
  f.addColorStop(0, paint(1)); f.addColorStop(0.28, paint(0.82)); f.addColorStop(0.75, paint(0.34)); f.addColorStop(1, paint(0.12));
  g.fillStyle = f;
  g.beginPath(); g.arc(48, 48, 48, 0, 7); g.fill();
  return c;
}

export class Painter {
  constructor(ink, scene, car, wheels) {
    Object.assign(this, { ink, scene, car, wheels });
    this.pearls = [pearl(grey), pearl(red), pearl((t) => grey(t * 0.5))];
    this.sparks = [];
    this.at = { x: 6, y: 3 };
    this.known = scene.bodies.length;
    this.stars = Array.from({ length: 70 }, (_, k) => [((k * 7919) % 997) / 997, (((k * 104729) % 991) / 991) ** 1.4 * 0.62, k % 9 === 0]);
  }

  scale() { return this.ink.h / 13; }
  /** How many metres the picture is wide. */
  width() { return this.ink.w / this.scale(); }
  sx(x) { return (x - this.at.x) * this.scale() + this.ink.w * 0.5; }
  sy(y) { return this.ink.h * 0.76 - (y - this.at.y) * this.scale(); }
  world(px, py) { return [(px / this.ink.dot - this.ink.w * 0.5) / this.scale() + this.at.x, (this.ink.h * 0.76 - py / this.ink.dot) / this.scale() + this.at.y]; }

  spark(x, y, speed) {
    const n = Math.min(7, 1 + Math.floor(speed / 3));
    for (let k = 0; k < n && this.sparks.length < 240; k++) {
      const a = Math.random() * Math.PI, v = speed * (0.25 + Math.random() * 0.5);
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, hot: k % 3 !== 0 });
    }
  }

  paint(poses, before, hand, held, dt) {
    const { ink, scene } = this, g = ink.g, S = this.scale();
    ink.clear();
    this.sky(g);
    this.earth(g, S);
    this.headlight(g, poses, S);
    const half = this.width() / 2 + 2, n = poses.length / 5;
    for (let b = 0; b < n; b++) {
      const x = poses[b * 5], y = poses[b * 5 + 1], c = poses[b * 5 + 2], s = poses[b * 5 + 3], asleep = poses[b * 5 + 4] > 0.5;
      if (b && Math.abs(x - this.at.x) > half) continue;
      if (before && b * 5 < before.length) {
        const vx = (x - before[b * 5]) * 60, vy = (y - before[b * 5 + 1]) * 60, v = Math.hypot(vx, vy);
        if (v > 9 && b !== this.car && v < 120) this.streak(g, x, y, vx, vy, v);
      }
      const mine = b === this.car || this.wheels.includes(b), dropped = b >= this.known;
      const tint = mine || dropped || b === held ? red : grey, lit = asleep && !mine ? 0.5 : 1;
      const shapes = b < this.known ? scene.bodies[b] : [{ kind: "ball", x: 0, y: 0, r: 0.9 }];
      for (const f of shapes) {
        if (f.kind === "ball") this.ball(g, x + f.x * c - f.y * s, y + f.x * s + f.y * c, f.r, c, s, S, tint, lit, this.wheels.includes(b));
        else if (f.kind === "rod") this.rod(g, x, y, c, s, f, S, tint, lit);
        else this.poly(g, x, y, c, s, f.pts, S, tint, lit, b);
      }
    }
    this.fly(g, dt, S);
    if (hand) this.line(g, hand);
    ink.print(Math.round(this.at.x * S) & 3);
  }

  sky(g) {
    const { w, h } = this.ink;
    for (const [x, y, hot] of this.stars) {
      const px = (((x * w * 1.3 - this.at.x * 0.6) % (w * 1.3)) + w * 1.3) % (w * 1.3);
      g.fillStyle = hot ? "#f00" : "#fff";
      g.fillRect(px | 0, (y * h) | 0, 1, 1);
    }
    // A ridge far off, a thin scatter of dots that thins out downwards, moving slower than the road.
    const S = this.scale(), slide = Math.round(this.at.x * S * 0.15), low = h * 0.74 + this.at.y * S * 0.15;
    g.fillStyle = "#777";
    for (let x = 0; x < w; x++) {
      const u = (x + slide) * 0.011;
      const top = low - h * 0.3 * (Math.abs(Math.sin(u)) * 0.55 + Math.abs(Math.sin(u * 2.3 + 1)) * 0.3 + Math.abs(Math.sin(u * 5.1)) * 0.12);
      for (let y = Math.ceil(top / 4) * 4, k = 0; y < h; y += 4 + (k >> 2), k++)
        if ((x + slide + (k & 1) * 3) % (6 + k * 2) === 0) g.fillRect(x, y, 1, 1);
    }
  }

  earth(g, S) {
    const p = this.scene.ground, { w, h } = this.ink;
    g.beginPath(); g.moveTo(this.sx(p[0]) - w, h * 3);
    g.lineTo(this.sx(p[0]) - w, this.sy(p[1]));
    for (let i = 0; i < p.length; i += 2) g.lineTo(this.sx(p[i]), this.sy(p[i + 1]));
    g.lineTo(this.sx(p[p.length - 2]) + w, this.sy(p[p.length - 1]));
    g.lineTo(this.sx(p[p.length - 2]) + w, h * 3); g.closePath();
    const top = this.sy(1), f = g.createLinearGradient(0, top, 0, top + 9 * S);
    f.addColorStop(0, grey(0.3)); f.addColorStop(0.14, grey(0.17)); f.addColorStop(0.35, grey(0.07)); f.addColorStop(0.6, grey(0));
    g.fillStyle = f; g.fill();
    g.strokeStyle = "#fff"; g.lineWidth = 1.6; g.lineJoin = "round"; g.stroke();
  }

  headlight(g, poses, S) {
    const k = this.car * 5, x = poses[k], y = poses[k + 1], c = poses[k + 2], s = poses[k + 3];
    const ax = this.sx(x + 1.8 * c), ay = this.sy(y + 1.8 * s), a = Math.atan2(s, c), r = 9 * S;
    const f = g.createRadialGradient(ax, ay, 0, ax, ay, r);
    f.addColorStop(0, grey(0.62)); f.addColorStop(0.5, grey(0.2)); f.addColorStop(1, grey(0));
    g.globalCompositeOperation = "lighten";
    g.fillStyle = f; g.beginPath(); g.moveTo(ax, ay); g.arc(ax, ay, r, -a - 0.16, -a + 0.2); g.fill();
    g.globalCompositeOperation = "source-over";
  }

  ball(g, x, y, r, c, s, S, tint, lit, wheel) {
    const px = this.sx(x), py = this.sy(y), pr = r * S;
    if (wheel) {
      g.fillStyle = "#000"; g.beginPath(); g.arc(px, py, pr, 0, 7); g.fill();
      g.strokeStyle = "#fff"; g.lineWidth = Math.max(1.4, pr * 0.28); g.beginPath(); g.arc(px, py, pr * 0.84, 0, 7); g.stroke();
      g.strokeStyle = "#f00"; g.lineWidth = 1.3;
      g.beginPath();
      for (const [u, v] of [[c, s], [-s, c]]) { g.moveTo(px - u * pr * 0.65, py + v * pr * 0.65); g.lineTo(px + u * pr * 0.65, py - v * pr * 0.65); }
      g.stroke();
      return;
    }
    g.drawImage(this.pearls[tint === red ? 1 : lit < 1 ? 2 : 0], px - pr, py - pr, pr * 2, pr * 2);
    // A dark spot turns with the ball.
    if (pr > 3) { g.fillStyle = "#000"; g.beginPath(); g.arc(px + c * pr * 0.55, py - s * pr * 0.55, Math.max(0.8, pr * 0.16), 0, 7); g.fill(); }
  }

  rod(g, x, y, c, s, f, S, tint, lit) {
    const at = (u, v) => [this.sx(x + u * c - v * s), this.sy(y + u * s + v * c)];
    const [ax, ay] = at(f.ax, f.ay), [bx, by] = at(f.bx, f.by);
    g.lineCap = "round";
    g.strokeStyle = "#000"; g.lineWidth = f.r * 2 * S + 1.6; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx + 0.01, by); g.stroke();
    g.strokeStyle = tint(0.86 * lit); g.lineWidth = Math.max(1.3, f.r * 2 * S - 0.4); g.stroke();
    g.lineCap = "butt";
  }

  poly(g, x, y, c, s, pts, S, tint, lit, b) {
    const n = pts.length, P = [];
    for (let k = 0; k < n; k += 2) P.push(this.sx(x + pts[k] * c - pts[k + 1] * s), this.sy(y + pts[k] * s + pts[k + 1] * c));
    g.beginPath(); g.moveTo(P[0], P[1]);
    for (let k = 2; k < n; k += 2) g.lineTo(P[k], P[k + 1]);
    g.closePath();
    const top = Math.min(P[1], P[3], P[5]), low = Math.max(P[1], P[3], P[5]);
    const f = g.createLinearGradient(0, top - 1, 0, low + 1);
    f.addColorStop(0, tint((b === this.car ? 0.92 : 0.74) * lit)); f.addColorStop(1, tint((b === this.car ? 0.5 : 0.3) * lit));
    g.fillStyle = f; g.fill();
    // Edges facing the light are bright, the others dark.
    g.lineWidth = 1.3;
    for (let k = 0; k < n; k += 2) {
      const m = (k + 2) % n, ex = pts[m] - pts[k], ey = pts[m + 1] - pts[k + 1], len = Math.hypot(ex, ey) || 1;
      const nx = (ey * c + ex * s) / len, ny = (ey * s - ex * c) / len, light = nx * SUN[0] + ny * SUN[1];
      g.strokeStyle = tint(light > 0 ? 1 : 0.3);
      g.beginPath(); g.moveTo(P[k], P[k + 1]); g.lineTo(P[m], P[m + 1]); g.stroke();
    }
    if (b === this.car && n === 14) {
      const w = [0.62, 0.22, 0.2, 0.62, -0.2, 0.62, -0.2, 0.22], v = [-0.36, 0.22, -0.36, 0.62, -0.98, 0.62, -1.3, 0.22];
      for (const q of [w, v]) {
        g.fillStyle = "#000"; g.beginPath();
        for (let k = 0; k < q.length; k += 2) g[k ? "lineTo" : "moveTo"](this.sx(x + q[k] * c - q[k + 1] * s), this.sy(y + q[k] * s + q[k + 1] * c));
        g.fill();
      }
    }
  }

  streak(g, x, y, vx, vy, v) {
    const px = this.sx(x), py = this.sy(y), k = (Math.min(v, 40) / v) * this.scale() * 0.07;
    g.strokeStyle = "#f00"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(px, py); g.lineTo(px - vx * k, py + vy * k); g.stroke();
  }

  fly(g, dt, S) {
    g.lineWidth = 1;
    for (const p of this.sparks) {
      p.vy -= 22 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 2.4;
      g.strokeStyle = p.hot ? red(0.5 + p.life) : grey(0.4 + p.life);
      const px = this.sx(p.x), py = this.sy(p.y);
      g.beginPath(); g.moveTo(px, py); g.lineTo(px - p.vx * 0.025 * S, py + p.vy * 0.025 * S); g.stroke();
    }
    this.sparks = this.sparks.filter((p) => p.life > 0);
  }

  line(g, [tx, ty, hx, hy]) {
    const ax = this.sx(tx), ay = this.sy(ty), bx = this.sx(hx), by = this.sy(hy);
    g.strokeStyle = "#f00"; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo((ax + bx) / 2, Math.max(ay, by) + 6, ax, ay); g.stroke();
    g.beginPath(); g.arc(ax, ay, 3, 0, 7); g.stroke();
    g.fillStyle = "#f00"; g.beginPath(); g.arc(bx, by, 1.8, 0, 7); g.fill();
  }
}
