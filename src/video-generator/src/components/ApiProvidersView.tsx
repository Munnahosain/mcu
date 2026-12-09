import React, { useState } from 'react';
import {
  CheckCircle2,
  Gauge,
  KeyRound,
  Play,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { ProviderSlug, ProviderSummary } from '../types/studio';
import { IconSlider } from './ui/StudioControls';
import { ApiVaultIcon } from './ui/TwoToneIcons';

interface ApiProvidersViewProps {
  providers: ProviderSummary[];
  defaultProviderSlug: ProviderSlug;
  autoFailover: boolean;
  persistentVaultKey: boolean;
  onProvidersUpdated: (
    providers: ProviderSummary[],
    defaultSlug?: ProviderSlug,
    autoFailover?: boolean
  ) => void;
}

function formatCooldownRemaining(cooldownUntil: number | null): string | null {
  if (!cooldownUntil) return null;
  const sec = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
  if (sec <= 0) return null;
  const min = Math.floor(sec / 60);
  return min > 0 ? `Cooldown ${min}m` : `Cooldown ${sec}s`;
}

export const ApiProvidersView: React.FC<ApiProvidersViewProps> = ({
  providers,
  defaultProviderSlug,
  autoFailover,
  onProvidersUpdated,
}) => {
  const [selectedSlug, setSelectedSlug] = useState<ProviderSlug>(providers[0]?.slug || 'gemini_code');
  const [keyLabelInput, setKeyLabelInput] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [defaultModelInput, setDefaultModelInput] = useState('');
  const [rateLimitInput, setRateLimitInput] = useState<number>(20);
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const selected = providers.find((p) => p.slug === selectedSlug) || providers[0];

  function selectProvider(p: ProviderSummary) {
    setSelectedSlug(p.slug);
    setKeyLabelInput('');
    setApiKeyInput('');
    setDefaultModelInput(p.defaultModel);
    setRateLimitInput(p.rateLimitPerMin);
    setFeedback(null);
  }

  async function toggleAutoFailover() {
    setBusy('failover');
    setFeedback(null);
    try {
      const res = await apiRequest<{
        autoFailover: boolean;
        providers: ProviderSummary[];
      }>('/api/providers/failover', {
        method: 'PATCH',
        body: JSON.stringify({ autoFailover: !autoFailover }),
      });
      onProvidersUpdated(res.providers, undefined, res.autoFailover);
      setFeedback({
        ok: true,
        text: res.autoFailover ? 'Auto-Switch enabled across active keys & providers.' : 'Auto-Switch paused.',
      });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusy(null);
    }
  }

  async function addApiKey(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !apiKeyInput.trim()) return;
    setBusy('saveKey');
    setFeedback(null);
    try {
      const res = await apiRequest<{ providers: ProviderSummary[] }>(
        `/api/providers/${selected.slug}/key`,
        {
          method: 'POST',
          body: JSON.stringify({
            apiKey: apiKeyInput.trim(),
            ...(keyLabelInput.trim() ? { label: keyLabelInput.trim() } : {}),
          }),
        }
      );
      setApiKeyInput('');
      setKeyLabelInput('');
      onProvidersUpdated(res.providers);
      setFeedback({ ok: true, text: `Added key to ${selected.name} pool.` });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setBusy(null);
    }
  }

  async function removeKeySlot(keyId: string) {
    if (!selected) return;
    setBusy(`del_${keyId}`);
    setFeedback(null);
    try {
      const res = await apiRequest<{ providers: ProviderSummary[] }>(
        `/api/providers/${selected.slug}/keys/${encodeURIComponent(keyId)}`,
        { method: 'DELETE' }
      );
      onProvidersUpdated(res.providers);
      setFeedback({ ok: true, text: 'Key removed from pool.' });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Remove failed.' });
    } finally {
      setBusy(null);
    }
  }

  async function testKeySlot(keyId: string) {
    if (!selected) return;
    setBusy(`test_${keyId}`);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        message?: string;
        error?: string;
        providers: ProviderSummary[];
      }>(`/api/providers/${selected.slug}/keys/${encodeURIComponent(keyId)}/test`, {
        method: 'POST',
      });
      onProvidersUpdated(res.providers);
      setFeedback({ ok: res.ok, text: res.message || res.error || 'Tested.' });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Test failed.' });
    } finally {
      setBusy(null);
    }
  }

  async function updateConfig(patch: Record<string, unknown>) {
    if (!selected) return;
    setBusy('config');
    setFeedback(null);
    try {
      const res = await apiRequest<{
        providers: ProviderSummary[];
        defaultProviderSlug: ProviderSlug;
      }>(`/api/providers/${selected.slug}/config`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onProvidersUpdated(res.providers, res.defaultProviderSlug);
      setFeedback({ ok: true, text: 'Updated.' });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ApiVaultIcon size={30} />
          <h2 className="font-display text-[18px] font-semibold text-[var(--on-surface)]">
            API Vault
          </h2>
        </div>

        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void toggleAutoFailover()}
          className={`inline-flex items-center gap-2 rounded-[8px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
            autoFailover
              ? 'border-[var(--primary)]/50 bg-[var(--primary-container)]/15 text-[var(--primary)]'
              : 'border-[var(--outline-variant)] bg-[var(--surface-container)] text-[var(--on-surface-variant)]'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{autoFailover ? 'Auto-Switch: On' : 'Auto-Switch: Off'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4 items-start">
        <div className="rounded-[10px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] divide-y divide-[var(--outline-variant)]/50">
          {providers.map((p) => {
            const active = selected?.slug === p.slug;
            const slotCount = p.keySlots?.length || (p.hasApiKey ? 1 : 0);
            return (
              <button
                key={p.slug}
                type="button"
                onClick={() => selectProvider(p)}
                className={`w-full text-left p-3.5 transition-colors flex items-center justify-between gap-2 ${
                  active ? 'bg-[var(--surface-container-high)]' : 'hover:bg-[var(--surface-container)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-[var(--on-surface)] truncate">
                      {p.name}
                    </span>
                    {p.slug === defaultProviderSlug && (
                      <span className="text-[10px] font-mono text-[var(--primary)]">Default</span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--outline)]">
                    {slotCount > 0 ? `${slotCount} ${slotCount === 1 ? 'key' : 'keys'}` : 'No key'} ·{' '}
                    {p.usageCount} runs
                  </div>
                </div>
                <span
                  className={`shrink-0 text-[11px] font-mono ${
                    p.enabled && p.hasApiKey
                      ? 'text-[var(--primary)]'
                      : p.hasApiKey
                        ? 'text-[var(--icon-yellow)]'
                        : 'text-[var(--outline)]'
                  }`}
                >
                  {p.enabled && p.hasApiKey ? 'On' : p.hasApiKey ? 'Off' : 'Unset'}
                </span>
              </button>
            );
          })}
        </div>

        {selected && (
          <div className="rounded-[10px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--outline-variant)]/60 pb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[var(--on-surface)]">
                  {selected.name}
                </h3>
                <div className="text-[11px] font-mono text-[var(--on-surface-variant)]">
                  {selected.authScheme}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy !== null || !selected.hasApiKey}
                  onClick={() => void updateConfig({ enabled: !selected.enabled })}
                  className={`rounded-[8px] px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                    selected.enabled
                      ? 'border border-[var(--outline-variant)] bg-[var(--surface-container)] text-[var(--on-surface)]'
                      : 'bg-[var(--primary-container)] text-[var(--on-primary-container)]'
                  }`}
                >
                  {selected.enabled ? 'Disable' : 'Enable'}
                </button>

                {selected.slug !== defaultProviderSlug && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void updateConfig({ isDefault: true })}
                    className="rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] px-3 py-1.5 text-xs font-medium text-[var(--on-surface)]"
                  >
                    Set Default
                  </button>
                )}
              </div>
            </div>

            {/* Key Pool (Multiple Keys + Failover Status) */}
            <div className="space-y-3 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--on-surface)]">
                  API Keys ({selected.keySlots?.length || 0})
                </span>
                <span className="text-[11px] font-mono text-[var(--on-surface-variant)]">
                  Auto-rotates on rate limit
                </span>
              </div>

              {selected.keySlots && selected.keySlots.length > 0 && (
                <div className="divide-y divide-[var(--outline-variant)]/50 rounded-[8px] border border-[var(--outline-variant)]/70 bg-[var(--surface-container)]">
                  {selected.keySlots.map((slot) => {
                    const cooldownLabel = formatCooldownRemaining(slot.cooldownUntil);
                    return (
                      <div
                        key={slot.id}
                        className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              cooldownLabel
                                ? 'bg-[var(--icon-yellow)]'
                                : 'bg-[var(--primary)]'
                            }`}
                          />
                          <span className="font-semibold text-[var(--on-surface)] truncate">
                            {slot.label}
                          </span>
                          <span className="font-mono text-[var(--on-surface-variant)]">
                            {slot.keyHint}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--outline)]">
                            {slot.usageCount} runs
                          </span>
                          {cooldownLabel && (
                            <span className="font-mono text-[11px] text-[var(--icon-yellow)]">
                              {cooldownLabel}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => void testKeySlot(slot.id)}
                            className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] hover:bg-[var(--surface-container-high)] px-2.5 py-1 text-[11px] font-medium text-[var(--on-surface)]"
                          >
                            <Play className="w-3 h-3 text-[var(--primary)]" />
                            <span>{busy === `test_${slot.id}` ? 'Testing...' : 'Test'}</span>
                          </button>

                          {slot.id !== 'env_gemini' && (
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={() => void removeKeySlot(slot.id)}
                              className="p-1.5 rounded-[6px] text-[var(--on-surface-variant)] hover:text-[var(--error)]"
                              aria-label="Remove key"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <form onSubmit={addApiKey} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={keyLabelInput}
                  onChange={(e) => setKeyLabelInput(e.target.value)}
                  placeholder="Label (optional)"
                  className="sm:w-32 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] px-3 py-1.5 text-xs text-[var(--on-surface)] focus:border-[var(--primary)] focus:outline-none"
                />
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={`Add ${selected.name} key`}
                  className="flex-1 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] px-3 py-1.5 text-xs font-mono text-[var(--on-surface)] focus:border-[var(--primary)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy !== null || apiKeyInput.trim().length < 6}
                  className="inline-flex items-center justify-center gap-1.5 rounded-[8px] bg-[var(--primary-container)] px-3.5 py-1.5 text-xs font-semibold text-[var(--on-primary-container)] disabled:opacity-40 whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Add Key</span>
                </button>
              </form>
            </div>

            {feedback && (
              <div
                className={`rounded-[8px] border px-3 py-2 text-xs flex items-center gap-2 ${
                  feedback.ok
                    ? 'border-[var(--primary)]/40 bg-[var(--primary-container)]/15 text-[var(--primary)]'
                    : 'border-[var(--error)]/40 bg-[var(--error-container)]/40 text-[var(--error)]'
                }`}
              >
                {feedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-[8px] bg-[var(--surface-container)] p-3">
                <span className="text-[var(--outline)] block">Runs</span>
                <span className="text-base font-mono font-bold text-[var(--on-surface)]">
                  {selected.usageCount}
                </span>
              </div>
              <div className="rounded-[8px] bg-[var(--surface-container)] p-3">
                <span className="text-[var(--outline)] block">Errors</span>
                <span className="text-base font-mono font-bold text-[var(--on-surface)]">
                  {selected.errorCount}
                </span>
              </div>
              <div className="rounded-[8px] bg-[var(--surface-container)] p-3">
                <span className="text-[var(--outline)] block">Status</span>
                <span className="text-sm font-mono text-[var(--on-surface)]">
                  {selected.lastTestResult || 'Untested'}
                </span>
              </div>
            </div>

            <div className="space-y-3 border-t border-[var(--outline-variant)]/60 pt-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
                <select
                  value={defaultModelInput || selected.defaultModel}
                  onChange={(e) => setDefaultModelInput(e.target.value)}
                  aria-label="Default Model"
                  className="rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-xs text-[var(--on-surface)]"
                >
                  {selected.models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>

                <IconSlider
                  label="Rate / min"
                  value={rateLimitInput || selected.rateLimitPerMin}
                  min={5}
                  max={120}
                  step={5}
                  icon={<Gauge className="w-4 h-4 text-[var(--icon-blue)]" />}
                  onChange={(v) => setRateLimitInput(v)}
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    void updateConfig({
                      defaultModel: defaultModelInput || selected.defaultModel,
                      rateLimitPerMin: rateLimitInput || selected.rateLimitPerMin,
                    })
                  }
                  className="rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] px-4 py-1.5 text-xs font-medium text-[var(--on-surface)]"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
