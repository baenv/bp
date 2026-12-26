#!/bin/sh
# Builds the two pages, each one file with everything inside it: build/site/index.html, the library's page, and
# build/site/game.html, the game.
#   ./build.sh          the modules and the pages
#   ./build.sh module   build/bp.wasm only
# The first page also races Rapier; without cargo's wasm target, build that half once with tools/rapier/build.sh.
set -e
cd "$(dirname "$0")"
export PATH="$HOME/.blood/toolchains/v0.0.21:$PATH"
# Apple's clang has no wasm linker; the one that ships with rustup does.
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$(rustc --print sysroot)/lib/rustlib/aarch64-apple-darwin/bin/gcc-ld/wasm-ld}"
mkdir -p build/site
wasm() { blood build "$1" --target wasm32-unknown-unknown --emit cdylib --opt 3 --lto thin -o "build/$2.wasm"; }
wasm play.root bp
[ "$1" = module ] && exit
wasm game.root game
[ -f build/rapier.wasm ] || tools/rapier/build.sh
for m in bp game rapier; do gzip -9nc "build/$m.wasm" > "build/$m.wasm.gz"; done
blood build pack.main --opt 2 -o build/pack
build/pack web/index.html build/site/index.html
build/pack web/game.html build/site/game.html
cp web/favicon.ico web/apple-touch-icon.png build/site/
cat LICENSE licences/* > build/site/licences.txt
