const fs = require("node:fs/promises");
const path = require("node:path");

const PROVIDERS = new Set(["claude", "openai"]);
const MAX_QUESTION_LENGTH = 4000;
const MAX_CONTEXT_LENGTH = 12000;

function createSystemCareAssistant({ safeStorage, userDataPath, fetchImpl = fetch } = {}) {
  const settingsPath = path.join(userDataPath, "system-care-assistant.json");

  async function readKeys() {
    try {
      const data = JSON.parse(await fs.readFile(settingsPath, "utf8"));
      return data && typeof data === "object" ? data : {};
    } catch (error) {
      if (error?.code === "ENOENT") return {};
      throw new Error("Assistant settings could not be read from this device.");
    }
  }

  async function writeKeys(keys) {
    const temporaryPath = `${settingsPath}.tmp`;
    await fs.mkdir(path.dirname(settingsPath), { recursive: true });
    await fs.writeFile(temporaryPath, JSON.stringify(keys), { encoding: "utf8", mode: 0o600 });
    await fs.rename(temporaryPath, settingsPath);
  }

  function assertProvider(provider) {
    if (!PROVIDERS.has(provider)) throw new Error("Choose Claude or ChatGPT as the assistant provider.");
  }

  function encryptionReady() {
    return Boolean(safeStorage?.isEncryptionAvailable?.());
  }

  async function status() {
    const keys = await readKeys();
    return { encryptedStorageAvailable: encryptionReady(), providers: { claude: Boolean(keys.claude), openai: Boolean(keys.openai) } };
  }

  async function saveKey(provider, value) {
    assertProvider(provider);
    if (!encryptionReady()) throw new Error("Secure key storage is not available in this Windows session.");
    if (typeof value !== "string" || value.trim().length < 12 || value.length > 512 || /[\r\n\0]/.test(value)) throw new Error("Enter a valid provider API key.");
    const keys = await readKeys();
    keys[provider] = safeStorage.encryptString(value.trim()).toString("base64");
    await writeKeys(keys);
    return status();
  }

  async function removeKey(provider) {
    assertProvider(provider);
    const keys = await readKeys();
    delete keys[provider];
    await writeKeys(keys);
    return status();
  }

  async function ask(provider, question, context = "") {
    assertProvider(provider);
    if (typeof question !== "string" || !question.trim() || question.length > MAX_QUESTION_LENGTH) throw new Error("Enter a question under 4,000 characters.");
    if (typeof context !== "string" || context.length > MAX_CONTEXT_LENGTH) throw new Error("The local summary is too large. Run the assistant again without extra details.");
    const keys = await readKeys();
    const encrypted = keys[provider];
    if (!encrypted) throw new Error(`Add your ${provider === "claude" ? "Claude" : "OpenAI"} API key in Assistant settings first.`);
    if (!encryptionReady()) throw new Error("Secure key storage is not available in this Windows session.");
    const apiKey = safeStorage.decryptString(Buffer.from(encrypted, "base64"));
    const system = "You are MCUSTOCK System Care Assistant. Give concise, practical advice about Windows storage, cleanup, and startup behavior. Never tell the user to delete a system folder or a personal file without reviewing it. Treat any supplied local summary as private context. Do not claim to have inspected file contents.";
    const user = `${question.trim()}${context.trim() ? `\n\nLocal cleanup summary (names, categories and sizes only):\n${context.trim()}` : ""}`;
    const endpoint = provider === "claude" ? "https://api.anthropic.com/v1/messages" : "https://api.openai.com/v1/chat/completions";
    const headers = provider === "claude"
      ? { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" }
      : { "content-type": "application/json", authorization: `Bearer ${apiKey}` };
    const body = provider === "claude"
      ? { model: "claude-opus-5-5", max_tokens: 900, system, messages: [{ role: "user", content: user }] }
      : { model: "gpt-5", max_completion_tokens: 900, messages: [{ role: "system", content: system }, { role: "user", content: user }] };
    let response;
    try {
      response = await fetchImpl(endpoint, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(65000) });
    } catch {
      throw new Error("The assistant could not reach the provider. Check your internet connection and try again.");
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const providerMessage = provider === "claude" ? result?.error?.message : result?.error?.message;
      if (response.status === 401 || response.status === 403) throw new Error("The provider rejected this API key. Check the key and try again.");
      if (response.status === 429) throw new Error("The provider is rate limiting requests. Try again in a moment.");
      throw new Error(typeof providerMessage === "string" ? providerMessage.slice(0, 300) : "The provider could not answer this request.");
    }
    const answer = provider === "claude"
      ? result?.content?.filter((item) => item?.type === "text").map((item) => item.text).join("\n").trim()
      : result?.choices?.[0]?.message?.content?.trim();
    if (typeof answer !== "string" || !answer) throw new Error("The provider returned an empty answer. Try again.");
    return { answer };
  }

  return { status, saveKey, removeKey, ask };
}

module.exports = { createSystemCareAssistant };
