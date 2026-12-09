import { REGION_SETS, sampleCsvForRegions, type RegionSetId } from '../utils/regionSets';
import { useMemo, useRef, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import type { DataClassing, DataLayerConfig, DataLayerMode, WorldCountryFeature } from '../types/map';
import {
  DATA_PALETTES,
  SAMPLE_CSV,
  computeDataStats,
  importDataText,
  paletteColorAt,
} from '../utils/dataLayer';

interface DataPanelProps {
  dataLayer: DataLayerConfig;
  worldCountries: WorldCountryFeature[];
  onChange: (patch: Partial<DataLayerConfig>) => void;
  onReplace: (next: DataLayerConfig) => void;
  onClear: () => void;
  onAiGenerate: (prompt: string) => Promise<{ message: string; warning?: string }>;
  onRegionSetChange: (id: RegionSetId) => void;
}

const inputCls =
  'w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2.5 py-1.5 text-xs text-[#DCE5DC] placeholder:text-[#859489] focus:outline-none focus:border-[#16C784]';

function Slider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#BBCABE]">{label}</span>
        <span className="font-mono text-[#DCE5DC]">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-[#16C784] cursor-pointer"
      />
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between py-0.5 text-xs text-[#DCE5DC] cursor-pointer">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-[#16C784] w-4 h-4 cursor-pointer"
      />
    </label>
  );
}

export function DataPanel({ dataLayer, worldCountries, onChange, onReplace, onClear, onAiGenerate, onRegionSetChange }: DataPanelProps) {
  const regionSet = dataLayer.regionSet ?? 'world';
  const sampleCsv = regionSet === 'world' ? SAMPLE_CSV : sampleCsvForRegions(worldCountries);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const hasData = dataLayer.rows.length > 0;

  const stats = useMemo(
    () => (hasData ? computeDataStats(dataLayer, worldCountries) : null),
    [dataLayer, worldCountries, hasData]
  );

  const applyImport = (text: string, filename: string, sourceName: string) => {
    try {
      const result = importDataText(text, filename);
      onReplace({
        ...dataLayer,
        enabled: true,
        rows: result.rows,
        mode: result.mode,
        sourceName,
        title: dataLayer.title || result.valueLabel.charAt(0).toUpperCase() + result.valueLabel.slice(1),
      });
      setMessage({
        kind: 'ok',
        text: [`${result.rows.length} rows loaded.`, ...result.warnings].join(' '),
      });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not read this file.' });
    }
  };

  const handleFile = async (file: File) => {
    if (file.size > 8 * 1024 * 1024) {
      setMessage({ kind: 'error', text: 'File is larger than 8 MB.' });
      return;
    }
    applyImport(await file.text(), file.name, file.name);
  };

  const downloadTemplate = () => {
    const blob = new Blob([sampleCsv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'map-studio-data-template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const modes: { id: DataLayerMode; label: string }[] = [
    { id: 'choropleth', label: 'Regions' },
    { id: 'bubble', label: 'Bubbles' },
    { id: 'heat', label: 'Heat' },
  ];

  const runAi = async () => {
    const text = aiPrompt.trim();
    if (!text || aiBusy) return;
    setAiBusy(true);
    setAiNote(null);
    try {
      const res = await onAiGenerate(text);
      setAiNote({ kind: 'ok', text: [res.message, res.warning].filter(Boolean).join(' ') });
    } catch (err) {
      setAiNote({ kind: 'error', text: err instanceof Error ? err.message : 'The AI request failed.' });
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="font-display text-[13px] font-semibold tracking-[0.1px] text-[#DCE5DC]">
          Describe your map
        </div>
        <textarea
          value={aiPrompt}
          onChange={(e) => setAiPrompt(e.target.value)}
          rows={3}
          maxLength={600}
          placeholder="e.g. SAARC countries in green, Bangladesh in orange, title SAARC Region"
          className={`${inputCls} resize-none leading-snug`}
        />
        <button
          type="button"
          onClick={() => void runAi()}
          disabled={aiBusy || aiPrompt.trim().length === 0}
          className="w-full rounded-[8px] bg-[#16C784] px-2.5 py-1.5 text-xs font-semibold text-[#003822] hover:bg-[#27E39A] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {aiBusy ? 'Working…' : 'Generate map (1 credit)'}
        </button>
        {aiNote && (
          <div
            className={`rounded-[8px] border px-2.5 py-1.5 text-[11px] leading-snug ${
              aiNote.kind === 'ok'
                ? 'border-[#1E5239] bg-[#16C784]/10 text-[#8EC4A4]'
                : 'border-[#7F1A10] bg-[#D13B2B]/10 text-[#F0786B]'
            }`}
          >
            {aiNote.text}
          </div>
        )}
        <p className="text-[11px] leading-snug text-[#859489]">
          The AI picks countries, colors and a title. It does not create numbers, so use Import for real data.
        </p>
      </div>

      <div className="space-y-2.5 border-t border-[#3C4A41] pt-3">
        <div className="font-display text-[13px] font-semibold tracking-[0.1px] text-[#DCE5DC]">
          Data Layer
        </div>
        <p className="text-[11px] leading-relaxed text-[#859489]">
          Import a CSV or GeoJSON file. Use <span className="font-mono text-[#BBCABE]">country, value</span> to color
          countries, or <span className="font-mono text-[#BBCABE]">lat, lon, value</span> for bubbles and heat maps.
        </p>

        <input
          ref={fileRef}
          type="file"
          accept=".csv,.tsv,.txt,.json,.geojson"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = '';
          }}
        />
        <label className="block space-y-1">
          <span className="text-[11px] text-[#BBCABE]">Regions</span>
          <select
            value={regionSet}
            onChange={(e) => onRegionSetChange(e.target.value as RegionSetId)}
            className={inputCls}
          >
            {REGION_SETS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
                {s.count ? ` (${s.count})` : ''}
              </option>
            ))}
          </select>
          {regionSet !== 'world' && (
            <span className="block text-[10px] leading-snug text-[#859489]">
              Match rows by name (e.g. Chattogram, Rajshahi). Boundaries: geoBoundaries, CC BY 4.0.
            </span>
          )}
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-[8px] bg-[#16C784] px-2.5 py-1.5 text-xs font-semibold text-[#003822] hover:bg-[#27E39A] transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import file
          </button>
          <button
            type="button"
            onClick={() => applyImport(sampleCsv, 'sample.csv', 'Sample data')}
            className="rounded-[8px] border border-[#3C4A41] bg-[#1A211C] px-2.5 py-1.5 text-xs text-[#DCE5DC] hover:border-[#16C784] transition-colors cursor-pointer"
          >
            Load sample
          </button>
        </div>
        <button
          type="button"
          onClick={downloadTemplate}
          className="text-[11px] text-[#47E49E] hover:underline cursor-pointer"
        >
          Download CSV template
        </button>

        {message && (
          <div
            className={`rounded-[8px] border px-2.5 py-1.5 text-[11px] leading-snug ${
              message.kind === 'ok'
                ? 'border-[#1E5239] bg-[#16C784]/10 text-[#8EC4A4]'
                : 'border-[#7F1A10] bg-[#D13B2B]/10 text-[#F0786B]'
            }`}
          >
            {message.text}
          </div>
        )}
      </div>

      {hasData && stats && (
        <>
          <div className="space-y-2.5 border-t border-[#3C4A41] pt-3">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#DCE5DC] truncate">
                  {dataLayer.sourceName || 'Imported data'}
                </div>
                <div className="text-[11px] text-[#859489]">
                  {dataLayer.rows.length} rows
                  {dataLayer.mode === 'choropleth'
                    ? ` · ${stats.regions.length} countries matched`
                    : ` · ${stats.points.length} points`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setMessage(null);
                }}
                title="Remove data"
                className="p-1.5 rounded-[6px] text-[#859489] hover:text-[#F0786B] hover:bg-[#242C27] transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {stats.unmatched.length > 0 && (
              <div className="rounded-[8px] border border-[#6B4A12] bg-[#FFB800]/10 px-2.5 py-1.5 text-[11px] leading-snug text-[#FFC24D]">
                {stats.unmatched.length} name{stats.unmatched.length === 1 ? '' : 's'} not matched:{' '}
                {stats.unmatched.slice(0, 6).join(', ')}
                {stats.unmatched.length > 6 ? '…' : ''}
              </div>
            )}
            {stats.ignored > 0 && (
              <div className="text-[11px] text-[#859489]">
                {stats.ignored} coordinate row{stats.ignored === 1 ? '' : 's'} ignored in Regions mode. Use Bubbles or
                Heat.
              </div>
            )}

            <Toggle label="Show data layer" checked={dataLayer.enabled} onChange={(v) => onChange({ enabled: v })} />

            <div className="space-y-1.5">
              <span className="text-xs text-[#BBCABE] block">Style</span>
              <div className="grid grid-cols-3 gap-1 bg-[#0E1510] p-0.5 rounded-[8px] border border-[#3C4A41]">
                {modes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChange({ mode: m.id })}
                    className={`px-2 py-1 rounded-[4px] text-[11px] transition-colors duration-[120ms] cursor-pointer whitespace-nowrap ${
                      dataLayer.mode === m.id
                        ? 'bg-[#16C784] text-[#003822] font-semibold'
                        : 'text-[#BBCABE] hover:text-[#DCE5DC]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-[#3C4A41] pt-3">
            <div className="text-xs font-medium text-[#DCE5DC]">Legend &amp; labels</div>
            <input
              type="text"
              value={dataLayer.title}
              onChange={(e) => onChange({ title: e.target.value })}
              placeholder="Legend title (e.g. Population)"
              className={inputCls}
            />
            <input
              type="text"
              value={dataLayer.unit}
              onChange={(e) => onChange({ unit: e.target.value })}
              placeholder="Unit (e.g. millions, %)"
              className={inputCls}
            />
            <Toggle label="Show legend" checked={dataLayer.showLegend} onChange={(v) => onChange({ showLegend: v })} />
            <Toggle label="Show value labels" checked={dataLayer.showValues} onChange={(v) => onChange({ showValues: v })} />
          </div>

          <div className="space-y-2.5 border-t border-[#3C4A41] pt-3">
            <div className="text-xs font-medium text-[#DCE5DC]">Colors</div>
            <div className="grid grid-cols-2 gap-1.5">
              {DATA_PALETTES.map((p) => {
                const active = dataLayer.paletteId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChange({ paletteId: p.id })}
                    className={`rounded-[8px] border p-1.5 text-left transition-colors cursor-pointer ${
                      active ? 'border-[#16C784] bg-[#16C784]/10' : 'border-[#3C4A41] bg-[#1A211C] hover:border-[#859489]'
                    }`}
                  >
                    <div className="flex h-2.5 overflow-hidden rounded-[3px]">
                      {Array.from({ length: 8 }, (_, i) => (
                        <div
                          key={i}
                          className="flex-1"
                          style={{ background: paletteColorAt({ paletteId: p.id, reverse: dataLayer.reverse }, i / 7) }}
                        />
                      ))}
                    </div>
                    <div className="mt-1 text-[10px] text-[#BBCABE]">{p.name}</div>
                  </button>
                );
              })}
            </div>
            <Toggle label="Reverse colors" checked={dataLayer.reverse} onChange={(v) => onChange({ reverse: v })} />

            {dataLayer.mode === 'choropleth' && !dataLayer.rows.some((r) => r.color) && (
              <>
                <Slider
                  label="Classes"
                  value={dataLayer.classes}
                  min={3}
                  max={9}
                  step={1}
                  display={String(dataLayer.classes)}
                  onChange={(v) => onChange({ classes: v })}
                />
                <div className="grid grid-cols-2 gap-1 bg-[#0E1510] p-0.5 rounded-[8px] border border-[#3C4A41]">
                  {(
                    [
                      { id: 'quantile', label: 'Quantile' },
                      { id: 'equal', label: 'Equal range' },
                    ] as { id: DataClassing; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({ classing: opt.id })}
                      className={`px-2 py-1 rounded-[4px] text-[11px] transition-colors cursor-pointer ${
                        dataLayer.classing === opt.id
                          ? 'bg-[#16C784] text-[#003822] font-semibold'
                          : 'text-[#BBCABE] hover:text-[#DCE5DC]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </>
            )}

            <Slider
              label="Opacity"
              value={dataLayer.opacity}
              min={0.2}
              max={1}
              step={0.05}
              display={`${Math.round(dataLayer.opacity * 100)}%`}
              onChange={(v) => onChange({ opacity: v })}
            />
            {dataLayer.mode === 'bubble' && (
              <Slider
                label="Largest bubble"
                value={dataLayer.bubbleMaxRadius}
                min={10}
                max={90}
                step={1}
                display={`${dataLayer.bubbleMaxRadius}px`}
                onChange={(v) => onChange({ bubbleMaxRadius: v })}
              />
            )}
            {dataLayer.mode === 'heat' && (
              <Slider
                label="Heat radius"
                value={dataLayer.heatRadius}
                min={14}
                max={120}
                step={1}
                display={`${dataLayer.heatRadius}px`}
                onChange={(v) => onChange({ heatRadius: v })}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
