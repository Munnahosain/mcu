"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AuthUser, ensureAccessToken, getAuthUser } from "@/lib/auth";
import { InspectorSection, StudioHud, StudioInspector, StudioTopbarBadge, StudioTopbarCenter } from "@/components/studio/StudioSlots";
import { applyThemePaletteToDocument, isThemePaletteId, THEME_PALETTES, ThemePaletteId } from "@/lib/theme-palettes";
import ThemedSelect from "@/components/ui/ThemedSelect";
import Switch from "@/components/ui/Switch";
import { playSound, setSoundOn, soundIsOn } from "@/lib/sounds";
import {
  ICON_SETS, STARTUP_OPTIONS, type IconSet, type ThemeMode,
  getIconSet, getStartupWorkspace, getThemeMode, isAutosaveEnabled, markSystemTheme,
  setAutosaveEnabled, setIconSet, setStartupWorkspace, syncSystemThemeValue, systemTheme,
} from "@/lib/studio-prefs";
import { AI_PROVIDERS, AI_DEFAULT_MODELS, AI_PROVIDER_NAMES } from "@/lib/ai-models";
import { StoredProviderKey, getActiveProvider, getProviderKeys, getProviderModels, syncProviderKeys, saveActiveProvider, saveProviderKeys, saveProviderModel, saveRemoteProviderKey, deleteRemoteProviderKey } from "@/lib/ai-settings";
import { CUSTOM_STUDIO_SHORTCUT_TARGETS, DEFAULT_STUDIO_SHORTCUTS, formatStudioShortcut, getCustomStudioShortcuts, getStudioShortcut, resetStudioShortcuts, saveCustomStudioShortcuts, setStudioShortcut, shortcutFromKeyboardEvent, STUDIO_SHORTCUTS, type CustomStudioShortcut, type StudioShortcut, type StudioShortcutId } from "@/lib/studio-shortcuts";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";

const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "0.1.13";

const PROVIDER_KEY_URLS: Record<string, string> = {
  Groq: "https://console.groq.com/keys",
  "Google Gemini": "https://aistudio.google.com/app/apikey",
  OpenAI: "https://platform.openai.com/api-keys",
  "Mistral AI": "https://console.mistral.ai/api-keys/",
  OpenRouter: "https://openrouter.ai/settings/keys",
};

