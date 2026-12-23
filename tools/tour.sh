#!/bin/sh
# Rejoue une visite du jeu et range ses photos dans captures/. Usage : tools/tour.sh "photo menu; ..."
cd "$(dirname "$0")/.." || exit 1
cargo build -q -p hexaeon || exit 1
RUST_LOG=warn,hexaeon=info,wgpu_hal=off timeout 200 target/debug/hexaeon.exe --script "$1"
