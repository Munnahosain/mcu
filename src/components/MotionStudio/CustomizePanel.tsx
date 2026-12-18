'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Trash2, X } from '@/components/ui/kit-icons';
import SegmentedToggle from '@/components/ui/SegmentedToggle';
import { ColorField, IconButton, PresetThumbnails, SettingsSection, SliderRow, ToggleRow } from '@/components/ui/SettingsKit';
import { DEFAULT_LOOK, readLook, readParams, setLook, setParam, type SceneLook, autoKey, keyValuesAt, readColors, readKeys, readScene, replaceColor, setKeys, type Keyframe, setBackground, setLayerStyle, setSpeed, setText, type LayerStyle, type SceneBackground } from './sceneCustomize';

const TABS = ['Controls', 'Look', 'Colors', 'Text', 'Layers', 'Motion', 'Speed', 'Background'] as const;
type Tab = (typeof TABS)[number];
const LOOK_PRIMARY: Array<{ key: keyof SceneLook; name: string; min: number; max: number; step: number; unit: string }> = [
  { key: 'zoom', name: 'Zoom', min: 0.5, max: 3, step: 0.05, unit: '×' },
  { key: 'x', name: 'Move left/right', min: -50, max: 50, step: 1, unit: '%' },
  { key: 'y', name: 'Move up/down', min: -50, max: 50, step: 1, unit: '%' },
  { key: 'rotate', name: 'Rotate', min: -180, max: 180, step: 1, unit: '°' },
  { key: 'brightness', name: 'Brightness', min: 0.4, max: 1.8, step: 0.05, unit: '×' },
  { key: 'contrast', name: 'Contrast', min: 0.4, max: 2, step: 0.05, unit: '×' },
];
const LOOK_ADVANCED: Array<{ key: keyof SceneLook; name: string; min: number; max: number; step: number; unit: string }> = [
  { key: 'saturate', name: 'Saturation', min: 0, max: 3, step: 0.05, unit: '×' },
  { key: 'hue', name: 'Hue shift', min: -180, max: 180, step: 1, unit: '°' },
  { key: 'blur', name: 'Blur', min: 0, max: 12, step: 0.5, unit: 'px' },
  { key: 'vignette', name: 'Vignette', min: 0, max: 1, step: 0.05, unit: '' },
  { key: 'grain', name: 'Film grain', min: 0, max: 0.6, step: 0.02, unit: '' },
];
const MOTION_SLIDERS: Array<{ key: 'x' | 'y' | 'scale' | 'rotate' | 'opacity'; name: string; min: number; max: number; step: number; unit: string }> = [
  { key: 'x', name: 'Move X', min: -100, max: 100, step: 1, unit: '' },
  { key: 'y', name: 'Move Y', min: -100, max: 100, step: 1, unit: '' },
  { key: 'scale', name: 'Size', min: 0.1, max: 4, step: 0.05, unit: '×' },
  { key: 'rotate', name: 'Turn', min: -360, max: 360, step: 5, unit: '°' },
  { key: 'opacity', name: 'Fade', min: 0, max: 1, step: 0.05, unit: '' },
];
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const BACKGROUNDS: Array<{ id: SceneBackground['type']; label: string }> = [
  { id: 'original', label: 'As designed' },
  { id: 'solid', label: 'Solid' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'none', label: 'None' },
];

type Props = {
  html: string;
  duration: number;
  currentTime: number;
  disabled: boolean;
  selectedLayerId?: string | null;
  onSelectLayer?: (id: string) => void;
  onChange: (html: string) => void;
  onSpeed: (html: string, duration: number) => void;
  onFocusLayer: (id: string | null) => void;
  onSeek: (time: number) => void;
  requestedTab?: { tab: Tab; seq: number } | null;
};

/** Holds a draft and reports it once the user pauses, so dragging does not reload the preview on every step. */
function useDraft<T extends string | number>(value: T, onCommit: (value: T) => void, delay = 350) {
  const [draft, setDraft] = useState<T>(value);
  const [seen, setSeen] = useState<T>(value);
  if (seen !== value) { setSeen(value); setDraft(value); }
  const commit = useRef(onCommit);
  useEffect(() => { commit.current = onCommit; });
  useEffect(() => {
    if (draft === value) return;
    const timer = window.setTimeout(() => commit.current(draft), delay);
    return () => window.clearTimeout(timer);
  }, [draft, value, delay]);
  const flush = () => { if (draft !== value) commit.current(draft); };
  return [draft, setDraft, flush] as const;
}

