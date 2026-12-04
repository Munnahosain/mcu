#!/usr/bin/env bash
# Rebuilds bin/eps-render/linux-x64 (the binary the Vercel functions run).
# Needs Rust 1.92+, plus: pip install cargo-zigbuild ziglang
# Linking against glibc 2.28 keeps the binary runnable on Vercel's Amazon Linux.
set -euo pipefail
cd "$(dirname "$0")"
cargo zigbuild --release --locked --target x86_64-unknown-linux-gnu.2.28
out=../../bin/eps-render/linux-x64
mkdir -p "$out"
cp target/x86_64-unknown-linux-gnu/release/eps-render "$out/eps-render"
chmod 755 "$out/eps-render"
python3 licenses.py > ../../bin/eps-render/THIRD_PARTY_LICENSES.txt
