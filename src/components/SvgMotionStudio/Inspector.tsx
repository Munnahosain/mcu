'use client';

import React, { useState, useMemo } from 'react';
import {
  Link,
  Unlink,
  Trash2,
  Copy,
  FastForward,
  Rewind,
} from "@/components/ui/icon-compat";
import SegmentedToggle from '@/components/ui/SegmentedToggle';
import {
  ActionButton,
  ColorField,
  IconButton,
  KeyframeButton,
  NumberInput,
  PresetChips,
  ScrubField,
  SettingsSection,
  SliderRow,
  TextField,
  ToggleRow,
} from '@/components/ui/SettingsKit';
import {
  ProjectState,
  AnimProperty,
  EasingType,
  Keyframe,
} from './types';
import { computeElementStylesAtTime } from './animationEngine';
import { ANIMATION_PRESETS } from './presets';
import { findElementById } from './svgParser';
import { DEFAULT_DURATION, DEFAULT_FPS } from './constants';
import {
  EASING_PRESETS,
  getAdjacentKeyframes,
  hasKeyframeAtTime,
} from './keyframeManager';

interface InspectorProps {
  style?: React.CSSProperties;
  project: ProjectState;
  selectedElementId: string | null;
  selectedKeyframeId: string | null;
  onUpdateDocumentSettings: (settings: Partial<ProjectState['document']>) => void;
  onUpdateTransformProperty: (elementId: string, property: AnimProperty, value: number | string) => void;
  onToggleKeyframe: (elementId: string, property: AnimProperty) => void;
  onApplyPreset: (elementId: string, presetId: string) => void;
  onUpdateKeyframe: (keyframeId: string, updates: Partial<Keyframe>) => void;
  onDeleteKeyframe: (keyframeId: string) => void;
  onDuplicateKeyframe: (keyframeId: string) => void;
  onRenameElement: (elementId: string, newName: string) => void;
  onUpdateElementFill: (elementId: string, fill: string) => void;
  onUpdateElementText: (elementId: string, text: string) => void;
  autoKeyframe: boolean;
  onToggleAutoKeyframe: () => void;
  onRecordAllTransforms: (elementId: string) => void;
  onApplyEasingToTransforms: (elementId: string, easing: EasingType) => void;
  onSeek: (time: number) => void;
}

const FRAME_RATES = [12, 24, 30, 60];
const ORIGIN_POINTS = [
  { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 },
  { x: 0, y: 50 }, { x: 50, y: 50 }, { x: 100, y: 50 },
  { x: 0, y: 100 }, { x: 50, y: 100 }, { x: 100, y: 100 },
];
const DEFAULT_CANVAS = { width: 800, height: 600 };

/** Grid of easing curve buttons. Curve icon only; the name is in the tooltip. */
function EaseGrid({
  presets,
  activeId,
  onPick,
}: {
  presets: typeof EASING_PRESETS;
  activeId?: EasingType;
  onPick: (id: EasingType) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1" role="group" aria-label="Easing">
      {presets.map((preset) => {
        const active = activeId === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => onPick(preset.id)}
            title={`${preset.label}: ${preset.description}`}
            aria-label={preset.label}
            aria-pressed={active}
            className={`flex h-8 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              active
                ? 'border-primary/50 bg-primary/15 text-primary'
                : 'border-[var(--card-border)] text-[var(--text-secondary)] hover:border-primary/40 hover:text-foreground'
            }`}
          >
            <svg className="h-5 w-5 fill-none stroke-current stroke-[1.6]" viewBox="0 0 20 20" aria-hidden="true">
              <path d={preset.curveSvgPath} />
            </svg>
          </button>
        );
      })}
    </div>
  );
}

