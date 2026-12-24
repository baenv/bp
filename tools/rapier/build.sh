#!/bin/sh
# Builds Rapier's side of the race: build/rapier.wasm for the page and target/release/time for the terminal.
set -e
cd "$(dirname "$0")"
cargo build --release
# Panics name their source files; without this they name this machine's folders too.
flags="-C target-feature=+simd128 --remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=cargo --remap-path-prefix=$(rustc --print sysroot)=rust --remap-path-prefix=$PWD=rapier-side"
RUSTFLAGS="$flags" cargo build --release --lib --target wasm32-unknown-unknown
out=target/wasm32-unknown-unknown/release/rapier_side.wasm
mkdir -p ../../build
# What Rapier's own packages do before they ship.
if command -v wasm-opt > /dev/null; then
  wasm-opt -O3 --enable-simd --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext \
    --enable-mutable-globals --enable-reference-types --enable-multivalue "$out" -o ../../build/rapier.wasm
else
  cp "$out" ../../build/rapier.wasm
fi
