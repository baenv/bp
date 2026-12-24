// The two WebAssembly modules behind one shape: load a scene, step it, read where things are.

const memo = (e) => {
  let f = new Float32Array(e.memory.buffer);
  return () => (f.buffer === e.memory.buffer ? f : (f = new Float32Array(e.memory.buffer)));
};

/** BP, the whole of it: the road, the hand, going back in time, and the timed scenes. */
export async function openBP(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const e = instance.exports;
  e.__wasm_call_ctors?.();
  const floats = memo(e);
  const s = e.play_new();
  const ROOM = 1 << 17;
  const out = e.blood_alloc(ROOM * 4, 16) >>> 0;
  const read = (n) => floats().subarray(out >>> 2, (out >>> 2) + n);
  const script = (n) => Float32Array.from(read(n));
  return {
    name: "bp",
    start: () => e.play_start(s) >>> 0,
    step: (drive, held, drop, x, y) => e.play_step(s, drive, held ? 1 : 0, drop ? 1 : 0, x, y),
    back: (to) => e.play_back(s, to) >>> 0,
    now: () => e.play_now(s) >>> 0,
    oldest: () => e.play_oldest(s) >>> 0,
    prove: () => e.play_prove(s) === 1,
    checksum: () => BigInt.asUintN(64, e.play_checksum(s)),
    /** x, y, cos, sin, asleep for each body; good until the next call. */
    poses: () => read((e.play_poses(s, out, ROOM) >>> 0) * 5),
    blows: () => read((e.play_blows(s, out, ROOM) >>> 0) * 3).slice(),
    hand: () => (e.play_hand(s, out, 4) ? Array.from(read(4)) : null),
    road: () => script(e.play_road(out, ROOM) >>> 0),
    script: (scene, size) => script(e.play_script(scene, size, out, ROOM) >>> 0),
    trial: {
      load: (scene, size) => e.play_trial(s, scene, size) >>> 0,
      step: () => e.play_trial_step(s),
      poses: () => read((e.play_trial_poses(s, out, ROOM) >>> 0) * 5),
      checksum: () => BigInt.asUintN(64, e.play_trial_checksum(s)),
    },
  };
}

/** Rapier 0.36.1 fed the same numbers. */
export async function openRapier(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const e = instance.exports;
  const floats = memo(e);
  let bodies = 0;
  return {
    name: "rapier",
    load(script) {
      const at = e.rapier_room(script.length) >>> 0;
      floats().set(script, at >>> 2);
      return (bodies = e.rapier_load(at, script.length, 0) >>> 0);
    },
    step: () => e.rapier_step(),
    /** x, y, angle for each body. */
    poses() {
      const at = e.rapier_poses() >>> 2;
      return floats().subarray(at, at + bodies * 3);
    },
  };
}

/** The timed scenes: their number inside the module, how big, how long. The same list as bench/main.blood. */
export const TRIALS = [
  { key: "pyramid", scene: 0, size: 60, steps: 300 },
  { key: "heap", scene: 1, size: 4000, steps: 600 },
  { key: "tower", scene: 2, size: 20, steps: 600 },
  { key: "bridge", scene: 3, size: 10, steps: 600 },
  { key: "dolls", scene: 4, size: 64, steps: 600 },
  { key: "wrecker", scene: 6, size: 24, steps: 600 },
  { key: "bullets", scene: 7, size: 1000, steps: 300 },
  { key: "grid", scene: 8, size: 40, steps: 300 },
];
