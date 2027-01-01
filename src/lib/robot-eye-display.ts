export type RobotEyeMood = "neutral" | "happy" | "wink" | "angry" | "furious" | "fire" | "love" | "rich" | "sideeye" | "surprised" | "cool" | "suspicious" | "cheeky" | "dizzy" | "ko" | "cry" | "glitch" | "sad" | "sleepy";

const COLORS: Record<RobotEyeMood, string> = {
  neutral: "#55f5e4",
  happy: "#4dff9b", wink: "#55f5e4", angry: "#ff4f3b", furious: "#ff2a2a",
  fire: "#ff5e1a", love: "#ff5ca8", rich: "#3eff8b", ko: "#ff6699",
  cry: "#4ac3ff", sideeye: "#c99bff", glitch: "#00ffa6", surprised: "#ffe45e",
  cool: "#8cecff", suspicious: "#a678ff", cheeky: "#ff9b42", dizzy: "#b67aff",
  sad: "#58b4ff", sleepy: "#5fa8ff",
};

export type RobotExpression = { mood: RobotEyeMood; gazeX: number; gazeY: number; intensity: number; tilt: number; duration: number };

/** 240 pose/timing variations per mood, selected deterministically. */
export function robotExpression(mood: RobotEyeMood, index: number): RobotExpression {
  const directions = [[0, 0], [-0.65, 0], [0.65, 0], [0, -0.6], [0, 0.6]];
  const [gazeX, gazeY] = directions[index % 5];
  return {
    mood, gazeX, gazeY,
    intensity: [0.82, 0.94, 1.06, 1.18][Math.floor(index / 5) % 4],
    tilt: [-0.2, -0.07, 0.07, 0.2][Math.floor(index / 20) % 4],
    duration: [0.75, 1, 1.25][Math.floor(index / 80) % 3],
  };
}

export const FACE_SIZE = { width: 256, height: 172 };

/** What a game puts on the screen in place of the face. */
export type RobotScreen = "rock" | "paper" | "scissors" | "wait" | "go" | "left" | "right";

function background(ctx: CanvasRenderingContext2D) {
  const { width: w, height: h } = FACE_SIZE;
  const glass = ctx.createLinearGradient(0, 0, w, h);
  glass.addColorStop(0, "#2a2140");
  glass.addColorStop(0.5, "#171126");
  glass.addColorStop(1, "#0d0a17");
  ctx.fillStyle = glass;
  ctx.clearRect(0, 0, w, h);
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 42);
  ctx.fill();
}

/** A big picture for a game: thick and simple, so it reads on a screen a few dozen pixels wide. */
export function drawRobotScreen(ctx: CanvasRenderingContext2D, screen: RobotScreen) {
  const { width: w, height: h } = FACE_SIZE;
  background(ctx);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  const color = screen === "go" ? "#4dff9b" : screen === "wait" ? "#ff6a5c" : "#ffd27a";
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.lineWidth = 16;
  ctx.beginPath();
  if (screen === "rock") { ctx.arc(0, 0, 50, 0, Math.PI * 2); ctx.fill(); }
  else if (screen === "paper") { ctx.roundRect(-46, -58, 92, 116, 12); ctx.fill(); }
  else if (screen === "scissors") {
    ctx.moveTo(-46, -56); ctx.lineTo(24, 26); ctx.moveTo(46, -56); ctx.lineTo(-24, 26); ctx.stroke();
    for (const x of [-36, 36]) { ctx.beginPath(); ctx.arc(x, 44, 17, 0, Math.PI * 2); ctx.stroke(); }
  } else if (screen === "left" || screen === "right") {
    const way = screen === "left" ? -1 : 1;
    ctx.moveTo(-way * 55, 0); ctx.lineTo(way * 55, 0); ctx.moveTo(way * 10, -45); ctx.lineTo(way * 55, 0); ctx.lineTo(way * 10, 45); ctx.stroke();
  } else if (screen === "go") { ctx.arc(0, 0, 56, 0, Math.PI * 2); ctx.fill(); }
  else for (const x of [-60, 0, 60]) { ctx.moveTo(x + 15, 0); ctx.arc(x, 0, 15, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); }
  ctx.restore();
}

