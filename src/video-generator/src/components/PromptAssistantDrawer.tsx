import React, { useState } from 'react';
import { Camera, RefreshCw, ShieldAlert, Sliders } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AspectRatio, PromptAssistantResult } from '../types/studio';
import { WandSparkIcon } from './ui/TwoToneIcons';

interface PromptAssistantDrawerProps {
  prompt: string;
  providerName: string;
  onApplyPrompt: (newPrompt: string) => void;
  onApplyNegativePrompt: (neg: string) => void;
  onApplySuggestions: (suggestions: {
    cameraMovement: string;
    motionIntensity: 'low' | 'medium' | 'high';
    visualStyle: string;
    aspectRatio: AspectRatio;
  }) => void;
}

export const PromptAssistantDrawer: React.FC<PromptAssistantDrawerProps> = ({
  prompt,
  providerName,
  onApplyPrompt,
  onApplyNegativePrompt,
  onApplySuggestions,
}) => {
  const [targetStyle, setTargetStyle] = useState('Photorealistic Cinema');
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [variations, setVariations] = useState<PromptAssistantResult['variations']>([]);
  const [suggestions, setSuggestions] = useState<PromptAssistantResult['suggestions'] | null>(null);

  async function runAction(action: 'enhance' | 'rewrite' | 'variations' | 'negative' | 'suggestions') {
    if (prompt.trim().length < 3) {
      setError('Enter at least 3 characters.');
      return;
    }
    setError(null);
    setLoadingAction(action);
    try {
      const result = await apiRequest<PromptAssistantResult>('/api/assistant/prompt', {
        method: 'POST',
        body: JSON.stringify({
          action,
          prompt,
          targetStyle,
          providerName,
        }),
      });
      if (action === 'enhance' && result.enhancedPrompt) {
        onApplyPrompt(result.enhancedPrompt);
      } else if (action === 'rewrite' && result.rewrittenPrompt) {
        onApplyPrompt(result.rewrittenPrompt);
      } else if (action === 'negative' && result.negativePrompt) {
        onApplyNegativePrompt(result.negativePrompt);
      } else if (action === 'variations' && result.variations) {
        setVariations(result.variations);
      } else if (action === 'suggestions' && result.suggestions) {
        setSuggestions(result.suggestions);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant failed.');
    } finally {
      setLoadingAction(null);
    }
  }

  return (
    <div className="rounded-[10px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void runAction('enhance')}
            disabled={loadingAction !== null}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--primary-container)]/15 border border-[var(--primary)]/40 hover:bg-[var(--primary-container)]/25 px-3 py-1.5 text-xs font-medium text-[var(--primary)] transition-colors duration-120 whitespace-nowrap disabled:opacity-50"
          >
            <WandSparkIcon size={16} />
            <span>{loadingAction === 'enhance' ? 'Enhancing...' : 'Enhance'}</span>
          </button>

          <button
            type="button"
            onClick={() => void runAction('rewrite')}
            disabled={loadingAction !== null}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] px-2.5 py-1.5 text-xs font-medium text-[var(--on-surface)] transition-colors duration-120 whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[var(--icon-teal)]" />
            <span>{loadingAction === 'rewrite' ? 'Rewriting...' : 'Rewrite'}</span>
          </button>

          <button
            type="button"
            onClick={() => void runAction('variations')}
            disabled={loadingAction !== null}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] px-2.5 py-1.5 text-xs font-medium text-[var(--on-surface)] transition-colors duration-120 whitespace-nowrap disabled:opacity-50"
          >
            <Sliders className="w-3.5 h-3.5 text-[var(--icon-purple)]" />
            <span>{loadingAction === 'variations' ? 'Working...' : '3 Variations'}</span>
          </button>

          <button
            type="button"
            onClick={() => void runAction('negative')}
            disabled={loadingAction !== null}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] px-2.5 py-1.5 text-xs font-medium text-[var(--on-surface)] transition-colors duration-120 whitespace-nowrap disabled:opacity-50"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-[var(--icon-orange)]" />
            <span>{loadingAction === 'negative' ? 'Working...' : 'Negative'}</span>
          </button>

          <button
            type="button"
            onClick={() => void runAction('suggestions')}
            disabled={loadingAction !== null}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] px-2.5 py-1.5 text-xs font-medium text-[var(--on-surface)] transition-colors duration-120 whitespace-nowrap disabled:opacity-50"
          >
            <Camera className="w-3.5 h-3.5 text-[var(--icon-blue)]" />
            <span>{loadingAction === 'suggestions' ? 'Analyzing...' : 'Auto Rig'}</span>
          </button>
        </div>

        <select
          value={targetStyle}
          onChange={(e) => setTargetStyle(e.target.value)}
          aria-label="Target visual style"
          className="rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] px-2.5 py-1.5 text-xs text-[var(--on-surface)] focus:border-[var(--primary)] focus:outline-none"
        >
          <option value="Photorealistic Cinema">Photorealistic Cinema</option>
          <option value="Architectural Minimal">Architectural Minimal</option>
          <option value="Anamorphic 35mm">Anamorphic 35mm</option>
          <option value="Abstract Motion Design">Abstract Motion Design</option>
          <option value="Studio Product Macro">Studio Product Macro</option>
          <option value="Moody Chiaroscuro">Moody Chiaroscuro</option>
        </select>
      </div>

      {error && (
        <div className="rounded-[8px] border border-[var(--error)]/40 bg-[var(--error-container)]/40 px-3 py-1.5 text-xs text-[var(--error)]">
          {error}
        </div>
      )}

      {suggestions && (
        <div className="rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] p-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-mono text-[var(--on-surface)]">
            {suggestions.cameraMovement} · {suggestions.visualStyle} · {suggestions.motionIntensity} · {suggestions.recommendedAspectRatio}
          </span>
          <button
            type="button"
            onClick={() => {
              onApplySuggestions({
                cameraMovement: suggestions.cameraMovement,
                motionIntensity: suggestions.motionIntensity,
                visualStyle: suggestions.visualStyle,
                aspectRatio: suggestions.recommendedAspectRatio,
              });
              setSuggestions(null);
            }}
            className="rounded-[8px] bg-[var(--primary-container)] px-3 py-1 text-xs font-semibold text-[var(--on-primary-container)] whitespace-nowrap"
          >
            Apply
          </button>
        </div>
      )}

      {variations && variations.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {variations.map((v, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                onApplyPrompt(v.prompt);
                setVariations([]);
              }}
              className="text-left rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:border-[var(--primary)] p-2.5 transition-colors duration-120"
            >
              <div className="text-xs font-semibold text-[var(--on-surface)]">{v.title}</div>
              <p className="text-[11px] text-[var(--on-surface-variant)] mt-1 line-clamp-2">{v.prompt}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
