// How the rest of the app talks to the little robot in the profile card.
export type RobotMood = "cheer" | "sad" | "like";
export type RobotFiles = "background" | "metadata" | "board";

const MOOD = "mcustock-robot";
const FILES = "mcustock-robot-files";
let jobs = 0;
const waiting: Partial<Record<RobotFiles, File[]>> = {};

export const robotIsBusy = () => jobs > 0;

const SAY = "mcustock-robot-say";

/** Put a short line in the robot's bubble. */
export function robotSay(text: string) {
  window.dispatchEvent(new CustomEvent(SAY, { detail: text }));
}

export function onRobotSay(listener: (text: string) => void) {
  const handle = (event: Event) => listener((event as CustomEvent<string>).detail);
  window.addEventListener(SAY, handle);
  return () => window.removeEventListener(SAY, handle);
}

export function robotReact(mood: RobotMood) {
  window.dispatchEvent(new CustomEvent(MOOD, { detail: { mood } }));
}

/** Call when a long job starts; the returned function ends it and says how it went. */
export function robotJob(): (ok?: boolean) => void {
  jobs += 1;
  window.dispatchEvent(new CustomEvent(MOOD, { detail: {} }));
  let ended = false;
  return (ok) => {
    if (ended) return;
    ended = true;
    jobs -= 1;
    // Left out when the job was called off: nothing to cheer or be sad about.
    if (ok !== undefined) robotReact(ok ? "cheer" : "sad");
  };
}

export function onRobotMood(listener: (mood?: RobotMood) => void) {
  const handle = (event: Event) => listener((event as CustomEvent<{ mood?: RobotMood }>).detail.mood);
  window.addEventListener(MOOD, handle);
  return () => window.removeEventListener(MOOD, handle);
}

/** Files dropped on the robot wait here until the chosen tool picks them up. */
export function handToTool(tool: RobotFiles, files: File[]) {
  waiting[tool] = [...(waiting[tool] ?? []), ...files];
  window.dispatchEvent(new Event(FILES));
}

/** For a tool: `take` receives waiting files now and whenever more arrive. */
export function watchRobotFiles(tool: RobotFiles, take: (files: File[]) => void) {
  const collect = () => {
    const files = waiting[tool];
    if (!files?.length) return;
    delete waiting[tool];
    take(files);
  };
  collect();
  window.addEventListener(FILES, collect);
  return () => window.removeEventListener(FILES, collect);
}