function LiveSlider({ label, value, min, max, step, unit = '', onCommit }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useDraft(value, onCommit);
  return <SliderRow label={label} value={Math.round(draft * 100) / 100} min={min} max={max} step={step} unit={unit} onChange={setDraft} />;
}

function LiveColor({ label, value, onCommit }: { label: string; value: string; onCommit: (value: string) => void }) {
  const [draft, setDraft] = useDraft(value, onCommit);
  return <ColorField label={label} value={draft} onChange={setDraft} />;
}

function LiveText({ label, value, placeholder, type = 'text', className = '', onCommit }: { label: string; value: string; placeholder?: string; type?: 'text' | 'number'; className?: string; onCommit: (value: string) => void }) {
  const [draft, setDraft, flush] = useDraft(value, onCommit);
  return <input type={type} aria-label={label} placeholder={placeholder} value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={flush} onKeyDown={(event) => { if (event.key === 'Enter') flush(); }} className={`!h-8 min-w-0 !rounded-lg !border !border-[var(--card-border)] !bg-[var(--input-bg)] !px-2.5 !py-0 !text-xs !text-foreground !shadow-none outline-none focus-visible:!border-primary ${className}`} />;
}

const hint = 'text-[11px] leading-snug text-[var(--text-muted)]';
const select = '!h-8 w-full min-w-0 !rounded-lg !border !border-[var(--card-border)] !bg-[var(--input-bg)] !px-2 !py-0 !text-xs !text-foreground !shadow-none outline-none focus-visible:!border-primary';

