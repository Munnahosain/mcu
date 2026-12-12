// Encodes a list of PNG frames to GIF or MP4 with ffmpeg.wasm (loaded lazily from the CDN).

import type { FFmpeg } from "@ffmpeg/ffmpeg";

let loading: Promise<FFmpeg> | null = null;

async function load(): Promise<FFmpeg> {
  if (!loading) {
    loading = (async () => {
      const { FFmpeg } = await import("@ffmpeg/ffmpeg");
      const { toBlobURL } = await import("@ffmpeg/util");
      const ff = new FFmpeg();
      const base = "https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm";
      await ff.load({
        coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, "text/javascript"),
        wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, "application/wasm"),
      });
      return ff;
    })().catch((e) => {
      loading = null;
      throw e;
    });
  }
  return loading;
}

export async function encodeFrames(frames: Blob[], fps: number, format: "gif" | "mp4", onProgress?: (p: number) => void): Promise<Blob> {
  const ff = await load();
  const { fetchFile } = await import("@ffmpeg/util");
  const names: string[] = [];
  for (let i = 0; i < frames.length; i++) {
    const name = `f${String(i).padStart(4, "0")}.png`;
    await ff.writeFile(name, await fetchFile(frames[i]));
    names.push(name);
  }
  const out = format === "gif" ? "out.gif" : "out.mp4";
  const handler = ({ progress }: { progress: number }) => onProgress?.(Math.min(1, Math.max(0, progress)));
  ff.on("progress", handler);
  try {
    const args =
      format === "gif"
        ? ["-framerate", String(fps), "-i", "f%04d.png", "-vf", `fps=${fps},scale=720:-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4`, "-loop", "0", out]
        : ["-framerate", String(fps), "-i", "f%04d.png", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-crf", "18", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-movflags", "+faststart", out];
    const code = await ff.exec(args);
    if (code !== 0) throw new Error("Encoding failed");
    const data = await ff.readFile(out);
    if (typeof data === "string") throw new Error("Encoding failed");
    return new Blob([new Uint8Array(data)], { type: format === "gif" ? "image/gif" : "video/mp4" });
  } finally {
    ff.off("progress", handler);
    await Promise.all([...names, out].map((n) => ff.deleteFile(n).catch(() => undefined)));
  }
}
