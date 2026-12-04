//! Reads EPS/PostScript from stdin and writes the first page as a PNG to stdout.
//! The input is untrusted: the interpreter runs in safer mode and the process limits itself.

use std::io::{Read, Write};

const TARGET_PIXELS: f64 = 1600.0;
const MAX_MEMORY_BYTES: u64 = 1536 * 1024 * 1024;
const MAX_CPU_SECONDS: u64 = 25;

#[cfg(unix)]
fn limit_process() {
    let set = |resource, value: u64| {
        let limit = libc::rlimit { rlim_cur: value, rlim_max: value };
        // SAFETY: `limit` is a valid rlimit for the duration of the call.
        unsafe { libc::setrlimit(resource, &limit) };
    };
    set(libc::RLIMIT_AS, MAX_MEMORY_BYTES);
    set(libc::RLIMIT_CPU, MAX_CPU_SECONDS);
    set(libc::RLIMIT_FSIZE, 0); // never writes files; the PNG goes to a pipe
    set(libc::RLIMIT_CORE, 0);
}

#[cfg(not(unix))]
fn limit_process() {}

/// DOS EPS files wrap the PostScript in a binary header holding its offset and length.
fn postscript_section(data: &[u8]) -> &[u8] {
    if data.len() > 12 && data[..4] == [0xC5, 0xD0, 0xD3, 0xC6] {
        let at = |i: usize| u32::from_le_bytes([data[i], data[i + 1], data[i + 2], data[i + 3]]) as usize;
        let (start, length) = (at(4), at(8));
        if let Some(section) = start.checked_add(length).and_then(|end| data.get(start..end)) {
            return section;
        }
    }
    data
}

/// Longest side of the artwork in points, from the first numeric `%%BoundingBox`
/// (it may be deferred to the trailer with `(atend)`).
fn longest_side_points(ps: &[u8]) -> f64 {
    for line in ps.split(|b| *b == b'\n' || *b == b'\r') {
        if let Some(rest) = line.strip_prefix(b"%%BoundingBox:") {
            let n: Vec<f64> = String::from_utf8_lossy(rest).split_whitespace().filter_map(|v| v.parse().ok()).collect();
            if n.len() == 4 {
                let side = (n[2] - n[0]).max(n[3] - n[1]);
                if side.is_finite() && side >= 1.0 {
                    return side;
                }
            }
        }
    }
    792.0
}

fn run() -> Result<(), String> {
    let mut input = Vec::new();
    std::io::stdin().read_to_end(&mut input).map_err(|e| e.to_string())?;
    let ps = postscript_section(&input);
    let dpi = (TARGET_PIXELS * 72.0 / longest_side_points(ps)).clamp(1.0, 600.0);

    // Without keep_partial_pages, an EPS that errors midway can still come back as a successful,
    // half-drawn page. Keeping partial pages exposes the error so we can reject the render:
    // half-drawn artwork would produce wrong metadata.
    let mut interpreter = stet::Interpreter::builder().safer().suppress_output().keep_partial_pages().build();
    let pages = interpreter.render(ps, dpi).map_err(|e| e.to_string())?;
    if let Some(error) = interpreter.last_error() {
        return Err(error.to_string());
    }
    let page = pages.first().ok_or("the file drew no page")?;
    if page.rgba.chunks_exact(4).all(|p| p[..3] == [255, 255, 255]) {
        return Err("the rendered page is blank".into());
    }

    let mut out = Vec::new();
    {
        let mut encoder = png::Encoder::new(&mut out, page.width, page.height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        let mut writer = encoder.write_header().map_err(|e| e.to_string())?;
        writer.write_image_data(&page.rgba).map_err(|e| e.to_string())?;
    }
    std::io::stdout().write_all(&out).map_err(|e| e.to_string())
}

fn main() {
    limit_process();
    if let Err(message) = run() {
        eprintln!("{message}");
        std::process::exit(1);
    }
}
