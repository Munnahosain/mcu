// The "are you sure?" card for System Care, drawn in the app's own style.
// It is a window of the main process: the web page cannot reach it or press its buttons.
const { BrowserWindow } = require("electron");

const ANSWER = "https://answer.invalid/";
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Only light/dark and the accent colour come from the page. Text and surfaces are fixed here,
// so the page can never make the question unreadable.
const SURFACES = {
  dark: { card: "#17181e", line: "rgba(255,255,255,.09)", text: "#f8fafc", soft: "#a3a8b5", well: "#202229", shade: "rgba(4,5,9,.62)" },
  light: { card: "#ffffff", line: "rgba(7,27,23,.11)", text: "#101a18", soft: "#5d6a68", well: "#f1f4f4", shade: "rgba(16,24,32,.34)" },
};

async function appTheme(parent) {
  const read = `({ light: document.documentElement.classList.contains("light"), accent: getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() })`;
  const found = await Promise.race([
    parent.webContents.executeJavaScript(read),
    new Promise((resolve) => setTimeout(resolve, 600)),
  ]).catch(() => null);
  const accent = /^#[0-9a-f]{3,8}$|^rgba?\([\d.,\s%]+\)$/i.test(found?.accent || "") ? found.accent : "#16c784";
  return { mode: found?.light ? "light" : "dark", accent };
}

function cardHtml({ mode, accent, title, note, rows = [], confirmLabel }) {
  const c = SURFACES[mode] || SURFACES.dark;
  const list = rows.map((row) => `<li><span class="name">${escapeHtml(row.name)}${row.tag ? `<em>${escapeHtml(row.tag)}</em>` : ""}</span><b>${escapeHtml(row.value || "")}</b></li>`).join("");
  return `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${escapeHtml(title)}</title>
<style>
*{box-sizing:border-box;margin:0;padding:0;user-select:none}
html,body{height:100%;overflow:hidden;background:transparent}
body{display:grid;place-items:center;background:${c.shade};font:14px/1.45 "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;color:${c.text};animation:fade .16s ease-out}
.card{width:min(420px,calc(100vw - 32px));max-height:calc(100vh - 32px);display:flex;flex-direction:column;background:${c.card};border:1px solid ${c.line};border-radius:20px;padding:22px;box-shadow:0 30px 80px rgba(0,0,0,.45);animation:rise .24s cubic-bezier(.2,.9,.3,1.15)}
h1{font-size:19px;font-weight:700;letter-spacing:-.01em}
p{margin-top:6px;color:${c.soft};font-size:13px}
ul{list-style:none;margin-top:16px;overflow:auto;min-height:0;background:${c.well};border-radius:12px;padding:2px 14px}
li{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 0;font-size:13px}
li+li{border-top:1px solid ${c.line}}
.name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
em{font-style:normal;color:${c.soft};font-size:11px;margin-left:8px}
b{font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}
.actions{display:flex;gap:10px;justify-content:flex-end;margin-top:20px}
a{min-width:104px;text-align:center;text-decoration:none;cursor:pointer;border-radius:11px;padding:9px 18px;font-weight:600;font-size:13px;border:1px solid ${c.line};color:${c.text};transition:filter .15s,background-color .15s}
a:hover{background:${c.well}}
a.go{background:${accent};border-color:${accent};color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.35)}
a.go:hover{filter:brightness(1.1)}
a:focus-visible{outline:2px solid ${accent};outline-offset:2px}
@keyframes fade{from{opacity:0}}
@keyframes rise{from{opacity:0;transform:translateY(12px) scale(.96)}}
</style>
<div class="card" role="alertdialog" aria-label="${escapeHtml(title)}">
<h1>${escapeHtml(title)}</h1>${note ? `<p>${escapeHtml(note)}</p>` : ""}${list ? `<ul>${list}</ul>` : ""}
<div class="actions"><a href="${ANSWER}cancel" autofocus>Cancel</a><a class="go" href="${ANSWER}ok">${escapeHtml(confirmLabel)}</a></div>
</div>`;
}

/** Resolves true only when the person presses the confirm button. */
async function askInAppStyle(parent, question) {
  const theme = await appTheme(parent);
  const card = new BrowserWindow({
    ...parent.getContentBounds(),
    parent,
    modal: true,
    show: false,
    frame: false,
    thickFrame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, javascript: false },
  });
  const follow = () => { if (!card.isDestroyed()) card.setBounds(parent.getContentBounds()); };
  const events = ["move", "resize"];
  for (const name of events) parent.on(name, follow);
  let answer = false;
  const answered = new Promise((resolve) => {
    card.on("closed", () => resolve(answer));
    // The buttons are links; the address is never opened, it only says which one was pressed.
    card.webContents.on("will-navigate", (event) => {
      event.preventDefault();
      answer = event.url === ANSWER + "ok";
      card.close();
    });
  });
  card.webContents.on("before-input-event", (event, input) => {
    if (input.key === "Escape") { event.preventDefault(); card.close(); }
  });
  try {
    await card.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(cardHtml({ ...theme, ...question }))}`);
    card.show();
    return await answered;
  } finally {
    for (const name of events) if (!parent.isDestroyed()) parent.removeListener(name, follow);
    if (!card.isDestroyed()) card.destroy();
  }
}

module.exports = { askInAppStyle, _test: { cardHtml } };
