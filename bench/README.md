# Measured

2026-12-24, Apple M2, macOS 26.6.1, Blood 0.0.21, Rust 1.95.0, node 24.22.3, Rapier 2D 0.36.1 with
`dim2 f32 std block-solver`.

Milliseconds of a mean step of 1/60 second with 4 small steps, one thread, sleep off, lower is better. Each step counts its
least time over 4 or more runs. "Exact" is Rapier with `enhanced-determinism`: only that build promises what BP always
gives, the same bits on every platform.

| scene | bodies | wasm in V8: BP | Rapier | exact | native: BP | Rapier | exact |
|---|---|---|---|---|---|---|---|
| pyramid, 60 rows | 1,831 | 0.793 | 0.801 | 0.952 | 0.584 | 0.658 | 0.671 |
| heap | 4,001 | 2.051 | 2.093 | 2.481 | 1.501 | 1.606 | 1.695 |
| tower of 20 | 21 | 0.006 | 0.007 | 0.008 | 0.004 | 0.005 | 0.005 |
| bridge, 110 planks | 147 | 0.056 | 0.084 | 0.095 | 0.044 | 0.063 | 0.062 |
| 64 dolls | 705 | 0.445 | 0.547 | 0.614 | 0.303 | 0.433 | 0.430 |
| wrecking ball | 162 | 0.078 | 0.091 | 0.103 | 0.058 | 0.068 | 0.071 |
| 1,000 bullets | 1,001 | 0.851 | 1.031 | 1.132 | 0.622 | 0.810 | 0.838 |
| net, 1,600 nodes | 1,601 | 0.426 | 0.518 | 0.616 | 0.277 | 0.382 | 0.396 |

Under 5% is noise: in V8 the pyramid and the heap are level.

Size of the wasm for the same work: BP 222 KB, 79 KB with gzip; Rapier 1,291 KB, 516 KB with gzip.

What this does not show:

- How well the piles look. Both hold the pyramid and the tower. They are not equally stiff everywhere, and no one number
  says which is better.
- Scenes picked by somebody else. These eight are ours.
- Many cores. Rapier can use them, BP cannot.

## Repeat it

```sh
tools/rapier/build.sh && ./build.sh
node tools/compare.mjs 3                       # wasm, and that every scene ends as it does native

blood build bench.main -o build/bench --opt 3 --lto full
build/bench all 5
build/bench export build/scenes
cargo build --release --manifest-path tools/rapier/Cargo.toml
tools/rapier/target/release/time build/scenes all 5
```
