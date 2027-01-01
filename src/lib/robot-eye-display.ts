export type RobotEyeMood = "neutral" | "happy" | "wink" | "angry" | "furious" | "fire" | "love" | "rich" | "sideeye" | "surprised" | "cool" | "suspicious" | "cheeky" | "dizzy" | "ko" | "cry" | "glitch" | "sad" | "sleepy";

const COLORS: Record<RobotEyeMood, string> = {
  neutral: "#38e8ff",
  happy: "#4dff9b", wink: "#38e8ff", angry: "#ff4f3b", furious: "#ff2a2a",
  fire: "#ff5e1a", love: "#ff5ca8", rich: "#3eff8b", ko: "#ff6699",
  cry: "#4ac3ff", sideeye: "#c99bff", glitch: "#00ffa6", surprised: "#ffe45e",
  cool: "#ffd84d", suspicious: "#a678ff", cheeky: "#ff9b42", dizzy: "#b67aff",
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

/** Draw the expressive face on the robot's glass, in screen coordinates. */
export function drawRobotEyes(ctx: CanvasRenderingContext2D, mood: RobotEyeMood, gaze: { x: number; y: number }, blink: boolean, time: number, intensity = 1) {
  const w = 256, h = 144;
  const color = COLORS[mood];
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#080d18";
  ctx.fillRect(0, 0, w, h);
  const glass = ctx.createLinearGradient(0, 0, w, h);
  glass.addColorStop(0, "#243247");
  glass.addColorStop(0.45, "#101725");
  glass.addColorStop(1, "#070b13");
  ctx.fillStyle = glass;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(gaze.x * 10, gaze.y * 6);
  ctx.translate(w / 2, h / 2);
  ctx.scale(1, intensity);
  ctx.translate(-w / 2, -h / 2);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 0; i < 2; i++) {
    const x = i ? 172 : 84, y = 67;
    const stroke = (points: [number, number][]) => {
      ctx.beginPath();
      points.forEach(([px, py], n) => n ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
      ctx.stroke();
    };
    ctx.lineWidth = 7;
    if (blink || mood === "sleepy" || (mood === "wink" && i === 1)) {
      ctx.beginPath(); ctx.moveTo(x - 18, y + 2); ctx.quadraticCurveTo(x, y - 9, x + 18, y + 2); ctx.stroke();
    } else if (mood === "love") {
      ctx.beginPath(); ctx.moveTo(x, y + 22);
      ctx.bezierCurveTo(x - 42, y - 2, x - 17, y - 30, x, y - 12);
      ctx.bezierCurveTo(x + 17, y - 30, x + 42, y - 2, x, y + 22); ctx.fill();
    } else if (mood === "cool") {
      ctx.beginPath();
      for (let n = 0; n < 10; n++) {
        const a = n * Math.PI / 5 - Math.PI / 2, r = n % 2 ? 10 : 24;
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (!n) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    } else if (mood === "rich") {
      ctx.font = "bold 48px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("$", x, y);
    } else if (mood === "ko") {
      stroke([[x - 15, y - 16], [x + 15, y + 16]]);
      stroke([[x + 15, y - 16], [x - 15, y + 16]]);
    } else if (mood === "dizzy") {
      ctx.beginPath();
      for (let n = 0; n <= 70; n++) {
        const a = n / 70 * Math.PI * 4 + time * 3, r = n / 70 * 22;
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (!n) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.lineWidth = 4; ctx.stroke();
    } else if (mood === "happy" || mood === "cheeky") {
      ctx.beginPath(); ctx.moveTo(x - 18, y + 9);
      ctx.quadraticCurveTo(x, y - 28, x + 18, y + 9); ctx.stroke();
    } else {
      const angry = mood === "angry" || mood === "furious" || mood === "fire";
      const sad = mood === "sad" || mood === "cry";
      const narrow = mood === "sideeye" || mood === "suspicious" || angry || sad;
      const xShift = mood === "sideeye" ? 8 : 0;
      const height = mood === "surprised" ? 54 : narrow ? 28 : 44;
      if (mood === "glitch") {
        ctx.fillStyle = "#ff2a6d"; ctx.fillRect(x - 19 + Math.sin(time * 18) * 3, y - 20, 32, 40);
        ctx.fillStyle = color;
      }
      ctx.save(); ctx.translate(x + xShift, y);
      if (angry || sad) ctx.rotate((i ? -1 : 1) * (angry ? 0.28 : -0.22));
      ctx.beginPath(); ctx.roundRect(-17, -height / 2, 34, height, 10); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = "#ffffff66";
      ctx.beginPath(); ctx.roundRect(-11, -height / 2 + 4, 10, 4, 2); ctx.fill();
      ctx.restore(); ctx.fillStyle = color;
      if (mood === "cry" || mood === "sad") {
        ctx.beginPath(); ctx.ellipse(x + 5, y + 23, 3, 6, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
  // The fine scanlines stay on the glass and move with the head.
  ctx.fillStyle = "rgba(0,0,0,.19)";
  for (let y = 1; y < h; y += 4) ctx.fillRect(0, y, w, 1);
}
