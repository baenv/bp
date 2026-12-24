// Measured with tools/compare.mjs, bench/ and tools/rapier; see bench/README.md for the machine and how.
export const SCENES = [
  { key: "pyramid", name: "60 rows of crates", sum: "053a5ff3f624f5a2" },
  { key: "heap", name: "heap of 4,000", sum: "21fd47cb8958a673" },
  { key: "tower", name: "tower of 20 crates", sum: "aaeeb6c6d995e02a" },
  { key: "bridge", name: "110-plank bridge", sum: "2fdc227f5bde8d5b" },
  { key: "dolls", name: "64 dolls", sum: "494c52c453a88511" },
  { key: "wrecker", name: "wrecking ball", sum: "dcccc71cb42e5ebe" },
  { key: "bullets", name: "1,000 bullets", sum: "9870c389f7fda433" },
  { key: "grid", name: "net of 1,600 nodes", sum: "212c9318cf6d6aa3" },
];

/** Milliseconds of a mean step, BP then Rapier. */
export const BUILDS = [
  {
    tab: "Chrome",
    note: "wasm in V8, Chrome's JavaScript engine (node 24), Apple M2, one thread. Rapier 0.36.1 in its fastest build.",
    times: { pyramid: [0.793, 0.801], heap: [2.051, 2.093], tower: [0.0062, 0.0067], bridge: [0.0561, 0.0843], dolls: [0.445, 0.547], wrecker: [0.0784, 0.0907], bullets: [0.851, 1.031], grid: [0.426, 0.518] },
  },
  {
    tab: "same bits",
    note: "as under Chrome, with Rapier set to give equal results on every platform (enhanced-determinism). BP always does.",
    times: { pyramid: [0.793, 0.952], heap: [2.068, 2.481], tower: [0.0062, 0.0082], bridge: [0.0561, 0.0948], dolls: [0.447, 0.614], wrecker: [0.0782, 0.1034], bullets: [0.847, 1.132], grid: [0.427, 0.616] },
  },
  {
    tab: "native",
    note: "native code on an Apple M2, one thread. Rapier 0.36.1 in its fastest build.",
    times: { pyramid: [0.584, 0.658], heap: [1.501, 1.606], tower: [0.0041, 0.0049], bridge: [0.044, 0.063], dolls: [0.303, 0.433], wrecker: [0.058, 0.068], bullets: [0.622, 0.81], grid: [0.277, 0.382] },
  },
  {
    tab: "size",
    note: "for the same work: build a scene, step it, read positions. Rapier went through wasm-opt.",
    size: [{ name: "gzipped", pair: [79, 516], unit: "KB" }, { name: "raw", pair: [222, 1291], unit: "KB" }],
  },
];

export const LOSSES = [
  ["threads", "Rapier spreads its work over many cores. BP uses one."],
  ["3D", "Rapier does two and three dimensions. BP does two."],
  ["choice", "the eight scenes were picked by BP's side. your game is a ninth."],
  ["age", "Rapier has run in many real games. BP is new, and one small game uses it."],
];
