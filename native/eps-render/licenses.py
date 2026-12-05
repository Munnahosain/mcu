#!/usr/bin/env python3
"""Prints the licence texts of every crate and embedded asset linked into eps-render."""
import json, pathlib, subprocess

meta = json.loads(subprocess.check_output(
    ["cargo", "metadata", "--locked", "--format-version", "1", "--filter-platform", "x86_64-unknown-linux-gnu"]))
used = {node["id"] for node in meta["resolve"]["nodes"]}
packages = sorted((p for p in meta["packages"] if p["id"] in used and p["name"] != "eps-render"),
                  key=lambda p: (p["name"], p["version"]))

print("Third-party software in eps-render (EPS preview renderer)\n")
for p in packages:
    print(f"{p['name']} {p['version']}: {p['license'] or 'see files below'} ({p['repository'] or 'crates.io'})")

seen = {}
for p in packages:
    root = pathlib.Path(p["manifest_path"]).parent
    for path in sorted(root.rglob("*")):
        if path.is_file() and path.name.upper().startswith(("LICENSE", "LICENCE", "COPYING", "COPYRIGHT", "NOTICE", "OFL")) \
                and path.suffix.lower() not in (".rs", ".ps"):
            text = path.read_text(errors="replace").strip()
            seen.setdefault(text, []).append(f"{p['name']} {p['version']}: {path.relative_to(root)}")
for text, owners in seen.items():
    print("\n" + "=" * 78 + "\n" + "\n".join(owners) + "\n" + "-" * 78 + "\n" + text)
