const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

function createHistoryStore(filePath, fsApi = fs) {
  let queue = Promise.resolve();
  async function read() {
    try {
      const value = JSON.parse(await fsApi.readFile(filePath, "utf8"));
      return Array.isArray(value) ? value : [];
    } catch { return []; }
  }
  function record(event) {
    const write = async () => {
      const history = await read();
      const safeEvent = {
        id: crypto.randomUUID(), at: Date.now(), action: String(event.action || "System Care action"),
        summary: String(event.summary || ""), bytes: Number(event.bytes || 0),
        items: Array.isArray(event.items) ? event.items.slice(0, 500).map((item) => ({ name: String(item.name || ""), status: String(item.status || ""), reason: String(item.reason || "") })) : [],
      };
      await fsApi.mkdir(path.dirname(filePath), { recursive: true });
      await fsApi.writeFile(filePath, JSON.stringify([safeEvent, ...history].slice(0, 250), null, 2), { mode: 0o600 });
    };
    queue = queue.then(write, write);
    return queue;
  }
  async function list() { await queue; return (await read()).slice(0, 100); }
  return { record, list };
}

module.exports = { createHistoryStore };
