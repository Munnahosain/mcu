// Cleaner preferences and cleanup history, kept in the app's user-data folder.
const fs = require("node:fs/promises");
const path = require("node:path");

const DEFAULTS = { askBeforeCleaning: true, largeMb: 500, background: "dots", scanOnStart: true };
const SIZES = [100, 250, 500, 1000];
const BACKGROUNDS = ["mist", "grid", "dots", "grain"];
const MAX_HISTORY = 100;
const MAX_EXCLUDED = 200;

function createStore(userDataPath) {
  const settingsFile = path.join(userDataPath, "cleaner-settings.json");
  const historyFile = path.join(userDataPath, "cleaner-history.json");

  const read = async (file, fallback) => {
    try { return JSON.parse(await fs.readFile(file, "utf8")); } catch { return fallback; }
  };
  const write = async (file, value) => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(`${file}.tmp`, JSON.stringify(value), "utf8");
    await fs.rename(`${file}.tmp`, file);
  };

  const settings = async () => {
    const saved = await read(settingsFile, {});
    return {
      askBeforeCleaning: saved.askBeforeCleaning !== false,
      scanOnStart: saved.scanOnStart !== false,
      largeMb: SIZES.includes(saved.largeMb) ? saved.largeMb : DEFAULTS.largeMb,
      background: BACKGROUNDS.includes(saved.background) ? saved.background : DEFAULTS.background,
      excluded: Array.isArray(saved.excluded) ? saved.excluded.filter((p) => typeof p === "string" && p) : [],
    };
  };
  const saveSettings = async (patch) => {
    const next = { ...(await settings()) };
    if (typeof patch?.askBeforeCleaning === "boolean") next.askBeforeCleaning = patch.askBeforeCleaning;
    if (typeof patch?.scanOnStart === "boolean") next.scanOnStart = patch.scanOnStart;
    if (SIZES.includes(patch?.largeMb)) next.largeMb = patch.largeMb;
    if (BACKGROUNDS.includes(patch?.background)) next.background = patch.background;
    await write(settingsFile, next);
    return next;
  };

  const setKept = async (change) => {
    const next = await settings();
    next.excluded = change(next.excluded).slice(-MAX_EXCLUDED);
    await write(settingsFile, next);
    return next;
  };
  const exclude = (target) => setKept((list) => [...list.filter((p) => p !== target), target]);
  const include = (target) => setKept((list) => list.filter((p) => p !== target));

  const history = async () => {
    const list = await read(historyFile, []);
    return Array.isArray(list) ? list : [];
  };
  const record = async (entry) => write(historyFile, [{ at: Date.now(), ...entry }, ...(await history())].slice(0, MAX_HISTORY));
  const clearHistory = async () => write(historyFile, []);

  return { settings, saveSettings, exclude, include, history, record, clearHistory };
}

module.exports = { createStore };