export default function SettingsPage() {
  const [soundsEnabled, setSoundsEnabled] = useState(true);
  useEffect(() => {
    setSoundsEnabled(soundIsOn());
    const refresh = () => setSoundsEnabled(soundIsOn());
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  const [activeTab, setActiveTab] = useState<"general" | "keys" | "shortcuts">("general");
  const [credits, setCredits] = useState<{ remaining: number | null; total: number | null }>({ remaining: null, total: null });
  const [editing, setEditing] = useState<string | null>(null);
  const [account] = useState<AuthUser | null>(() => getAuthUser());

  // API Key Management State
  const [activeProvider, setActiveProvider] = useState(() => getActiveProvider());
  const [apiKeys, setApiKeys] = useState<StoredProviderKey[]>(() => {
    const provider = getActiveProvider();
    return getProviderKeys().filter((item) => item.provider === provider);
  });
  const [newApiKey, setNewApiKey] = useState("");
  const [saveError, setSaveError] = useState("");
  const [shortcuts, setShortcuts] = useState(DEFAULT_STUDIO_SHORTCUTS);
  const [customShortcuts, setCustomShortcuts] = useState<CustomStudioShortcut[]>([]);
  const [recordingShortcut, setRecordingShortcut] = useState<StudioShortcutId | "custom" | null>(null);
  const [isAddingCustomShortcut, setIsAddingCustomShortcut] = useState(false);
  const [customShortcutName, setCustomShortcutName] = useState("");
  const [customShortcutHref, setCustomShortcutHref] = useState<string>(CUSTOM_STUDIO_SHORTCUT_TARGETS[0].href);
  const [customShortcutDraft, setCustomShortcutDraft] = useState<StudioShortcut | null>(null);
  const [shortcutError, setShortcutError] = useState("");
  const [desktopUpdate, setDesktopUpdate] = useState<DesktopUpdateState | null>(null);
  const [isDesktopApp, setIsDesktopApp] = useState(false);

  useEffect(() => {
    const desktop = window.mcustockDesktop;
    if (!desktop?.isDesktop || !desktop.getUpdateState || !desktop.onUpdateState) return;
    let eventReceived = false;
    const unsubscribe = desktop.onUpdateState((next) => {
      eventReceived = true;
      setIsDesktopApp(true);
      setDesktopUpdate(next);
    });
    void desktop.getUpdateState().then((initial) => {
      if (!eventReceived) setDesktopUpdate(initial);
      setIsDesktopApp(true);
    }).catch(() => undefined);
    return unsubscribe;
  }, []);

  useEffect(() => {
    const refresh = () => setShortcuts({
      commandSearch: getStudioShortcut("commandSearch"),
      toggleChrome: getStudioShortcut("toggleChrome"),
      export: getStudioShortcut("export"),
    });
    refresh();
    setCustomShortcuts(getCustomStudioShortcuts());
    const refreshAll = () => {
      refresh();
      setCustomShortcuts(getCustomStudioShortcuts());
    };
    window.addEventListener("mcustock-shortcuts-changed", refreshAll);
    window.addEventListener("storage", refreshAll);
    return () => {
      window.removeEventListener("mcustock-shortcuts-changed", refreshAll);
      window.removeEventListener("storage", refreshAll);
    };
  }, []);

  const recordShortcut = (event: ReactKeyboardEvent<HTMLButtonElement>, id: StudioShortcutId | "custom") => {
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") {
      setRecordingShortcut(null);
      setShortcutError("");
      return;
    }
    const shortcut = shortcutFromKeyboardEvent(event.nativeEvent);
    if (!shortcut) return;
    const collision = STUDIO_SHORTCUTS.find(({ id: otherId }) => (id === "custom" || otherId !== id) &&
      shortcuts[otherId].key === shortcut.key && shortcuts[otherId].ctrl === shortcut.ctrl &&
      shortcuts[otherId].alt === shortcut.alt && shortcuts[otherId].shift === shortcut.shift)
      || customShortcuts.find(({ shortcut: assigned }) =>
        assigned.key === shortcut.key && assigned.ctrl === shortcut.ctrl &&
        assigned.alt === shortcut.alt && assigned.shift === shortcut.shift);
    if (collision) {
      setShortcutError(`That shortcut is already assigned to ${"label" in collision ? collision.label : collision.name}.`);
      return;
    }
    if (id === "custom") {
      setCustomShortcutDraft(shortcut);
      setRecordingShortcut(null);
      setShortcutError("");
      return;
    }
    setStudioShortcut(id, shortcut);
    setShortcuts((current) => ({ ...current, [id]: shortcut }));
    setRecordingShortcut(null);
    setShortcutError("");
  };

  const restoreDefaultShortcuts = () => {
    resetStudioShortcuts();
    setShortcuts(DEFAULT_STUDIO_SHORTCUTS);
    setCustomShortcuts([]);
    setRecordingShortcut(null);
    setIsAddingCustomShortcut(false);
    setShortcutError("");
  };

  const saveCustomShortcut = () => {
    const name = customShortcutName.trim();
    if (!name || !customShortcutDraft) {
      setShortcutError("Enter a name and record a key combination first.");
      return;
    }
    const shortcut: CustomStudioShortcut = {
      id: crypto.randomUUID(),
      name,
      href: customShortcutHref,
      shortcut: customShortcutDraft,
    };
    const next = [...customShortcuts, shortcut];
    saveCustomStudioShortcuts(next);
    setCustomShortcuts(next);
    setCustomShortcutName("");
    setCustomShortcutHref(CUSTOM_STUDIO_SHORTCUT_TARGETS[0].href);
    setCustomShortcutDraft(null);
    setIsAddingCustomShortcut(false);
    setShortcutError("");
  };

  const removeCustomShortcut = (id: string) => {
    const next = customShortcuts.filter((shortcut) => shortcut.id !== id);
    saveCustomStudioShortcuts(next);
    setCustomShortcuts(next);
  };

  useEffect(() => {
    let active = true;
    void syncProviderKeys().then((syncedKeys) => {
      if (!active) return;
      setApiKeys(syncedKeys.filter((item) => item.provider === activeProvider));
    });
    return () => { active = false; };
  }, [activeProvider]);
  
  // Model Selection State
  const [selectedModel, setSelectedModel] = useState(() => {
    const provider = getActiveProvider();
    return getProviderModels()[provider] || AI_DEFAULT_MODELS[provider];
  });
  
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await ensureAccessToken();
      const response = await fetch("/api/account/credits", { credentials: "include", headers: token ? { Authorization: `Bearer ${token}` } : undefined }).catch(() => null);
      const payload = response?.ok ? await response.json().catch(() => null) as { credits?: { remaining?: number; total?: number } } | null : null;
      if (!cancelled && payload) setCredits({ remaining: payload.credits?.remaining ?? null, total: payload.credits?.total ?? null });
    })();
    return () => { cancelled = true; };
  }, []);

  // Theme State
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    const savedTheme = localStorage.getItem('mcustock_theme') as "dark" | "light" | null;
    return savedTheme || (document.documentElement.classList.contains("light") ? "light" : "dark");
  });
  const [themePalette, setThemePalette] = useState<ThemePaletteId>(() => {
    if (typeof window === "undefined") return "obsidian";
    const savedPalette = localStorage.getItem(`mcustock_theme_palette_${theme}`) || localStorage.getItem("mcustock_theme_palette");
    return isThemePaletteId(savedPalette) ? savedPalette : "obsidian";
  });

  // Theme Switcher
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => (typeof window === "undefined" ? "dark" : getThemeMode()));
  const [iconSet, setIconSetState] = useState<IconSet>(() => (typeof window === "undefined" ? "two-tone" : getIconSet()));
  const [startup, setStartup] = useState(() => (typeof window === "undefined" ? "/dashboard" : getStartupWorkspace()));
  const [autosave, setAutosave] = useState(() => (typeof window === "undefined" ? true : isAutosaveEnabled()));
  const [diag, setDiag] = useState<{ online: boolean; webgpu: boolean } | null>(null);

  useEffect(() => {
    setDiag({ online: navigator.onLine, webgpu: "gpu" in navigator });
    const update = () => setDiag((prev) => (prev ? { ...prev, online: navigator.onLine } : prev));
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);


  const updateTheme = (mode: ThemeMode) => {
    const newTheme: "dark" | "light" = mode === "system" ? systemTheme() : mode;
    setThemeMode(mode);
    if (mode === "system") markSystemTheme(newTheme); else markSystemTheme(null);
    setTheme(newTheme);
    localStorage.setItem("mcustock_theme", newTheme);
    if (mode === "system") syncSystemThemeValue(newTheme);
    document.documentElement.classList.remove("dark", "light");
    document.documentElement.classList.add(newTheme);
    const savedPalette = localStorage.getItem(`mcustock_theme_palette_${newTheme}`) || localStorage.getItem("mcustock_theme_palette");
    const nextPalette = isThemePaletteId(savedPalette) ? savedPalette : "obsidian";
    setThemePalette(nextPalette);
    applyThemePaletteToDocument(nextPalette, newTheme);
    window.dispatchEvent(new Event("mcustock-theme-changed"));
  };

  useEffect(() => {
    if (themeMode !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => { updateTheme("system"); };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeMode]);

  const updateThemePalette = (palette: ThemePaletteId) => {
    setThemePalette(palette);
    localStorage.setItem(`mcustock_theme_palette_${theme}`, palette);
    localStorage.setItem("mcustock_theme_palette", palette);
    applyThemePaletteToDocument(palette, theme);
    window.dispatchEvent(new Event("mcustock-theme-changed"));
  };

  // Save keys
  const saveKeys = (keys: StoredProviderKey[]) => {
    setApiKeys(keys);
    const otherProviderKeys = getProviderKeys().filter((item) => item.provider !== activeProvider);
    saveProviderKeys([...otherProviderKeys, ...keys]);
  };

  const addKey = async () => {
    if (!newApiKey.trim() || apiKeys.some((item) => item.key === newApiKey.trim())) return;
    setSaveError("");
    const newKey: StoredProviderKey = { id: crypto.randomUUID(), key: newApiKey.trim(), provider: activeProvider, lastFour: newApiKey.trim().slice(-4) };
    const saved = await saveRemoteProviderKey(newKey);
    if ('error' in saved) {
      setSaveError(saved.error);
      return;
    }
    saveKeys([...apiKeys, saved.key]);
    setNewApiKey("");
  };

  const removeKey = (index: number) => {
    const removed = apiKeys[index];
    const updated = apiKeys.filter((_, i) => i !== index);
    saveKeys(updated);
    if (removed) void deleteRemoteProviderKey(removed.id);
  };

  const saveModel = (model: string) => {
    setSelectedModel(model);
    saveProviderModel(activeProvider, model);
  };

  const selectProvider = (provider: string) => {
    setActiveProvider(provider);
    setApiKeys(getProviderKeys().filter((item) => item.provider === provider));
    setSelectedModel(getProviderModels()[provider] || AI_DEFAULT_MODELS[provider]);
    saveActiveProvider(provider);
    setNewApiKey("");
    setSaveError("");
  };

  const resetDefaults = () => {
    updateThemePalette("obsidian");
  };

  const planName = account?.plan?.name || "Free plan";
  const creditText = credits.remaining === null ? "—" : credits.remaining.toLocaleString();
  const meter = credits.remaining !== null && credits.total ? Math.max(0, Math.min(100, (credits.remaining / credits.total) * 100)) : 0;
  const initials = (account?.name || account?.email || "MC").slice(0, 2).toUpperCase();
  const connectedCount = AI_PROVIDER_NAMES.filter((provider) => getProviderKeys().some((item) => item.provider === provider) || (provider === activeProvider && apiKeys.length > 0)).length;
  const tabs = [
    { id: "general", label: "General" },
    { id: "keys", label: "AI & Keys" },
    { id: "shortcuts", label: "Shortcuts" },
  ] as const;

  return (
    <div className="flex min-h-[calc(100dvh-var(--studio-chrome-top))] w-full flex-col bg-[var(--s-surface-lowest)]">
      <StudioTopbarBadge><span className="studio-chip">Preferences</span></StudioTopbarBadge>
      <StudioTopbarCenter>
        {tabs.map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} data-active={activeTab === tab.id} className="studio-hbtn" onClick={() => setActiveTab(tab.id)}>{tab.label}</button>
        ))}
      </StudioTopbarCenter>

      <StudioHud
        left={
          <>
            <span className="studio-hud-label">Workspace Settings</span>
            <span className="studio-chip tabular-nums text-[var(--s-on-surface)]">{planName} · {creditText} Credits</span>
          </>
        }
        right={<button type="button" className="studio-hbtn studio-hbtn-strong" onClick={resetDefaults}>Reset Defaults</button>}
      />

      <div className="flex-1 p-5">
        <div className="mx-auto max-w-4xl space-y-5">
          <section aria-label="Account profile" className="studio-panel flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--primary)] text-[13px] font-semibold text-[var(--s-on-accent)]">
                {initials}
                {account?.avatarUrl ? <Image src={account.avatarUrl} alt="" width={88} height={88} unoptimized className="absolute inset-0 h-full w-full object-cover" /> : null}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="studio-title truncate">{account?.name || "Signed-in account"}</h1>
                  <span className="studio-chip !border-[color-mix(in_srgb,var(--primary)_40%,transparent)] !bg-[color-mix(in_srgb,var(--primary)_15%,transparent)] !text-[var(--primary)]">{(account?.plan?.name || "Free").split(" ")[0].toUpperCase()}</span>
                </div>
                <p className="studio-mono truncate text-[12px] text-[var(--s-on-surface-variant)]">{account?.email || "Account details are loading"}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link href="/support" className="studio-hbtn studio-hbtn-strong !px-3 !py-1.5">Edit Profile</Link>
              <Link href="/dashboard/billing" className="studio-hbtn !px-3 !py-1.5 !border-[color-mix(in_srgb,var(--primary)_40%,transparent)] !text-[var(--primary)]">Manage Plan</Link>
            </div>
          </section>

          {activeTab === "general" && (
            <section aria-label="Appearance and workspace" className="studio-panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--s-outline-variant)] px-4 py-3">
                <h2 className="studio-title">Appearance &amp; Workspace</h2>
                <span className="studio-mono text-[12px] text-[var(--s-on-surface-variant)]">UI &amp; Layout</span>
              </div>
              <div className="divide-y divide-[var(--s-outline-variant)]">
                <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
                  <span className="studio-label !text-[var(--s-on-surface)]">Theme Mode</span>
                  <div role="tablist" aria-label="Theme mode" className="grid grid-cols-3 gap-1 rounded-[8px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] p-1">
                    {(["dark", "light", "system"] as const).map((mode) => (
                      <button key={mode} type="button" role="tab" aria-selected={themeMode === mode} onClick={() => updateTheme(mode)} className={`rounded-[6px] px-3 py-1 text-[12px] font-medium tracking-[0.3px] capitalize ${themeMode === mode ? "bg-[var(--s-surface-high)] text-[var(--s-on-surface)]" : "text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)]"}`} style={{ minHeight: 0, minWidth: 64 }}>{mode}</button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
                  <span className="studio-label !text-[var(--s-on-surface)]">Workspace Icon Set</span>
                  <div role="tablist" aria-label="Workspace icon set" className="grid grid-cols-4 gap-1 rounded-[8px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] p-1">
                    {ICON_SETS.map((item) => (
                      <button key={item.id} type="button" role="tab" aria-selected={iconSet === item.id} onClick={() => { setIconSetState(item.id); setIconSet(item.id); }} className={`rounded-[6px] px-3 py-1 text-[12px] font-medium tracking-[0.3px] ${iconSet === item.id ? "bg-[var(--s-surface-high)] text-[var(--s-on-surface)]" : "text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)]"}`} style={{ minHeight: 0 }}>{item.label}</button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
                  <span className="studio-label !text-[var(--s-on-surface)]">Startup Workspace</span>
                  <ThemedSelect value={startup} onChange={(value) => { setStartup(value); setStartupWorkspace(value); }} ariaLabel="Startup workspace" className="w-48" portalMenu options={STARTUP_OPTIONS} />
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                  <div>
                    <span className="studio-label block !text-[var(--s-on-surface)]">Auto-save Tool Presets</span>
                    <span className="text-[13px] text-[var(--s-on-surface-variant)]">Bento, Typebox and Trading restore their last settings when opened.</span>
                  </div>
                  <Switch label="Auto-save tool presets" checked={autosave} onChange={(on) => { setAutosave(on); setAutosaveEnabled(on); }} />
                </div>
                <div className="space-y-2.5 px-4 py-3.5">
                  <div className="flex items-center justify-between">
                    <span className="studio-label !text-[var(--s-on-surface)]">Studio Theme</span>
                    <span className="studio-mono text-[12px] capitalize text-[var(--primary)]">{themePalette} · {theme}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Studio theme preset">
                    {THEME_PALETTES.map((palette) => (
                      <button key={palette.id} type="button" role="radio" aria-checked={themePalette === palette.id} onClick={() => updateThemePalette(palette.id)} className={`rounded-[8px] border p-2.5 text-left transition-colors ${themePalette === palette.id ? "border-[var(--primary)] bg-[var(--s-surface-high)]" : "border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)]"}`} style={{ minHeight: 0 }}>
                        <span className="mb-1.5 flex items-center gap-1.5" aria-hidden="true">
                          <span className="h-3 w-3 rounded-full border border-[var(--s-outline-variant)]" style={{ background: "var(--s-surface)" }} />
                          <span className="h-3 w-3 rounded-full" style={{ background: palette.swatch }} />
                        </span>
                        <span className="block text-[12px] font-medium tracking-[0.3px] text-[var(--s-on-surface)]">{palette.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                  <div>
                    <span className="studio-label block !text-[var(--s-on-surface)]">Interface sounds</span>
                    <span className="text-[13px] text-[var(--s-on-surface-variant)]">Play a quiet sound when navigating the workspace.</span>
                  </div>
                  <Switch label="Interface sounds" checked={soundsEnabled} onChange={(on) => { setSoundOn(on); setSoundsEnabled(on); if (on) playSound("ui"); }} />
                </div>
              </div>
            </section>
          )}

          {activeTab === "keys" && (
            <section aria-label="AI providers and API keys" className="studio-panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--s-outline-variant)] px-4 py-3">
                <h2 className="studio-title">AI Providers &amp; API Keys</h2>
                <span className="studio-mono text-[12px] text-[var(--primary)]">{connectedCount} Connected</span>
              </div>
              <div className="divide-y divide-[var(--s-outline-variant)]">
                {AI_PROVIDER_NAMES.map((provider) => {
                  const isActive = provider === activeProvider;
                  const keys = isActive ? apiKeys : getProviderKeys().filter((item) => item.provider === provider);
                  const first = keys[0];
                  const preview = first ? `${first.key ? first.key.slice(0, 3) : ""}••••••••${first.lastFour || first.key?.slice(-4) || ""}` : "Not set";
                  const open = editing === provider;
                  return (
                    <div key={provider} className="space-y-3 px-4 py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="studio-label !w-24 !text-[var(--s-on-surface)]">{provider}</span>
                          <span className="studio-mono text-[12px] tabular-nums text-[var(--s-on-surface-variant)]">{preview}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2.5">
                          {isActive ? <span className="studio-chip">Active</span> : null}
                          <span className={`studio-chip ${keys.length ? "!border-[color-mix(in_srgb,var(--primary)_30%,transparent)] !bg-[color-mix(in_srgb,var(--primary)_15%,transparent)] !text-[var(--primary)]" : ""}`}>{keys.length ? `${keys.length} Connected` : "Not connected"}</span>
                          <button type="button" className="studio-hbtn studio-hbtn-strong" onClick={() => { if (open) { setEditing(null); } else { selectProvider(provider); setEditing(provider); } }}>{open ? "Close" : "Edit"}</button>
                        </div>
                      </div>
                      {open && (
                        <div className="space-y-3 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <input type="password" placeholder={`Enter ${provider} API key...`} aria-label={`${provider} API key`} value={newApiKey} onChange={(e) => setNewApiKey(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void addKey()} className="min-w-48 flex-1 rounded-[8px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] px-2.5 py-1.5 text-[12px] text-[var(--s-on-surface)] outline-none focus:border-[var(--primary)]" style={{ fontFamily: "var(--font-mono-studio)" }} />
                            <button type="button" onClick={() => void addKey()} className="studio-btn-primary !px-3 !py-1.5">Save</button>
                            <button type="button" onClick={() => { setEditing(null); setNewApiKey(""); }} className="studio-hbtn">Cancel</button>
                          </div>
                          {saveError ? <p className="text-[12px] text-[var(--s-error,#ef4444)]">{saveError}</p> : null}
                          {keys.length > 0 && (
                            <ul className="space-y-1.5">
                              {keys.map((k, i) => (
                                <li key={k.id || i} className="flex items-center justify-between rounded-[8px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-2.5 py-1.5">
                                  <span className="studio-mono text-[12px] text-[var(--s-on-surface-variant)]">{k.key ? `${k.key.slice(0, 6)}••••••••${k.key.slice(-4)}` : `••••••••${k.lastFour || ""}`}</span>
                                  <button type="button" onClick={() => removeKey(i)} aria-label={`Remove ${provider} API key ending ${k.lastFour || k.key?.slice(-4) || "unknown"}`} className="studio-hbtn">Remove</button>
                                </li>
                              ))}
                            </ul>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <label className="studio-label" htmlFor="provider-model">{provider} Model</label>
                            <select id="provider-model" value={selectedModel} onChange={(e) => saveModel(e.target.value)} className="min-w-56 rounded-[8px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-2.5 py-1.5 text-[12px] text-[var(--s-on-surface)] outline-none focus:border-[var(--primary)]">
                              {(AI_PROVIDERS[provider] || []).map((model) => <option key={model.id} value={model.id}>{model.label}{model.badge ? ` - ${model.badge}` : ""}</option>)}
                            </select>
                          </div>
                          {PROVIDER_KEY_URLS[provider] ? <a href={PROVIDER_KEY_URLS[provider]} target="_blank" rel="noreferrer" className="studio-hud-label !text-[var(--primary)] hover:underline">Get a {provider} key →</a> : null}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {activeTab === "general" && (
            <section aria-label="Diagnostics" className="studio-panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--s-outline-variant)] px-4 py-3">
                <h2 className="studio-title">Diagnostics</h2>
                <span className="studio-mono text-[12px] text-[var(--s-on-surface-variant)]">System</span>
              </div>
              <div className="divide-y divide-[var(--s-outline-variant)]">
                <div className="flex items-center justify-between px-4 py-3.5"><span className="studio-label !text-[var(--s-on-surface)]">Cloud Engine</span><span className="studio-mono text-[12px] text-[var(--primary)]">{diag ? (diag.online ? "Online" : "Offline") : "Checking"}</span></div>
                <div className="flex items-center justify-between px-4 py-3.5"><span className="studio-label !text-[var(--s-on-surface)]">WebGPU</span><span className="studio-mono text-[12px] text-[var(--primary)]">{diag ? (diag.webgpu ? "Supported" : "Not available") : "Checking"}</span></div>
                <div className="flex items-center justify-between px-4 py-3.5"><span className="studio-label !text-[var(--s-on-surface)]">App Version</span><span className="studio-mono text-[12px] text-[var(--s-on-surface)]">v{desktopUpdate?.currentVersion || APP_VERSION}</span></div>
                <div className="space-y-3 px-4 py-3.5">
                  <div>
                    <div className="studio-label !text-[var(--s-on-surface)]">Latest version</div>
                    <p className="mt-1 text-[13px] text-[var(--s-on-surface-variant)]">Check, download, and install updates here without leaving the app.</p>
                  </div>
                  {isDesktopApp ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p aria-live="polite" className={`text-[13px] ${desktopUpdate?.status === "error" ? "text-red-600" : desktopUpdate?.status === "not-available" ? "text-emerald-700 dark:text-emerald-300" : "text-[var(--s-on-surface-variant)]"}`}>
                          {desktopUpdate?.status === "checking" ? "Checking GitHub releases…" :
                            desktopUpdate?.status === "available" ? `Version ${desktopUpdate.version} is available.` :
                            desktopUpdate?.status === "downloading" ? `Downloading update… ${desktopUpdate.percent}%` :
                            desktopUpdate?.status === "downloaded" ? `Version ${desktopUpdate.version} is downloaded and ready.` :
                            desktopUpdate?.status === "installing" ? "Restarting to install the update…" :
                            desktopUpdate?.status === "not-available" ? "You are up to date." :
                            desktopUpdate?.status === "unsupported" ? "In-app updates are available in the installed app." :
                            desktopUpdate?.status === "error" ? desktopUpdate.error || "Could not check for updates." :
                            "Check whether a new version is available."}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {desktopUpdate?.status === "available" && <button type="button" className="studio-btn-primary !px-3 !py-1.5" onClick={() => void window.mcustockDesktop?.downloadUpdate?.()}>Download update</button>}
                          {desktopUpdate?.status === "downloaded" && <button type="button" className="studio-btn-primary !px-3 !py-1.5" onClick={() => void window.mcustockDesktop?.installUpdate?.()}>Restart &amp; install</button>}
                          <button type="button" className="studio-hbtn" disabled={desktopUpdate?.status === "checking" || desktopUpdate?.status === "downloading" || desktopUpdate?.status === "downloaded" || desktopUpdate?.status === "installing"} onClick={() => void window.mcustockDesktop?.checkForUpdates?.()}>
                            {desktopUpdate?.status === "checking" ? "Checking…" : "Check for updates"}
                          </button>
                        </div>
                      </div>
                      {desktopUpdate?.status === "downloading" && (
                        <div className="space-y-1.5" aria-label={`Update download progress ${desktopUpdate.percent}%`}>
                          <div className="h-2 overflow-hidden rounded-full bg-[var(--s-surface-container)]"><div className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-300" style={{ width: `${desktopUpdate.percent}%` }} /></div>
                          <div className="text-right font-mono text-[12px] text-[var(--s-on-surface-variant)]">{desktopUpdate.percent}%</div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <Link href="/download" className="studio-btn-primary inline-flex !px-3 !py-1.5">Open download page</Link>
                  )}
                </div>
              </div>
            </section>
          )}

          {activeTab === "shortcuts" && (
            <section aria-label="Keyboard shortcuts" className="studio-panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--s-outline-variant)] px-4 py-3"><h2 className="studio-title">Shortcuts</h2><button type="button" className="studio-hbtn" onClick={restoreDefaultShortcuts}>Reset</button></div>
              {STUDIO_SHORTCUTS.map(({ id, label }) => (
                <div key={id} className="flex items-center justify-between gap-3 border-b border-[var(--s-outline-variant)] px-4 py-3.5 last:border-b-0">
                  <span className="studio-label !text-[var(--s-on-surface)]">{label}</span>
                  <button type="button" className={recordingShortcut === id ? "studio-btn-primary !px-3 !py-1.5" : "studio-hbtn"}
                    aria-label={`${label}: ${recordingShortcut === id ? "press a shortcut" : formatStudioShortcut(shortcuts[id])}`}
                    onClick={() => { setRecordingShortcut(id); setShortcutError(""); }}
                    onKeyDown={(event) => { if (recordingShortcut === id) recordShortcut(event, id); }}>
                    {recordingShortcut === id ? "Press shortcut…" : formatStudioShortcut(shortcuts[id])}
                  </button>
                </div>
              ))}
              {customShortcuts.map((shortcut) => (
                <div key={shortcut.id} className="flex items-center justify-between gap-3 border-b border-[var(--s-outline-variant)] px-4 py-3.5 last:border-b-0">
                  <div className="min-w-0">
                    <span className="studio-label !text-[var(--s-on-surface)]">{shortcut.name}</span>
                    <span className="ml-2 text-xs text-[var(--s-on-surface-variant)]">{CUSTOM_STUDIO_SHORTCUT_TARGETS.find((item) => item.href === shortcut.href)?.label}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <kbd className="studio-kbd">{formatStudioShortcut(shortcut.shortcut)}</kbd>
                    <button type="button" className="studio-hbtn" aria-label={`Remove ${shortcut.name} shortcut`} onClick={() => removeCustomShortcut(shortcut.id)}>Remove</button>
                  </div>
                </div>
              ))}
              {isAddingCustomShortcut ? (
                <div className="space-y-3 border-t border-[var(--s-outline-variant)] p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1.5">
                      <span className="studio-hud-label">Shortcut name</span>
                      <input value={customShortcutName} onChange={(event) => setCustomShortcutName(event.target.value)} maxLength={40} placeholder="e.g. Open Events" className="w-full rounded-[8px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] px-3 py-2 text-sm text-[var(--s-on-surface)] outline-none focus:border-[var(--primary)]" />
                    </label>
                    <label className="space-y-1.5">
                      <span className="studio-hud-label">Open page</span>
                      <select value={customShortcutHref} onChange={(event) => setCustomShortcutHref(event.target.value)} className="w-full rounded-[8px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] px-3 py-2 text-sm text-[var(--s-on-surface)] outline-none focus:border-[var(--primary)]">
                        {CUSTOM_STUDIO_SHORTCUT_TARGETS.map((target) => <option key={target.href} value={target.href}>{target.label}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className={recordingShortcut === "custom" ? "studio-btn-primary !px-3 !py-1.5" : "studio-hbtn"}
                      onClick={() => { setRecordingShortcut("custom"); setShortcutError(""); }}
                      onKeyDown={(event) => { if (recordingShortcut === "custom") recordShortcut(event, "custom"); }}>
                      {recordingShortcut === "custom" ? "Press shortcut…" : customShortcutDraft ? formatStudioShortcut(customShortcutDraft) : "Record shortcut"}
                    </button>
                    <button type="button" className="studio-btn-primary !px-3 !py-1.5" onClick={saveCustomShortcut} disabled={!customShortcutName.trim() || !customShortcutDraft}>Add shortcut</button>
                    <button type="button" className="studio-hbtn" onClick={() => { setIsAddingCustomShortcut(false); setRecordingShortcut(null); setCustomShortcutDraft(null); setShortcutError(""); }}>Cancel</button>
                  </div>
                </div>
              ) : (
                <div className="border-t border-[var(--s-outline-variant)] px-4 py-3">
                  <button type="button" className="studio-btn-primary !px-3 !py-1.5" onClick={() => { setIsAddingCustomShortcut(true); setShortcutError(""); }}>+ Add shortcut</button>
                </div>
              )}
              {shortcutError && <p role="alert" className="px-4 py-2 text-xs text-red-500">{shortcutError}</p>}
              <p className="px-4 py-2 text-[13px] text-[var(--s-on-surface-variant)]">Select a shortcut, then press a key combination. Press Esc to cancel.</p>
            </section>
          )}
        </div>
      </div>

      <StudioInspector chip="Settings">
        <InspectorSection title="Active Plan" aside={planName.toUpperCase()}>
          <div className="studio-well space-y-2">
            <div className="flex items-center justify-between">
              <span className="studio-hud-label">Monthly Credits</span>
              <span className="studio-mono text-[12px] tabular-nums text-[var(--s-on-surface)]">{creditText}{credits.total ? ` / ${credits.total.toLocaleString()}` : ""}</span>
            </div>
            <div className="studio-meter"><span style={{ width: `${meter}%` }} /></div>
          </div>
        </InspectorSection>
        <InspectorSection title="Shortcuts">
          <div className="studio-row-btn"><span>Command Search</span><kbd className="studio-kbd">{formatStudioShortcut(shortcuts.commandSearch)}</kbd></div>
          <div className="studio-row-btn"><span>Toggle Chrome</span><kbd className="studio-kbd">{formatStudioShortcut(shortcuts.toggleChrome)}</kbd></div>
          <div className="studio-row-btn"><span>Export</span><kbd className="studio-kbd">{formatStudioShortcut(shortcuts.export)}</kbd></div>
        </InspectorSection>
      </StudioInspector>
    </div>
  );
}