function CustomizeBody({ html, duration, currentTime, disabled, selectedLayerId, onSelectLayer, onChange, onSpeed, onFocusLayer, onSeek, requestedTab }: Props) {
  const [tab, setTab] = useState<Tab>('Look');
  const [seenSeq, setSeenSeq] = useState<number | null>(null);
  if (requestedTab && requestedTab.seq !== seenSeq) {
    setSeenSeq(requestedTab.seq);
    if (tab !== requestedTab.tab) setTab(requestedTab.tab);
  }
  const [localLayerId, setLocalLayerId] = useState('');
  const layerId = selectedLayerId !== undefined && selectedLayerId !== null ? selectedLayerId : localLayerId;
  const setLayerId = (next: string) => {
    setLocalLayerId(next);
    onSelectLayer?.(next);
  };
  const scene = useMemo(() => readScene(html), [html]);
  const look = useMemo(() => tab === 'Look' ? readLook(html) : DEFAULT_LOOK, [html, tab]);
  const params = useMemo(() => tab === 'Controls' ? readParams(html) : [], [html, tab]);
  const colors = useMemo(() => readColors(html), [html]);
  const layer = scene.layers.find((item) => item.id === layerId);

  useEffect(() => { onFocusLayer((tab === 'Layers' || tab === 'Motion') && layerId ? layerId : null); }, [tab, layerId, html, onFocusLayer]);
  useEffect(() => () => onFocusLayer(null), [onFocusLayer]);

  const keys = useMemo(() => layerId && tab === 'Motion' ? readKeys(html, layerId) : [], [html, layerId, tab]);
  const saveKeys = (next: Keyframe[] | null) => onChange(setKeys(html, layerId, next));
  const motion = keyValuesAt(keys, currentTime);
  const setMotion = (key: 'x' | 'y' | 'scale' | 'rotate' | 'opacity', value: number) => saveKeys(autoKey(keys, currentTime, { [key]: value }));
  const style = (id: string, patch: LayerStyle | null) => onChange(setLayerStyle(html, id, patch));
  const layerSlider = (name: string, key: 'x' | 'y' | 'scale' | 'opacity' | 'appear', min: number, max: number, step: number, fallback: number, unit: string) => layer && (
    <LiveSlider key={`${layer.id}-${key}`} label={name} min={min} max={max} step={step} unit={unit} value={layer.style[key] ?? fallback} onCommit={(value) => style(layer.id, { [key]: value })} />
  );
  const background: SceneBackground = scene.background ?? { type: 'original' };
  const paint = (patch: Partial<{ type: SceneBackground['type']; from: string; to: string; angle: number }>) => {
    const next = { from: '#0b1220', to: '#1d4ed8', angle: 135, ...background, ...patch };
    onChange(setBackground(html, next as SceneBackground));
  };
  const layerPicker = (label: string, showHidden: boolean) => (
    <select aria-label={label} className={select} value={layerId} onChange={(event) => setLayerId(event.target.value)}>
      <option value="">Choose a layer…</option>
      {scene.layers.map((item, index) => <option key={item.id} value={item.id}>{index + 1}. {item.label}{showHidden && item.style.hidden ? ' (hidden)' : ''}</option>)}
    </select>
  );

  return (
    <fieldset disabled={disabled} className="mono-icons min-w-0 space-y-3 p-3 disabled:opacity-60">
      <SegmentedToggle<Tab> options={TABS.map((name) => ({ id: name, label: name }))} value={tab} onChange={setTab} columns={4} size="sm" className="w-full" ariaLabel="Customize section" />

      {tab === 'Controls' && (params.length ? <div className="space-y-3">
        {params.map((param) => <LiveSlider key={param.key} label={param.label} min={param.min} max={param.max} step={param.step} value={param.value} onCommit={(value) => onChange(setParam(html, param.key, value))} />)}
      </div> : <p className={hint}>No controls in this scene. Use Look.</p>)}

      {tab === 'Look' && <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">Look presets</span>
          <IconButton label="Reset look" onClick={() => onChange(setLook(html, null))}><RotateCcw className="h-3.5 w-3.5" /></IconButton>
        </div>
        <PresetThumbnails
          label="Tone"
          options={[
            {
              id: 'warm',
              label: 'Warm',
              active: look.hue === -12 && look.saturate === 1.2,
              preview: <div className="h-full w-full" style={{ background: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)' }} />,
              onClick: () => onChange(setLook(html, { ...look, saturate: 1.2, hue: -12, contrast: 1.08, brightness: 1.04 })),
            },
            {
              id: 'cool',
              label: 'Cool',
              active: look.hue === 18 && look.saturate === 1.1,
              preview: <div className="h-full w-full" style={{ background: 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)' }} />,
              onClick: () => onChange(setLook(html, { ...look, saturate: 1.1, hue: 18, contrast: 1.1, brightness: 1.0 })),
            },
            {
              id: 'mono',
              label: 'Mono',
              active: look.saturate === 0,
              preview: <div className="h-full w-full" style={{ background: 'linear-gradient(135deg, #18181b 0%, #a1a1aa 100%)' }} />,
              onClick: () => onChange(setLook(html, { ...look, saturate: 0, contrast: 1.25, brightness: 1.02 })),
            },
          ]}
        />
        {LOOK_PRIMARY.map((item) => <LiveSlider key={item.key} label={item.name} min={item.min} max={item.max} step={item.step} unit={item.unit} value={look[item.key]} onCommit={(value) => onChange(setLook(html, { ...look, [item.key]: value }))} />)}
        <SettingsSection title="Advanced" defaultOpen={false}>
          {LOOK_ADVANCED.map((item) => <LiveSlider key={item.key} label={item.name} min={item.min} max={item.max} step={item.step} unit={item.unit} value={look[item.key]} onCommit={(value) => onChange(setLook(html, { ...look, [item.key]: value }))} />)}
        </SettingsSection>
      </div>}

      {tab === 'Colors' && (colors.length ? <div className="space-y-2">{colors.map((color) => <LiveColor key={color} label={`Replace ${color}`} value={color} onCommit={(value) => onChange(replaceColor(html, color, value))} />)}</div>
        : <p className={hint}>No editable colours were found in this scene.</p>)}

      {tab === 'Text' && (scene.texts.length ? <ul className="space-y-3">{scene.texts.map((text) => <li key={`${text.id}-${text.index}`} className="space-y-1.5">
        <LiveText label={`Text ${text.value}`} className="w-full" value={text.value} onCommit={(value) => onChange(setText(html, text.id, text.index, value))} />
        <div className="flex items-center gap-1.5">
          <LiveText label={`Font size of ${text.value}`} type="number" placeholder="Size px" className="w-20" value={String(text.style.fontSize ?? '')} onCommit={(value) => style(text.id, { fontSize: Number(value) || undefined })} />
          <div className="min-w-0 flex-1"><LiveColor label="Colour" value={text.style.color ?? '#ffffff'} onCommit={(value) => style(text.id, { color: value })} /></div>
          {(text.style.fontSize || text.style.color) && <IconButton label="Reset text style" onClick={() => style(text.id, { fontSize: undefined, color: undefined })}><RotateCcw className="h-3.5 w-3.5" /></IconButton>}
        </div>
      </li>)}</ul> : <p className={hint}>This scene draws its text with code. Use “Edit the current scene” to change it.</p>)}

      {tab === 'Layers' && <div className="space-y-3">
        {layerPicker('Layer to edit', true)}
        {layer && <>
          {layerSlider('Move X', 'x', -100, 100, 1, 0, '%')}
          {layerSlider('Move Y', 'y', -100, 100, 1, 0, '%')}
          {layerSlider('Size', 'scale', 0.1, 4, 0.05, 1, '×')}
          {layerSlider('Opacity', 'opacity', 0, 1, 0.05, 1, '')}
          {layerSlider('Appear at', 'appear', 0, Math.max(1, Math.floor(duration)), 0.1, 0, 's')}
          <ToggleRow label="Visible" checked={!layer.style.hidden} onChange={(visible) => style(layer.id, { hidden: !visible })} />
          <div className="flex justify-end"><IconButton label="Reset layer" onClick={() => style(layer.id, null)}><RotateCcw className="h-3.5 w-3.5" /></IconButton></div>
        </>}
      </div>}

      {tab === 'Motion' && <div className="space-y-3">
        {layerPicker('Layer to animate', false)}
        {layerId && <>
          {MOTION_SLIDERS.map((field) => <LiveSlider key={`${layerId}-${field.key}`} label={field.name} min={field.min} max={field.max} step={field.step} unit={field.unit} value={Math.round(motion[field.key] * 100) / 100} onCommit={(value) => setMotion(field.key, value)} />)}
          {keys.length > 0 && <div className="flex flex-wrap items-center gap-1.5">
            {keys.map((key, index) => <span key={`${index}-${key.t}`} className={`inline-flex h-7 items-center overflow-hidden rounded-lg border text-[11px] ${Math.abs(key.t - currentTime) < 0.05 ? 'border-primary/50 bg-primary/15 text-primary' : 'border-[var(--card-border)] text-[var(--text-secondary)]'}`}>
              <button type="button" className="h-full px-2 font-mono" onClick={() => onSeek(key.t)} title="Go to this keyframe">{key.t.toFixed(1)}s</button>
              <button type="button" aria-label={`Delete keyframe at ${key.t.toFixed(1)}s`} title="Delete keyframe" className="flex h-full items-center border-l border-[var(--card-border)] px-1.5 hover:text-foreground" onClick={() => saveKeys(keys.length > 1 ? keys.filter((_, at) => at !== index) : null)}><X className="h-3 w-3" /></button>
            </span>)}
            <IconButton label="Clear all keyframes" onClick={() => saveKeys(null)}><Trash2 className="h-3.5 w-3.5" /></IconButton>
          </div>}
        </>}
      </div>}

      {tab === 'Speed' && <SegmentedToggle<number>
        options={SPEEDS.map((speed) => ({ id: speed, label: `${speed}×` }))}
        value={scene.speed}
        onChange={(speed) => { if (speed !== scene.speed) onSpeed(setSpeed(html, speed), Math.max(1, Math.min(60, Math.round(duration * scene.speed / speed * 100) / 100))); }}
        columns={3} size="sm" className="w-full" ariaLabel="Scene speed"
      />}

      {tab === 'Background' && <div className="space-y-3">
        <SegmentedToggle<SceneBackground['type']> options={BACKGROUNDS} value={background.type} onChange={(type) => paint({ type })} columns={2} size="sm" className="w-full" ariaLabel="Background type" />
        {(background.type === 'solid' || background.type === 'gradient') && <LiveColor label={background.type === 'gradient' ? 'From' : 'Colour'} value={background.from} onCommit={(value) => paint({ from: value })} />}
        {background.type === 'gradient' && <>
          <LiveColor label="To" value={background.to} onCommit={(value) => paint({ to: value })} />
          <LiveSlider label="Angle" min={0} max={360} step={5} unit="°" value={background.angle} onCommit={(value) => paint({ angle: value })} />
        </>}
      </div>}
    </fieldset>
  );
}

export function CustomizePanel(props: Props) {
  return <CustomizeBody {...props} />;
}
