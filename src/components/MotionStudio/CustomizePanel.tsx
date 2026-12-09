'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { autoKey, keyValuesAt, readColors, readKeys, readScene, replaceColor, setKeys, type Keyframe, setBackground, setLayerStyle, setSpeed, setText, type LayerStyle, type SceneBackground } from './sceneCustomize';

const TABS = ['Colors', 'Text', 'Layers', 'Motion', 'Speed', 'Background'] as const;
const MOTION_SLIDERS: Array<{ key: 'x' | 'y' | 'scale' | 'rotate' | 'opacity'; name: string; min: number; max: number; step: number; unit: string }> = [
  { key: 'x', name: 'Move X', min: -100, max: 100, step: 1, unit: '' },
  { key: 'y', name: 'Move Y', min: -100, max: 100, step: 1, unit: '' },
  { key: 'scale', name: 'Size', min: 0.1, max: 4, step: 0.05, unit: '×' },
  { key: 'rotate', name: 'Turn', min: -360, max: 360, step: 5, unit: '°' },
  { key: 'opacity', name: 'Fade', min: 0, max: 1, step: 0.05, unit: '' },
];
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

type Props = {
  html: string;
  duration: number;
  currentTime: number;
  disabled: boolean;
  onChange: (html: string) => void;
  onSpeed: (html: string, duration: number) => void;
  onFocusLayer: (id: string | null) => void;
  onSeek: (time: number) => void;
};

