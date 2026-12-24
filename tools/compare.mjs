// node tools/compare.mjs [RUNS] [SCENE...]: both engines as WebAssembly on the same scenes, one thread each.
// RAPIER=FILE takes another build of Rapier, for one with its determinism switch on.
// Fails when a scene does not end in the state the native build ends in (web/numbers.js).
// Prints the mean step in microseconds, taking for each step the least time over the runs, and BP's checksum.
import { readFileSync } from "node:fs";
import { SCENES } from "../web/numbers.js";
import { openBP, openRapier, TRIALS } from "../web/engines.js";

const here = new URL("..", import.meta.url);
const bp = await openBP(readFileSync(new URL("build/bp.wasm", here)));
const rapier = await openRapier(readFileSync(process.env.RAPIER ?? new URL("build/rapier.wasm", here)));
const runs = Number(process.argv[2] ?? 3);
const only = process.argv.slice(3);

const least = (kept, k, t) => { kept[k] = Math.min(kept[k] ?? Infinity, t); };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length * 1000;
for (const t of TRIALS) {
  if (only.length && !only.includes(t.key)) continue;
  const script = bp.script(t.scene, t.size);
  const a = [], b = [];
  let bodies = 0;
  for (let r = 0; r < runs; r++) {
    bodies = bp.trial.load(t.scene, t.size);
    rapier.load(script);
    for (let k = 0; k < t.steps; k++) {
      let at = performance.now();
      bp.trial.step();
      least(a, k, performance.now() - at);
      at = performance.now();
      rapier.step();
      least(b, k, performance.now() - at);
    }
  }
  const sum = bp.trial.checksum().toString(16).padStart(16, "0");
  const same = sum === SCENES.find((s) => s.key === t.key).sum;
  if (!same) process.exitCode = 1;
  console.log(t.key.padEnd(9), String(bodies).padStart(5), mean(a).toFixed(1).padStart(8), mean(b).toFixed(1).padStart(8), (mean(b) / mean(a)).toFixed(2) + "x", sum, same ? "same as native" : "NOT AS NATIVE");
}
