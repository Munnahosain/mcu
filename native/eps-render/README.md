# eps-render

Turns an uploaded EPS/PostScript file into a PNG preview for metadata generation.

It is a thin wrapper around [`stet`](https://github.com/AndyCappDev/stet) (Apache-2.0 OR MIT).
Ghostscript is not used here because its free licence is the AGPL.

* Input on stdin, PNG on stdout, longest side 1600 px.
* Safer mode (no file or command access) plus memory, CPU and file-size limits.
* Any PostScript error fails the render instead of returning half-drawn artwork.

The built binary is committed at `bin/eps-render/linux-x64/` so Vercel needs no Rust toolchain.
After changing the source or upgrading a crate, run `./build.sh` and commit the binary and
`bin/eps-render/THIRD_PARTY_LICENSES.txt` together with it. Keep that licence file next to the binary.

`stet` is pre-1.0: test real files again before upgrading it.