/** Reports a value once the user pauses, so dragging a picker does not reload the preview on every step. */
function LiveInput({ value, onCommit, ...props }: { value: string | number; onCommit: (value: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [draft, setDraft] = useState(String(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); setDraft(String(value)); }
  const commit = useRef(onCommit);
  useEffect(() => { commit.current = onCommit; });
  const typed = props.type === undefined || props.type === 'text' || props.type === 'number';
  useEffect(() => {
    if (typed || draft === String(value)) return;
    const timer = window.setTimeout(() => commit.current(draft), 350);
    return () => window.clearTimeout(timer);
  }, [draft, value, typed]);
  const finish = () => { if (draft !== String(value)) commit.current(draft); };
  return <input {...props} value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={typed ? finish : undefined} onKeyDown={typed ? (event) => { if (event.key === 'Enter') finish(); } : undefined} />;
}

const label = 'flex items-center gap-2 text-[10px] text-[var(--text-secondary)]';
const link = 'text-[10px] text-primary disabled:opacity-50';

export function CustomizePanel({ html, duration, currentTime, disabled, onChange, onSpeed, onFocusLayer, onSeek }: Props) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Colors');
  const [layerId, setLayerId] = useState('');
  const scene = useMemo(() => open ? readScene(html) : null, [html, open]);
  const colors = useMemo(() => open ? readColors(html) : [], [html, open]);
  const layer = scene?.layers.find((item) => item.id === layerId);

  useEffect(() => { onFocusLayer(open && (tab === 'Layers' || tab === 'Motion') && layerId ? layerId : null); }, [open, tab, layerId, html, onFocusLayer]);

  const keys = useMemo(() => open && layerId && tab === 'Motion' ? readKeys(html, layerId) : [], [html, open, layerId, tab]);
  const saveKeys = (next: Keyframe[] | null) => onChange(setKeys(html, layerId, next));
  const motion = keyValuesAt(keys, currentTime);
  const setMotion = (key: 'x' | 'y' | 'scale' | 'rotate' | 'opacity', value: number) => saveKeys(autoKey(keys, currentTime, { [key]: value }));
  const style = (id: string, patch: LayerStyle | null) => onChange(setLayerStyle(html, id, patch));
  const slider = (name: string, key: 'x' | 'y' | 'scale' | 'opacity' | 'appear', min: number, max: number, step: number, fallback: number, unit: string) => layer && (
    <label className={label}><span className="w-14 shrink-0">{name}</span>
      <LiveInput key={`${layer.id}-${key}`} type="range" min={min} max={max} step={step} value={layer.style[key] ?? fallback} onCommit={(value) => style(layer.id, { [key]: Number(value) })} className="min-w-0 flex-1" />
      <span className="w-10 text-right">{layer.style[key] ?? fallback}{unit}</span>
    </label>
  );
  const background: SceneBackground = scene?.background ?? { type: 'original' };
  const paint = (patch: Partial<{ type: SceneBackground['type']; from: string; to: string; angle: number }>) => {
    const next = { from: '#0b1220', to: '#1d4ed8', angle: 135, ...background, ...patch };
    onChange(setBackground(html, next as SceneBackground));
  };

  return (
    <section className="mt-3 rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] p-2.5" aria-label="Customize scene">
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="flex w-full items-center justify-between text-[11px] font-semibold"><span>Customize</span><span className="text-[10px] font-normal text-[var(--text-secondary)]">{open ? 'Close' : 'Colors, text, speed'}</span></button>
      {open && scene && <fieldset disabled={disabled} className="mt-2 min-w-0 space-y-2 disabled:opacity-60">
        <div className="flex flex-wrap gap-1">{TABS.map((name) => <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)} className={`rounded-full border px-2 py-1 text-[10px] ${tab === name ? 'border-primary text-primary' : 'border-[var(--card-border)] text-[var(--text-secondary)]'}`}>{name}</button>)}</div>

        {tab === 'Colors' && (colors.length ? <div className="flex flex-wrap gap-2">{colors.map((color) => <LiveInput key={color} type="color" aria-label={`Replace colour ${color}`} title={color} value={color} onCommit={(value) => onChange(replaceColor(html, color, value))} className="motion-color h-8 w-8" />)}</div>
          : <p className="text-[10px] text-[var(--text-secondary)]">No editable colours were found in this scene.</p>)}

        {tab === 'Text' && (scene.texts.length ? <ul className="space-y-2">{scene.texts.map((text) => <li key={`${text.id}-${text.index}`} className="space-y-1">
          <LiveInput aria-label={`Text ${text.value}`} className="motion-input" value={text.value} onCommit={(value) => onChange(setText(html, text.id, text.index, value))} />
          <div className="flex items-center gap-2">
            <LiveInput aria-label={`Font size of ${text.value}`} type="number" min={6} max={600} placeholder="Size px" className="motion-input w-20" value={text.style.fontSize ?? ''} onCommit={(value) => style(text.id, { fontSize: Number(value) || undefined })} />
            <LiveInput aria-label={`Colour of ${text.value}`} type="color" className="motion-color h-8 w-8" value={text.style.color ?? '#ffffff'} onCommit={(value) => style(text.id, { color: value })} />
            {(text.style.fontSize || text.style.color) && <button type="button" className={link} onClick={() => style(text.id, { fontSize: undefined, color: undefined })}>Reset style</button>}
          </div>
        </li>)}</ul> : <p className="text-[10px] text-[var(--text-secondary)]">This scene draws its text with code. Use “Edit the current scene” to change it.</p>)}

        {tab === 'Layers' && <div className="space-y-2">
          <select aria-label="Layer to edit" className="motion-input" value={layerId} onChange={(event) => setLayerId(event.target.value)}><option value="">Choose a layer…</option>{scene.layers.map((item, index) => <option key={item.id} value={item.id}>{index + 1}. {item.label}{item.style.hidden ? ' (hidden)' : ''}</option>)}</select>
          {layer && <>
            {slider('Move X', 'x', -100, 100, 1, 0, '%')}
            {slider('Move Y', 'y', -100, 100, 1, 0, '%')}
            {slider('Size', 'scale', 0.1, 4, 0.05, 1, '×')}
            {slider('Opacity', 'opacity', 0, 1, 0.05, 1, '')}
            {slider('Appear at', 'appear', 0, Math.max(1, Math.floor(duration)), 0.1, 0, 's')}
            <div className="flex gap-3"><button type="button" className={link} onClick={() => style(layer.id, { hidden: !layer.style.hidden })}>{layer.style.hidden ? 'Show layer' : 'Hide layer'}</button><button type="button" className={link} onClick={() => style(layer.id, null)}>Reset layer</button></div>
          </>}
        </div>}

        {tab === 'Motion' && <div className="space-y-2">
          <select aria-label="Layer to animate" className="motion-input" value={layerId} onChange={(event) => setLayerId(event.target.value)}><option value="">Choose a layer…</option>{scene.layers.map((item, index) => <option key={item.id} value={item.id}>{index + 1}. {item.label}</option>)}</select>
          {layerId && <>
            <p className="text-[10px] text-[var(--text-secondary)]">Move the timeline to a time, then drag a slider. A keyframe is added there automatically.</p>
            {MOTION_SLIDERS.map((field) => <label key={field.key} className={label}><span className="w-14 shrink-0">{field.name}</span>
              <LiveInput key={`${layerId}-${field.key}`} type="range" min={field.min} max={field.max} step={field.step} value={Math.round(motion[field.key] * 100) / 100} onCommit={(value) => setMotion(field.key, Number(value))} className="min-w-0 flex-1" />
              <span className="w-10 text-right">{Math.round(motion[field.key] * 100) / 100}{field.unit}</span></label>)}
            {keys.length > 0 && <div className="flex flex-wrap items-center gap-1.5">{keys.map((key, index) => <span key={`${index}-${key.t}`} className={`inline-flex items-center overflow-hidden rounded-full border text-[10px] ${Math.abs(key.t - currentTime) < 0.05 ? 'border-primary text-primary' : 'border-[var(--card-border)] text-[var(--text-secondary)]'}`}>
              <button type="button" className="px-2 py-0.5" onClick={() => onSeek(key.t)} title="Go to this keyframe">{key.t.toFixed(1)}s</button>
              <button type="button" aria-label={`Delete keyframe at ${key.t.toFixed(1)}s`} className="border-l border-[var(--card-border)] px-1.5 py-0.5" onClick={() => saveKeys(keys.length > 1 ? keys.filter((_, at) => at !== index) : null)}>×</button></span>)}
              <button type="button" className={link} onClick={() => saveKeys(null)}>Clear all</button></div>}
          </>}
        </div>}

        {tab === 'Speed' && <div className="space-y-1.5">
          <div className="flex flex-wrap gap-1">{SPEEDS.map((speed) => <button key={speed} type="button" aria-pressed={scene.speed === speed} onClick={() => { if (speed !== scene.speed) onSpeed(setSpeed(html, speed), Math.max(1, Math.min(60, Math.round(duration * scene.speed / speed * 100) / 100))); }} className={`rounded-md border px-2 py-1 text-[10px] ${scene.speed === speed ? 'border-primary text-primary' : 'border-[var(--card-border)]'}`}>{speed}×</button>)}</div>
          <p className="text-[10px] text-[var(--text-secondary)]">Applies to the exported video. The duration changes with it, now {duration}s (1 to 60s).</p>
        </div>}

        {tab === 'Background' && <div className="space-y-2">
          <select aria-label="Background type" className="motion-input" value={background.type} onChange={(event) => paint({ type: event.target.value as SceneBackground['type'] })}><option value="original">As designed</option><option value="solid">Solid colour</option><option value="gradient">Gradient</option><option value="none">None (transparent)</option></select>
          {(background.type === 'solid' || background.type === 'gradient') && <div className="flex items-center gap-2">
            <LiveInput aria-label="Background colour" type="color" className="motion-color h-8 w-8" value={background.from} onCommit={(value) => paint({ from: value })} />
            {background.type === 'gradient' && <><LiveInput aria-label="Second background colour" type="color" className="motion-color h-8 w-8" value={background.to} onCommit={(value) => paint({ to: value })} /><LiveInput aria-label="Gradient angle" type="range" min={0} max={360} step={5} className="min-w-0 flex-1" value={background.angle} onCommit={(value) => paint({ angle: Number(value) })} /></>}
          </div>}
          <p className="text-[10px] text-[var(--text-secondary)]">If the design has its own full-screen background layer, hide it under Layers. MP4 and MOV cannot store transparency.</p>
        </div>}
      </fieldset>}
    </section>
  );
}