/** Draw the face on the robot's glass: two large eyes and a small mouth. */
export function drawRobotEyes(ctx: CanvasRenderingContext2D, mood: RobotEyeMood, gaze: { x: number; y: number }, blink: boolean, time: number, intensity = 1) {
  const color = COLORS[mood];
  background(ctx);
  ctx.save();
  ctx.translate(gaze.x * 24, gaze.y * 14);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 0; i < 2; i++) {
    const x = i ? 180 : 76, y = 70;
    const stroke = (points: [number, number][]) => {
      ctx.beginPath();
      points.forEach(([px, py], n) => n ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
      ctx.stroke();
    };
    ctx.lineWidth = 13;
    if (blink || mood === "sleepy" || (mood === "wink" && i === 1)) {
      ctx.beginPath(); ctx.moveTo(x - 32, y + 4); ctx.quadraticCurveTo(x, y + 22, x + 32, y + 4); ctx.stroke();
    } else if (mood === "love") {
      ctx.beginPath(); ctx.moveTo(x, y + 36);
      ctx.bezierCurveTo(x - 68, y - 4, x - 28, y - 50, x, y - 20);
      ctx.bezierCurveTo(x + 28, y - 50, x + 68, y - 4, x, y + 36); ctx.fill();
    } else if (mood === "cool") {
      ctx.beginPath();
      for (let n = 0; n < 10; n++) {
        const a = n * Math.PI / 5 - Math.PI / 2, r = n % 2 ? 17 : 40;
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (!n) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    } else if (mood === "rich") {
      ctx.font = "bold 76px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("$", x, y);
    } else if (mood === "ko") {
      stroke([[x - 25, y - 27], [x + 25, y + 27]]);
      stroke([[x + 25, y - 27], [x - 25, y + 27]]);
    } else if (mood === "dizzy") {
      ctx.beginPath();
      for (let n = 0; n <= 70; n++) {
        const a = n / 70 * Math.PI * 4 + time * 3 * (i ? -1 : 1), r = n / 70 * 36;
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (!n) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.lineWidth = 7; ctx.stroke();
    } else if (mood === "happy" || mood === "cheeky") {
      ctx.beginPath(); ctx.moveTo(x - 30, y + 16);
      ctx.quadraticCurveTo(x, y - 44, x + 30, y + 16); ctx.stroke();
    } else {
      const angry = mood === "angry" || mood === "furious" || mood === "fire";
      const sad = mood === "sad" || mood === "cry";
      const narrow = mood === "sideeye" || mood === "suspicious" || angry || sad;
      const rx = mood === "surprised" ? 36 : 31;
      const ry = (mood === "surprised" ? 44 : narrow ? 26 : 38) * intensity;
      const ex = x + (mood === "sideeye" ? 12 : 0);
      if (mood === "glitch") {
        ctx.fillStyle = "#ff2a6d"; ctx.fillRect(ex - 32 + Math.sin(time * 18) * 5, y - 34, 56, 68);
        ctx.fillStyle = color;
      }
      ctx.beginPath(); ctx.ellipse(ex, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      // Two catch-lights make the eye look wet and alive.
      ctx.fillStyle = "#fffdf4";
      ctx.beginPath(); ctx.ellipse(ex - rx * 0.34, y - ry * 0.38, rx * 0.26, ry * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(ex + rx * 0.3, y + ry * 0.34, rx * 0.11, 0, Math.PI * 2); ctx.fill();
      if (angry || sad) {
        // A slanted lid: down towards the middle when cross, down at the outside when sad.
        const slant = (i ? -1 : 1) * (angry ? 1 : -1) * 22;
        ctx.fillStyle = "#1d1730";
        ctx.beginPath(); ctx.moveTo(ex - 40, y - 50); ctx.lineTo(ex + 40, y - 50); ctx.lineTo(ex + 40, y - 14 + slant); ctx.lineTo(ex - 40, y - 14 - slant); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = color; ctx.shadowBlur = 14;
      if (sad) { ctx.beginPath(); ctx.ellipse(ex + 12, y + 44 + (mood === "cry" ? (time * 30) % 14 : 0), 6, 10, 0, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  ctx.lineWidth = 7;
  ctx.beginPath();
  if (mood === "surprised" || mood === "dizzy") ctx.ellipse(128, 140, 11, 13, 0, 0, Math.PI * 2);
  else if (mood === "sad" || mood === "cry" || mood === "angry" || mood === "furious") { ctx.moveTo(110, 145); ctx.quadraticCurveTo(128, 128, 146, 145); }
  else if (mood === "happy" || mood === "love" || mood === "rich") { ctx.moveTo(108, 134); ctx.quadraticCurveTo(128, 160, 148, 134); }
  else if (mood === "cheeky" || mood === "wink") { ctx.moveTo(110, 138); ctx.quadraticCurveTo(132, 154, 148, 130); }
  else if (mood === "ko" || mood === "glitch" || mood === "suspicious" || mood === "sideeye") { ctx.moveTo(112, 141); ctx.lineTo(144, 139); }
  else { ctx.moveTo(116, 137); ctx.quadraticCurveTo(128, 147, 140, 137); }
  ctx.stroke();
  ctx.restore();
}
