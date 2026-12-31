// Small sounds made on the spot with WebAudio, so there are no audio files to load.
export type SoundName = "cheer" | "sad" | "love" | "like" | "chirp" | "whirl" | "freeze";

const KEY = "mcustock_sound_off";
let context: AudioContext | null = null;

export const soundIsOn = () => { try { return localStorage.getItem(KEY) !== "1"; } catch { return true; } };
export const setSoundOn = (on: boolean) => { try { localStorage.setItem(KEY, on ? "0" : "1"); } catch { /* private window: forgotten next time */ } };

function audio() {
  if (!context && typeof AudioContext !== "undefined") context = new AudioContext();
  if (context?.state === "suspended") void context.resume();
  return context;
}

// Browsers only allow sound after a click or a key press, so get ready on the first one.
if (typeof window !== "undefined") {
  const unlock = () => { if (soundIsOn()) audio(); };
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
}

/** One soft note, optionally sliding to another pitch. */
function note(ctx: AudioContext, at: number, from: number, to: number, length: number, volume: number, type: OscillatorType = "sine") {
  const tone = ctx.createOscillator();
  const gain = ctx.createGain();
  tone.type = type;
  tone.frequency.setValueAtTime(from, at);
  tone.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  tone.connect(gain).connect(ctx.destination);
  tone.start(at);
  tone.stop(at + length + 0.02);
}

/** Water turning to ice: crackles that come thicker and thicker, then a glassy ring. */
function freeze(ctx: AudioContext, at: number) {
  const noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.05), ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / samples.length, 6);
  for (let i = 0; i < 70; i++) {
    const crack = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    crack.buffer = noise;
    crack.playbackRate.value = 0.5 + Math.random() * 1.6;
    filter.type = "bandpass";
    filter.frequency.value = 2200 + Math.random() * 6000;
    filter.Q.value = 2 + Math.random() * 6;
    gain.gain.value = 0.05 + Math.random() * Math.random() * 0.35;
    crack.connect(filter).connect(gain).connect(ctx.destination);
    crack.start(at + Math.pow(i / 70, 0.7) * 1.8 + Math.random() * 0.06);
  }
  [2093, 2637, 3136, 4186].forEach((pitch, i) => note(ctx, at + 1.35 + i * 0.11, pitch, pitch * 0.998, 1.1, 0.035));
}

export function playSound(name: SoundName) {
  if (typeof window === "undefined" || document.hidden || !soundIsOn()) return;
  const ctx = audio();
  if (!ctx) return;
  const at = ctx.currentTime + 0.01;
  if (name === "freeze") return freeze(ctx, at);
  if (name === "cheer") [660, 880, 1109, 1319].forEach((f, i) => note(ctx, at + i * 0.085, f, f * 1.04, 0.16, 0.07, "triangle"));
  else if (name === "sad") [494, 370].forEach((f, i) => note(ctx, at + i * 0.19, f, f * 0.84, 0.26, 0.07, "triangle"));
  else if (name === "love") [784, 988, 784, 1175].forEach((f, i) => note(ctx, at + i * 0.11, f, f * 1.02, 0.2, 0.05));
  else if (name === "like") [880, 1319].forEach((f, i) => note(ctx, at + i * 0.08, f, f, 0.12, 0.06));
  else if (name === "whirl") for (let i = 0; i < 6; i++) note(ctx, at + i * 0.1, i % 2 ? 900 : 620, i % 2 ? 620 : 900, 0.11, 0.045);
  else {
    note(ctx, at, 900, 1500, 0.08, 0.06, "square");
    note(ctx, at + 0.1, 1400, 1100, 0.09, 0.045, "square");
  }
}
