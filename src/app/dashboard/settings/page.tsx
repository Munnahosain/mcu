"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import { User, Key, Moon, Shield, ExternalLink, Plus, X, ArrowRight, CheckCircle2 } from "@/components/ui/icon-compat";
import { AuthUser, getAuthUser } from "@/lib/auth";
import { applyThemePaletteToDocument, isThemePaletteId, THEME_PALETTES, ThemePaletteId } from "@/lib/theme-palettes";
import { AI_PROVIDERS, AI_DEFAULT_MODELS, AI_PROVIDER_NAMES } from "@/lib/ai-models";
import { StoredProviderKey, getActiveProvider, getProviderKeys, getProviderModels, syncProviderKeys, saveActiveProvider, saveProviderKeys, saveProviderModel, saveRemoteProviderKey, deleteRemoteProviderKey } from "@/lib/ai-settings";
import Icon from "@/components/ui/Icon";

const PROVIDER_KEY_URLS: Record<string, string> = {
  Groq: "https://console.groq.com/keys",
  "Google Gemini": "https://aistudio.google.com/app/apikey",
  OpenAI: "https://platform.openai.com/api-keys",
  "Mistral AI": "https://console.mistral.ai/api-keys/",
  OpenRouter: "https://openrouter.ai/settings/keys",
};

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState("api");
  const [account] = useState<AuthUser | null>(() => getAuthUser());

  // API Key Management State
  const [activeProvider, setActiveProvider] = useState(() => getActiveProvider());
  const [apiKeys, setApiKeys] = useState<StoredProviderKey[]>(() => {
    const provider = getActiveProvider();
    return getProviderKeys().filter((item) => item.provider === provider);
  });
  const [newApiKey, setNewApiKey] = useState("");
  const [saveError, setSaveError] = useState("");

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
  
  // Theme State
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    const savedTheme = localStorage.getItem('mcustock_theme') as "dark" | "light" | null;
    return savedTheme || (document.documentElement.classList.contains("light") ? "light" : "dark");
  });
  const [themePalette, setThemePalette] = useState<ThemePaletteId>(() => {
    if (typeof window === "undefined") return "emerald";
    const savedPalette = localStorage.getItem(`mcustock_theme_palette_${theme}`) || localStorage.getItem("mcustock_theme_palette");
    return isThemePaletteId(savedPalette) ? savedPalette : "emerald";
  });

  // Theme Switcher
  const updateTheme = (newTheme: "dark" | "light") => {
    setTheme(newTheme);
    localStorage.setItem("mcustock_theme", newTheme);
    document.documentElement.classList.remove("dark", "light");
    document.documentElement.classList.add(newTheme);
    const savedPalette = localStorage.getItem(`mcustock_theme_palette_${newTheme}`) || localStorage.getItem("mcustock_theme_palette");
    const nextPalette = isThemePaletteId(savedPalette) ? savedPalette : "emerald";
    setThemePalette(nextPalette);
    applyThemePaletteToDocument(nextPalette, newTheme);
    window.dispatchEvent(new Event("mcustock-theme-changed"));
  };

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

  // Save Model
  const saveModel = (model: string) => {
    setSelectedModel(model);
    saveProviderModel(activeProvider, model);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">Workspace preferences</p>
          <h2 className="mt-1 text-3xl font-bold tracking-tight">Settings</h2>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/[0.06] px-3 py-2 text-xs font-semibold text-primary">
          <CheckCircle2 className="h-4 w-4" fill="currentColor" fillOpacity={0.85} strokeWidth={1.7} />
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-4 mt-4">
        
        {/* Settings Nav */}
        <aside className="grid w-full shrink-0 grid-cols-2 gap-1 md:flex md:w-56 md:flex-col md:space-y-1">
           {[
             { id: "account", label: "Account Profile", icon: <Icon name="user" palette="blue" className="h-4 w-4" /> },
             { id: "api", label: "API Keys", icon: <Icon name="key" palette="yellow" className="h-4 w-4" /> },
             { id: "appearance", label: "Appearance", icon: <Icon name="moon" palette="purple" className="h-4 w-4" /> },
             { id: "billing", label: "Billing & Plan", icon: <Icon name="shield" palette="green" className="h-4 w-4" /> },
            ].map(tab => {
              const isActive = activeTab === tab.id;
              return (
                <button 
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors duration-200 ${
                    isActive ? "text-primary font-semibold" : "text-foreground/60 hover:text-primary hover:bg-primary/5"
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeSettingsTabPill"
                      className="absolute inset-0 rounded-xl bg-primary/15 border border-primary/40 shadow-[0_0_12px_rgba(22,199,132,0.12)] -z-0"
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-3">
                    {tab.icon} {tab.label}
                  </span>
                </button>
              );
            })}
        </aside>

        {/* Settings Content */}
        <div className="flex-1 glass-card p-4 md:p-5 min-h-[min(68vh,500px)]">
           {activeTab === "account" && (
             <div className="space-y-6 max-w-xl">
               <div>
                 <h3 className="text-lg font-semibold mb-1">Account profile</h3>
                 <p className="text-sm text-foreground/55">Your signed-in identity and workspace plan.</p>
               </div>
               <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-foreground/10 bg-foreground/[0.025] p-5">
                 <div className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-[#27e39a] text-xl font-black text-[#071b17]">
                   {(account?.name || account?.email || "MC").slice(0, 2).toUpperCase()}
                   {account?.avatarUrl ? <Image src={account.avatarUrl} alt="" width={128} height={128} unoptimized className="absolute inset-0 h-full w-full object-cover" /> : null}
                 </div>
                 <div className="min-w-0 flex-1">
                   <p className="truncate text-base font-bold">{account?.name || "Signed-in account"}</p>
                   <p className="mt-1 truncate text-sm text-foreground/55">{account?.email || "Account details are loading"}</p>
                 </div>
                 <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-primary">Active account</span>
               </div>
               <div className="grid gap-3 sm:grid-cols-2">
                 <div className="rounded-2xl border border-foreground/10 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-foreground/45">Access</p><p className="mt-2 text-sm font-semibold capitalize">{(account?.role || "user").replaceAll("_", " ")}</p></div>
                 <div className="rounded-2xl border border-foreground/10 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-foreground/45">Current plan</p><p className="mt-2 text-sm font-semibold">{account?.plan?.name || "Free plan"}</p></div>
               </div>
               <Link href="/support" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">Need to update account details? Contact support <ArrowRight className="h-4 w-4" /></Link>
             </div>
           )}

           {activeTab === "api" && (
             <div className="space-y-6 max-w-xl">
               <div>
                 <h3 className="text-lg font-semibold mb-1">{activeProvider} API Configuration</h3>
                 <p className="text-sm text-foreground/55">Manage the active provider, API keys, and model for AI generation.</p>
               </div>

               <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-3">
                 <label className="text-sm font-semibold text-foreground">Active AI Provider</label>
                 <select
                   value={activeProvider}
                   onChange={(e) => {
                     const provider = e.target.value;
                     setActiveProvider(provider);
                     setApiKeys(getProviderKeys().filter((item) => item.provider === provider));
                     setSelectedModel(getProviderModels()[provider] || AI_DEFAULT_MODELS[provider]);
                     saveActiveProvider(provider);
                   }}
                   className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-4 py-3 text-sm text-foreground outline-none focus:border-primary"
                 >
                   {AI_PROVIDER_NAMES.map((provider) => <option key={provider} value={provider}>{provider}</option>)}
                 </select>
               </div>
               
               {/* Vision Model Selection */}
               <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="text-sm font-semibold text-foreground">{activeProvider} Model</label>
                  </div>
                  <p className="text-xs text-foreground/55">Select the AI model used for image analysis. Ensure your {activeProvider} account has access to the chosen model.</p>
                  
                  <select 
                    value={selectedModel}
                    onChange={(e) => saveModel(e.target.value)}
                    className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-4 py-3 text-sm text-foreground outline-none focus:border-primary"
                  >
                    {(AI_PROVIDERS[activeProvider] || []).map((model) => (
                      <option key={model.id} value={model.id}>{model.label}{model.badge ? ` - ${model.badge}` : ""}</option>
                    ))}
                  </select>
               </div>

               {/* API Key Management */}
               <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-4">
                  <div className="flex justify-between items-center">
                    <label className="text-sm font-semibold text-foreground">API Keys Rotation List</label>
                    <a href={PROVIDER_KEY_URLS[activeProvider]} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline flex items-center gap-1">
                      Configure {activeProvider} key <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                    <p className="text-xs text-foreground/55">Add multiple keys to automatically fail over if one hits a rate limit.</p>
                    {saveError && <p className="text-xs text-red-400">{saveError}</p>}
                  
                  <div className="flex items-center gap-2">
                      <input
                      type="password"
                      placeholder={`${activeProvider} API key...`}
                      value={newApiKey}
                      onChange={(e) => setNewApiKey(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && addKey()}
                      className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-4 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-foreground/40 focus:border-primary"
                    />
                    <button onClick={addKey} className="px-4 py-2.5 bg-primary/20 text-primary font-semibold rounded-lg hover:bg-primary/30 transition-colors flex items-center gap-2">
                      <Plus className="w-5 h-5" /> Add Key
                    </button>
                  </div>

                  <div className="flex flex-col gap-2 mt-4">
                    {apiKeys.length === 0 && (
                      <p className="rounded-xl border border-dashed border-[var(--card-border)] py-4 text-center text-sm text-foreground/50">No active API keys found.</p>
                    )}
                    {apiKeys.map((k, i) => (
                      <div key={i} className="group flex items-center justify-between rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-4 py-3 text-sm transition-colors hover:border-primary/30">
                        <div className="flex items-center gap-3">
                          <span className="w-2.5 h-2.5 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]"></span>
                          <span className="font-mono text-foreground/80">
                             {k.key ? `${k.key.substring(0, 6)}••••••••••••••••${k.key.slice(-4)}` : `••••••••••••••••••••••••${k.lastFour || ''}`}
                          </span>
                        </div>
                        <button onClick={() => removeKey(i)} aria-label={`Remove ${activeProvider} API key ending ${k.lastFour || k.key?.slice(-4) || 'unknown'}`} className="rounded-lg p-2 text-foreground/45 transition-colors hover:bg-red-500/10 hover:text-red-500 md:opacity-0 md:group-hover:opacity-100">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
               </div>

             </div>
           )}

           {activeTab === "appearance" && (
             <div className="space-y-6 max-w-xl">
               <div>
                 <h3 className="text-lg font-semibold mb-1">Theme Preferences</h3>
                 <p className="text-sm text-gray-400">Customize the look and feel of the dashboard.</p>
               </div>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => updateTheme("dark")}
                    aria-pressed={theme === "dark"}
                    className={`w-full border-2 rounded-xl p-4 flex flex-col items-center gap-3 cursor-pointer transition-all ${
                      theme === "dark" ? "border-primary bg-primary/5" : "border-transparent bg-white/5 hover:bg-white/10"
                    }`}
                  >
                     <div className="w-full h-24 bg-black rounded-lg border border-white/10 flex flex-col p-2 gap-2 overflow-hidden">
                        <div className="w-full h-4 bg-white/10 rounded"></div>
                        <div className="w-3/4 h-3 bg-white/5 rounded"></div>
                     </div>
                     <span className={`text-sm font-semibold ${theme === "dark" ? "text-primary" : "text-gray-400"}`}>Dark Mode {theme === "dark" && "(Active)"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTheme("light")}
                    aria-pressed={theme === "light"}
                    className={`w-full border-2 rounded-xl p-4 flex flex-col items-center gap-3 cursor-pointer transition-all ${
                      theme === "light" ? "border-primary bg-primary/20 shadow-lg" : "border-transparent bg-white/10 hover:bg-white/20"
                    }`}
                  >
                     <div className="w-full h-24 bg-white rounded-lg border border-gray-200 flex flex-col p-2 gap-2 overflow-hidden shadow-inner">
                        <div className="w-full h-4 bg-gray-200 rounded"></div>
                        <div className="w-3/4 h-3 bg-gray-100 rounded"></div>
                     </div>
                     <span className={`text-sm font-semibold ${theme === "light" ? "text-primary font-bold" : "text-gray-400"}`}>Light Mode {theme === "light" && "(Active)"}</span>
                  </button>
                </div>
                <div className="space-y-3 pt-2">
                  <div>
                    <h4 className="text-sm font-semibold">{theme === "dark" ? "Dark theme accent" : "Light theme accent"}</h4>
                    <p className="mt-1 text-xs text-foreground/55">Choose an accent color for {theme} mode. Dark and light mode keep separate choices on this device.</p>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {THEME_PALETTES.map((palette) => (
                      <button
                        key={palette.id}
                        type="button"
                        onClick={() => updateThemePalette(palette.id)}
                        aria-pressed={themePalette === palette.id}
                        className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${themePalette === palette.id ? "border-primary bg-primary/10" : "border-foreground/10 bg-foreground/[0.03] hover:border-primary/40"}`}
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: `linear-gradient(145deg, ${palette.swatch}, color-mix(in srgb, ${palette.swatch} 55%, white))` }}>
                          <span className="h-3 w-3 rounded-full bg-white/90 shadow-sm" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold">{palette.name}</span>
                          <span className="block truncate text-[11px] text-foreground/55">{palette.description}</span>
                        </span>
                        {themePalette === palette.id ? <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" /> : null}
                      </button>
                    ))}
                  </div>
                </div>
             </div>
           )}
           
           {activeTab === "billing" && (
              <div className="flex h-full min-h-[380px] flex-col items-start justify-center">
                 <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary"><Shield className="h-5 w-5" /></div>
                 <h3 className="mt-5 text-xl font-bold">Plan and usage</h3>
                 <p className="mt-2 max-w-lg text-sm leading-6 text-foreground/55">Review your current plan, credit balance, invoices, and payment options in the billing workspace.</p>
                 <Link href="/dashboard/billing" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-[#06110f] transition-transform hover:-translate-y-0.5">Open billing &amp; usage <ArrowRight className="h-4 w-4" /></Link>
              </div>
           )}
        </div>
      </div>
    </div>
  );
}
