import {
  ALL_FORMATS, AudioBufferSource, BlobSource, BufferTarget, CanvasSink, CanvasSource, Input, MovOutputFormat,
  Mp4OutputFormat, Output, WebMOutputFormat, canEncodeAudio, canEncodeVideo,
} from 'mediabunny';

export type ExportFormat = 'mp4' | 'mov' | 'webm';

export type ExportOptions = {
  width: number;
  height: number;
  fps: number;
  duration: number;
  format: ExportFormat;
  /** Constant-quality setting from the studio; lower means a higher bitrate. */
  crf: number;
  backgroundVideo: File | null;
  music: File | null;
  /** Returns the scene at `time` seconds, already at the output size. */
  captureFrame: (time: number, index: number) => Promise<ImageBitmap>;
  onProgress: (fraction: number) => void;
};

const AUDIO_BITRATE = 192_000;

export function videoBitrate({ width, height, fps, crf }: Pick<ExportOptions, 'width' | 'height' | 'fps' | 'crf'>) {
  const quality = Math.pow(1.45, (18 - crf) / 6); // 1 at the default CRF 18: about 60 Mbps for 4K 60 FPS
  return Math.round(Math.min(90_000_000, Math.max(4_000_000, width * height * fps * 0.12 * quality)));
}

/** Decodes the music file and loops or trims it to exactly the length of the video. */
async function fitAudio(file: File, duration: number) {
  const sampleRate = 48_000;
  const context = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
  const source = context.createBufferSource();
  source.buffer = await context.decodeAudioData(await file.arrayBuffer());
  source.loop = true;
  source.connect(context.destination);
  source.start();
  return context.startRendering();
}

/**
 * Encodes the scene frame by frame. Every frame gets its exact timestamp, so the video has the
 * requested length and frame rate however long a frame takes to draw.
 */
export async function exportMotionVideo(options: ExportOptions): Promise<{ blob: Blob; format: ExportFormat; usedFallback: boolean }> {
  const { width, height, fps, duration, format } = options;
  const bitrate = videoBitrate(options);
  const wantsAvc = format !== 'webm';
  const hasAvc = wantsAvc && await canEncodeVideo('avc', { width, height, bitrate });
  const hasAac = wantsAvc && (!options.music || await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48_000 }));
  // Browsers without an H.264 or AAC encoder record VP9/Opus, which is converted afterwards.
  const container: ExportFormat = wantsAvc && !(hasAvc && hasAac) ? 'webm' : format;
  const codec = container === 'webm' ? 'vp9' : 'avc';
  if (codec === 'vp9' && !await canEncodeVideo('vp9', { width, height, bitrate })) {
    throw new Error(`This browser cannot encode ${width}×${height} video. Choose a lower resolution or use the latest Chrome.`);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const transparent = format === 'webm';
  const context = canvas.getContext('2d', { alpha: transparent });
  if (!context) throw new Error('This browser could not create the export canvas.');

  const target = new BufferTarget();
  const output = new Output({
    format: container === 'webm' ? new WebMOutputFormat() : container === 'mov' ? new MovOutputFormat() : new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target,
  });
  const video = new CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2, alpha: transparent ? 'keep' : 'discard' });
  output.addVideoTrack(video, { frameRate: fps });

  let audio: { source: AudioBufferSource; buffer: AudioBuffer } | null = null;
  if (options.music) {
    const audioCodec = container === 'webm' ? 'opus' : 'aac';
    if (!await canEncodeAudio(audioCodec, { numberOfChannels: 2, sampleRate: 48_000 })) {
      throw new Error(`This browser cannot encode ${audioCodec.toUpperCase()} audio. Remove the music track or use the latest Chrome.`);
    }
    const source = new AudioBufferSource({ codec: audioCodec, bitrate: AUDIO_BITRATE });
    output.addAudioTrack(source);
    audio = { source, buffer: await fitAudio(options.music, duration) };
  }

  const frames = Math.max(1, Math.round(duration * fps));
  let background: Input | null = null;
  let backgroundFrames: ReturnType<CanvasSink['canvasesAtTimestamps']> | null = null;
  try {
    if (options.backgroundVideo) {
      background = new Input({ source: new BlobSource(options.backgroundVideo), formats: ALL_FORMATS });
      const track = await background.getPrimaryVideoTrack();
      if (!track || !await track.canDecode()) throw new Error('The background video could not be decoded. Try an H.264 MP4 or a WebM file.');
      const start = await track.getFirstTimestamp();
      const length = await track.computeDuration() - start;
      const times = Array.from({ length: frames }, (_, index) => start + ((index / fps) % length));
      backgroundFrames = new CanvasSink(track, { poolSize: 2 }).canvasesAtTimestamps(times);
    }

    await output.start();
    if (audio) {
      await audio.source.add(audio.buffer);
      audio.source.close();
    }
    for (let index = 0; index < frames; index += 1) {
      const scene = await options.captureFrame(index / fps, index);
      context.clearRect(0, 0, width, height);
      const behind = backgroundFrames ? (await backgroundFrames.next()).value : null;
      if (behind) {
        const scale = Math.max(width / behind.canvas.width, height / behind.canvas.height);
        const w = behind.canvas.width * scale;
        const h = behind.canvas.height * scale;
        context.drawImage(behind.canvas, (width - w) / 2, (height - h) / 2, w, h);
      }
      context.drawImage(scene, 0, 0, width, height);
      scene.close();
      await video.add(index / fps, 1 / fps);
      options.onProgress((index + 1) / frames);
    }
    video.close();
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => undefined);
    throw error;
  } finally {
    await backgroundFrames?.return(undefined);
    background?.dispose();
  }

  if (!target.buffer) throw new Error('The video encoder produced no data.');
  const mimeType = container === 'webm' ? 'video/webm' : container === 'mov' ? 'video/quicktime' : 'video/mp4';
  return { blob: new Blob([target.buffer], { type: mimeType }), format: container, usedFallback: container !== format };
}