export const Inspector: React.FC<InspectorProps> = ({
  style,
  project,
  selectedElementId,
  selectedKeyframeId,
  onUpdateDocumentSettings,
  onUpdateTransformProperty,
  onToggleKeyframe,
  onApplyPreset,
  onUpdateKeyframe,
  onDeleteKeyframe,
  onDuplicateKeyframe,
  onRenameElement,
  onUpdateElementFill,
  onUpdateElementText,
  autoKeyframe,
  onToggleAutoKeyframe,
  onRecordAllTransforms,
  onApplyEasingToTransforms,
  onSeek,
}) => {
  const [scaleLocked, setScaleLocked] = useState(true);

  const selectedNode = selectedElementId
    ? findElementById(project.elements, selectedElementId)
    : null;

  // Selected element computed style at current time
  const currentStyles = selectedElementId
    ? computeElementStylesAtTime(
        project.tracks,
        selectedElementId,
        project.currentTime,
        selectedNode?.initialTransform,
        selectedNode?.initialAppearance
      )
    : null;

  // Check if property has keyframe at current playhead
  const hasKeyframe = (prop: AnimProperty): boolean => {
    if (!selectedElementId) return false;
    return hasKeyframeAtTime(project.tracks, selectedElementId, prop, project.currentTime);
  };
  const hasAnimatedTrack = (prop: AnimProperty): boolean =>
    Boolean(selectedElementId && project.tracks.some(
      (track) => track.elementId === selectedElementId && track.property === prop && track.keyframes.length > 0
    ));

  // Adjacent keyframes for selected element
  const adjacent = useMemo(() => {
    return getAdjacentKeyframes(project.tracks, selectedElementId, project.currentTime);
  }, [project.tracks, selectedElementId, project.currentTime]);

  // Find selected keyframe object if any
  let activeKeyframe: { trackProperty: AnimProperty; kf: Keyframe } | null = null;
  if (selectedKeyframeId) {
    for (const trk of project.tracks) {
      const found = trk.keyframes.find((k) => k.id === selectedKeyframeId);
      if (found) {
        activeKeyframe = { trackProperty: trk.property, kf: found };
        break;
      }
    }
  }

  const asideClass =
    'svg-motion-inspector w-80 border-l border-[var(--card-border)] bg-[var(--card-bg)] text-foreground flex flex-col h-full min-h-0 select-none z-10 shrink-0 transition-colors';

  /* ================================================================ */
  /* Document settings (nothing selected)                              */
  /* ================================================================ */
  if (!selectedNode || !currentStyles) {
    const doc = project.document;
    return (
      <aside style={style} className={asideClass}>
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--card-border)] px-3">
          <span className="text-[12px] font-semibold text-foreground">Document</span>
          <span className="font-mono text-[10px] text-[var(--text-muted)]">{doc.fps} FPS</span>
        </div>

        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto text-xs">
          <SettingsSection
            title="Canvas"
            onReset={() =>
              onUpdateDocumentSettings({
                viewBox: { ...doc.viewBox, ...DEFAULT_CANVAS },
              })
            }
          >
            <div className="flex items-center gap-2">
              <NumberInput
                label="Canvas width"
                prefix="W"
                value={doc.viewBox.width}
                onChange={(value) =>
                  onUpdateDocumentSettings({ viewBox: { ...doc.viewBox, width: value || DEFAULT_CANVAS.width } })
                }
              />
              <NumberInput
                label="Canvas height"
                prefix="H"
                value={doc.viewBox.height}
                onChange={(value) =>
                  onUpdateDocumentSettings({ viewBox: { ...doc.viewBox, height: value || DEFAULT_CANVAS.height } })
                }
              />
            </div>
          </SettingsSection>

          <SettingsSection
            title="Timeline"
            onReset={() => onUpdateDocumentSettings({ duration: DEFAULT_DURATION, fps: DEFAULT_FPS, loop: true })}
          >
            <SliderRow
              label="Duration"
              value={doc.duration}
              min={0.5}
              max={60}
              step={0.5}
              unit="s"
              onChange={(value) => onUpdateDocumentSettings({ duration: value || DEFAULT_DURATION })}
            />
            <SegmentedToggle<number>
              options={FRAME_RATES.map((fps) => ({ id: fps, label: String(fps), ariaLabel: `${fps} FPS` }))}
              value={doc.fps}
              onChange={(fps) => onUpdateDocumentSettings({ fps })}
              size="sm"
              className="w-full"
              ariaLabel="Frame rate"
            />
            <ToggleRow
              label="Loop playback"
              checked={doc.loop}
              onChange={(loop) => onUpdateDocumentSettings({ loop })}
            />
          </SettingsSection>
        </div>
      </aside>
    );
  }

  /* ================================================================ */
  /* Element settings (a layer is selected)                            */
  /* ================================================================ */
  const id = selectedNode.id;
  const initial = selectedNode.initialTransform;
  const initialOpacity =
    selectedNode.initialAppearance?.opacity === undefined ? 100 : selectedNode.initialAppearance.opacity * 100;
  const setProp = (property: AnimProperty, value: number) => onUpdateTransformProperty(id, property, value);
  const setScale = (axis: 'scaleX' | 'scaleY', value: number) => {
    setProp(axis, value);
    if (scaleLocked) setProp(axis === 'scaleX' ? 'scaleY' : 'scaleX', value);
  };
  const keyframeToggle = (label: string, ...props: AnimProperty[]) => (
    <KeyframeButton
      label={`Toggle ${label} keyframe at the playhead`}
      animated={props.some(hasAnimatedTrack)}
      atPlayhead={props.some(hasKeyframe)}
      onClick={() => props.forEach((p) => onToggleKeyframe(id, p))}
    />
  );

  const hasAppearanceExtras =
    Boolean(selectedNode.initialAppearance?.fill || selectedNode.initialAppearance?.stroke) ||
    selectedNode.tagName === 'text';

  return (
    <aside style={style} className={asideClass}>
      {/* Layer header */}
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--card-border)] px-3">
        <input
          type="text"
          value={selectedNode.name}
          onChange={(e) => onRenameElement(id, e.target.value)}
          aria-label="Layer name"
          title="Edit layer name"
          className="h-7 min-w-0 flex-1 truncate rounded-lg border border-transparent bg-transparent px-1.5 text-xs font-semibold text-foreground outline-none hover:border-[var(--input-border)] focus:border-primary focus:bg-[var(--input-bg)]"
        />
        <span className="shrink-0 rounded-md border border-[var(--card-border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
          &lt;{selectedNode.tagName}&gt;
        </span>
      </div>

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto text-xs">
        {/* Keyframes */}
        <SettingsSection title="Keyframes">
          <ToggleRow label="Auto keyframe" checked={autoKeyframe} onChange={onToggleAutoKeyframe} />
          <div className="flex items-center gap-1.5">
            <ActionButton
              label="Record keyframes for scale, rotation, opacity and position at the playhead"
              onClick={() => onRecordAllTransforms(id)}
            >
              <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
                <path d="M6 1 11 6 6 11 1 6Z" fill="currentColor" />
              </svg>
              <span>Keyframe all</span>
            </ActionButton>
            <IconButton
              label="Previous keyframe (J)"
              disabled={adjacent.prevTime === null}
              onClick={() => {
                if (adjacent.prevTime !== null) onSeek(adjacent.prevTime);
              }}
            >
              <Rewind className="h-3.5 w-3.5" />
            </IconButton>
            <IconButton
              label="Next keyframe (K)"
              disabled={adjacent.nextTime === null}
              onClick={() => {
                if (adjacent.nextTime !== null) onSeek(adjacent.nextTime);
              }}
            >
              <FastForward className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <EaseGrid presets={EASING_PRESETS.slice(0, 6)} onPick={(easing) => onApplyEasingToTransforms(id, easing)} />
        </SettingsSection>

        {/* Selected keyframe */}
        {activeKeyframe && (
          <SettingsSection title={`Keyframe: ${activeKeyframe.trackProperty}`}>
            <div className="flex items-center justify-end gap-1">
              <IconButton label="Duplicate keyframe (Ctrl+D)" onClick={() => onDuplicateKeyframe(activeKeyframe!.kf.id)}>
                <Copy className="h-3.5 w-3.5" />
              </IconButton>
              <IconButton label="Delete keyframe (Del)" onClick={() => onDeleteKeyframe(activeKeyframe!.kf.id)}>
                <Trash2 className="h-3.5 w-3.5" />
              </IconButton>
            </div>
            <div className="flex items-center gap-2">
              <NumberInput
                label="Keyframe time in seconds"
                prefix="T"
                unit="s"
                step={0.05}
                value={Math.round(activeKeyframe.kf.time * 100) / 100}
                onChange={(time) => onUpdateKeyframe(activeKeyframe!.kf.id, { time: time || 0 })}
              />
              <NumberInput
                label="Keyframe value"
                prefix="V"
                value={Number(activeKeyframe.kf.value) || 0}
                onChange={(value) => onUpdateKeyframe(activeKeyframe!.kf.id, { value: value || 0 })}
              />
            </div>
            <SegmentedToggle<NonNullable<Keyframe['interpolation']>>
              options={[
                { id: 'linear', label: 'Linear' },
                { id: 'bezier', label: 'Bezier' },
                { id: 'hold', label: 'Hold' },
              ]}
              value={activeKeyframe.kf.interpolation ?? (activeKeyframe.kf.easing === 'linear' ? 'linear' : 'bezier')}
              onChange={(interpolation) => {
                const keyframeId = activeKeyframe!.kf.id;
                if (interpolation === 'linear') {
                  onUpdateKeyframe(keyframeId, { interpolation, easing: 'linear' });
                } else if (interpolation === 'hold') {
                  onUpdateKeyframe(keyframeId, { interpolation });
                } else {
                  const easing = activeKeyframe!.kf.easing === 'linear' ? 'cubicBezier' : activeKeyframe!.kf.easing;
                  onUpdateKeyframe(keyframeId, {
                    interpolation,
                    easing,
                    ...(easing === 'cubicBezier' && !activeKeyframe!.kf.bezier
                      ? { bezier: [0.25, 0.1, 0.25, 1] }
                      : {}),
                  });
                }
              }}
              size="sm"
              className="w-full"
              ariaLabel="Keyframe interpolation"
            />
            <EaseGrid
              presets={EASING_PRESETS}
              activeId={activeKeyframe.kf.easing}
              onPick={(easing) =>
                onUpdateKeyframe(activeKeyframe!.kf.id, {
                  easing,
                  interpolation: easing === 'linear' ? 'linear' : 'bezier',
                })
              }
            />
          </SettingsSection>
        )}

        {/* Position */}
        <SettingsSection
          title="Position"
          onReset={() => {
            setProp('x', initial?.x ?? 0);
            setProp('y', initial?.y ?? 0);
          }}
        >
          <div className="flex items-center gap-2">
            <ScrubField
              label="Position X"
              prefix="X"
              value={Math.round(currentStyles.x)}
              onChange={(value) => setProp('x', value)}
              trailing={keyframeToggle('Position X', 'x')}
            />
            <ScrubField
              label="Position Y"
              prefix="Y"
              value={Math.round(currentStyles.y)}
              onChange={(value) => setProp('y', value)}
              trailing={keyframeToggle('Position Y', 'y')}
            />
          </div>
        </SettingsSection>

        {/* Scale */}
        <SettingsSection
          title="Scale"
          onReset={() => {
            setProp('scaleX', initial?.scaleX ?? 100);
            setProp('scaleY', initial?.scaleY ?? 100);
          }}
        >
          <SliderRow
            label="Scale"
            value={Math.round(currentStyles.scaleX)}
            min={0}
            max={250}
            numberMax={500}
            unit="%"
            onChange={(value) => setScale('scaleX', value)}
            trailing={keyframeToggle('Scale', 'scaleX', 'scaleY')}
          />
          <PresetChips
            label="Scale presets"
            values={[0, 50, 100, 125]}
            current={currentStyles.scaleX}
            unit="%"
            onPick={(value) => {
              setProp('scaleX', value);
              setProp('scaleY', value);
            }}
          />
          <div className="flex items-center gap-1.5">
            <ScrubField
              label="Scale X"
              prefix="SX"
              value={Math.round(currentStyles.scaleX)}
              min={0}
              max={500}
              unit="%"
              onChange={(value) => setScale('scaleX', value)}
            />
            <IconButton
              label={scaleLocked ? 'Scale linked: X and Y move together' : 'Scale unlinked: X and Y are independent'}
              active={scaleLocked}
              onClick={() => setScaleLocked((v) => !v)}
            >
              {scaleLocked ? <Link className="h-3.5 w-3.5" /> : <Unlink className="h-3.5 w-3.5" />}
            </IconButton>
            <ScrubField
              label="Scale Y"
              prefix="SY"
              value={Math.round(currentStyles.scaleY)}
              min={0}
              max={500}
              unit="%"
              onChange={(value) => setScale('scaleY', value)}
            />
          </div>
        </SettingsSection>

        {/* Rotation */}
        <SettingsSection title="Rotation" onReset={() => setProp('rotation', initial?.rotation ?? 0)}>
          <SliderRow
            label="Angle"
            value={Math.round(currentStyles.rotation)}
            min={-180}
            max={180}
            numberMin={-360}
            numberMax={360}
            unit="°"
            onChange={(value) => setProp('rotation', value)}
            trailing={keyframeToggle('Rotation', 'rotation')}
          />
          <PresetChips
            label="Rotation presets"
            values={[-90, 0, 90, 180]}
            current={currentStyles.rotation}
            unit="°"
            onPick={(value) => setProp('rotation', value)}
          />
        </SettingsSection>

        {/* Appearance */}
        <SettingsSection title="Appearance" onReset={() => setProp('opacity', initialOpacity)}>
          <SliderRow
            label="Opacity"
            value={Math.round(currentStyles.opacity)}
            min={0}
            max={100}
            unit="%"
            onChange={(value) => setProp('opacity', value)}
            trailing={keyframeToggle('Opacity', 'opacity')}
          />
          <PresetChips
            label="Opacity presets"
            values={[0, 50, 100]}
            current={currentStyles.opacity}
            unit="%"
            onPick={(value) => setProp('opacity', value)}
          />
          {hasAppearanceExtras && (
            <ColorField
              label="Fill"
              value={selectedNode.initialAppearance?.fill || '#ffffff'}
              onChange={(value) => onUpdateElementFill(id, value)}
            />
          )}
          {selectedNode.tagName === 'text' && selectedNode.isTextEditable && (
            <TextField
              label="Text content"
              placeholder="Text"
              value={selectedNode.textContent || ''}
              onChange={(value) => onUpdateElementText(id, value)}
            />
          )}
          {selectedNode.tagName === 'text' && !selectedNode.isTextEditable && (
            <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">
              This text uses nested SVG formatting and cannot be edited as a single string.
            </p>
          )}
        </SettingsSection>

        {/* Origin */}
        <SettingsSection
          title="Origin"
          defaultOpen={false}
          onReset={() => {
            setProp('originX', initial?.originX ?? 50);
            setProp('originY', initial?.originY ?? 50);
          }}
        >
          <div className="flex items-center justify-between">
            <div className="grid w-16 grid-cols-3 gap-1.5" role="group" aria-label="Pivot point">
              {ORIGIN_POINTS.map((pt) => {
                const active = currentStyles.originX === pt.x && currentStyles.originY === pt.y;
                return (
                  <button
                    key={`${pt.x}-${pt.y}`}
                    type="button"
                    onClick={() => {
                      setProp('originX', pt.x);
                      setProp('originY', pt.y);
                    }}
                    aria-pressed={active}
                    title={`Origin ${pt.x}%, ${pt.y}%`}
                    aria-label={`Origin ${pt.x}%, ${pt.y}%`}
                    className={`h-4 w-4 rounded-sm border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      active
                        ? 'border-primary bg-primary'
                        : 'border-[var(--card-border)] bg-[var(--input-bg)] hover:border-primary/50'
                    }`}
                  />
                );
              })}
            </div>
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              {currentStyles.originX}%, {currentStyles.originY}%
            </span>
          </div>
        </SettingsSection>

        {/* Motion presets */}
        <SettingsSection title="Motion presets" defaultOpen={false}>
          <div className="grid grid-cols-2 gap-1.5">
            {ANIMATION_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(id, preset.id)}
                title={preset.description}
                className="h-8 truncate rounded-lg border border-[var(--card-border)] px-2 text-left text-[11px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {preset.name}
              </button>
            ))}
          </div>
        </SettingsSection>
      </div>
    </aside>
  );
};

export default Inspector;
