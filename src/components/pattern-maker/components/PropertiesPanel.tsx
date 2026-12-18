import React, { useMemo, useState } from 'react';
import {
  DesignElement,
  PatternSettings,
  PhysicalUnit,
  RepeatType,
} from '../types';
import {
  Layers,
  Move,
  Palette,
  LayoutGrid,
  Download,
  FlipHorizontal,
  FlipVertical,
  Copy,
  Trash2,
  ChevronsUp,
  ChevronsDown,
  ChevronUp,
  ChevronDown,
  Check,
  RotateCcw,
} from '@/components/ui/kit-icons';
import {
  ActionButton,
  ColorField,
  IconButton,
  InspectorFrame,
  LayerList,
  NumberInput,
  PresetChips,
  Row,
  SettingsSearch,
  SettingsSection,
  SliderRow,
  ToggleRow,
  type LayerListItem,
  type SettingsSearchItem,
  type TabbedPanelTab,
} from '@/components/ui/SettingsKit';
import { SegmentedToggle } from '@/components/ui/SegmentedToggle';
import { isElementCrossingEdge } from '../utils/seamlessMath';

interface PropertiesPanelProps {
  elements: DesignElement[];
  selectedElement: DesignElement | null;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  onUpdateElement: (updated: Partial<DesignElement>) => void;
  onDuplicateElement: () => void;
  onDeleteElement: () => void;
  onReorderElement: (direction: 'front' | 'back' | 'forward' | 'backward') => void;
  settings: PatternSettings;
  setSettings: React.Dispatch<React.SetStateAction<PatternSettings>>;
}

type InspectorTabId = 'layers' | 'position' | 'style' | 'layout' | 'output';

const TEXTILE_PALETTE = [
  '#1b4332',
  '#40916c',
  '#2a9d8f',
  '#0077b6',
  '#3d405b',
  '#f72585',
  '#e63946',
  '#e76f51',
  '#f4a261',
  '#e9c46a',
  '#8338ec',
  '#bc6c25',
  '#606c38',
  '#ffffff',
  '#1c1917',
];

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  elements,
  selectedElement,
  selectedId,
  setSelectedId,
  onUpdateElement,
  onDuplicateElement,
  onDeleteElement,
  onReorderElement,
  settings,
  setSettings,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTabId>('layers');

  const crossing = selectedElement
    ? isElementCrossingEdge(selectedElement, settings.artboardSize)
    : null;
  const isCrossingAny = Boolean(
    crossing && (crossing.left || crossing.right || crossing.top || crossing.bottom)
  );

  const sortedElements = useMemo(
    () => [...elements].sort((a, b) => b.zIndex - a.zIndex),
    [elements]
  );

  const layerItems: LayerListItem[] = useMemo(
    () =>
      sortedElements.map((el) => ({
        id: el.id,
        name: el.name || el.type,
        meta: el.type,
        thumbnail: (
          <div
            className="h-7 w-7 rounded border border-[var(--card-border)] flex items-center justify-center text-[12px] font-mono uppercase"
            style={{
              backgroundColor: el.fill && el.fill !== 'none' ? el.fill : 'transparent',
              color: el.fill === '#ffffff' ? '#1c1917' : '#f5f7f8',
            }}
          >
            {el.type.slice(0, 2)}
          </div>
        ),
      })),
    [sortedElements]
  );

  const searchItems: SettingsSearchItem[] = useMemo(
    () => [
      { id: 'pm-layers', label: 'Layers', tabId: 'layers', tabLabel: 'Layers' },
      { id: 'pm-x', label: 'X Position', tabId: 'position', tabLabel: 'Position' },
      { id: 'pm-y', label: 'Y Position', tabId: 'position', tabLabel: 'Position' },
      { id: 'pm-width', label: 'Width & Height', tabId: 'position', tabLabel: 'Position' },
      { id: 'pm-rotation', label: 'Rotation & Flip', tabId: 'position', tabLabel: 'Position' },
      { id: 'pm-fill', label: 'Fill Color & Palette', tabId: 'style', tabLabel: 'Style' },
      { id: 'pm-stroke', label: 'Stroke / Outline', tabId: 'style', tabLabel: 'Style' },
      { id: 'pm-opacity', label: 'Opacity', tabId: 'style', tabLabel: 'Style' },
      { id: 'pm-tile-size', label: 'Artboard Tile Size', tabId: 'layout', tabLabel: 'Layout' },
      { id: 'pm-repeat', label: 'Repeat Mode', tabId: 'layout', tabLabel: 'Layout' },
      { id: 'pm-bg', label: 'Background & Transparency', tabId: 'layout', tabLabel: 'Layout' },
      { id: 'pm-bolt', label: 'Fabric Bolt Width', tabId: 'output', tabLabel: 'Output' },
      { id: 'pm-seam', label: 'Seam Allowance & Guide', tabId: 'output', tabLabel: 'Output' },
      { id: 'pm-dpi', label: 'Export DPI', tabId: 'output', tabLabel: 'Output' },
    ],
    []
  );

  const resetPosition = () => {
    if (!selectedElement) return;
    onUpdateElement({
      rotation: 0,
      scaleX: Math.abs(selectedElement.scaleX),
      scaleY: Math.abs(selectedElement.scaleY),
    });
  };

  const resetStyle = () => {
    if (!selectedElement) return;
    onUpdateElement({ opacity: 1, strokeWidth: 0 });
  };

  const resetLayout = () => {
    setSettings((prev) => ({
      ...prev,
      repeatType: 'grid',
      backgroundTransparent: false,
      backgroundColor: '#ffffff',
    }));
  };

  const resetOutput = () => {
    setSettings((prev) => ({
      ...prev,
      fabricBoltWidth: 140,
      seamAllowance: 0,
      showBleedGuide: false,
      dpi: 300,
    }));
  };

  const tabs: TabbedPanelTab[] = [
    {
      id: 'layers',
      label: 'Layers',
      icon: <Layers className="h-4 w-4" />,
      badge: elements.length,
      content: (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">
              Layers ({elements.length})
            </span>
            {selectedElement && (
              <div className="flex items-center gap-1">
                <IconButton label="Duplicate layer" onClick={onDuplicateElement}>
                  <Copy className="h-3.5 w-3.5" />
                </IconButton>
                <IconButton label="Delete layer" onClick={onDeleteElement}>
                  <Trash2 className="h-3.5 w-3.5" />
                </IconButton>
              </div>
            )}
          </div>

          <LayerList
            items={layerItems}
            selectedId={selectedId}
            emptyState="No layers yet"
            onSelect={(id) => setSelectedId(id)}
            onDelete={(id) => {
              setSelectedId(id);
              onDeleteElement();
            }}
          />

          {selectedElement && (
            <SettingsSection title="Arrange" defaultOpen={false}>
              <div className="grid grid-cols-4 gap-1">
                <IconButton label="Bring to Front" onClick={() => onReorderElement('front')}>
                  <ChevronsUp className="h-3.5 w-3.5" />
                </IconButton>
                <IconButton label="Bring Forward" onClick={() => onReorderElement('forward')}>
                  <ChevronUp className="h-3.5 w-3.5" />
                </IconButton>
                <IconButton label="Send Backward" onClick={() => onReorderElement('backward')}>
                  <ChevronDown className="h-3.5 w-3.5" />
                </IconButton>
                <IconButton label="Send to Back" onClick={() => onReorderElement('back')}>
                  <ChevronsDown className="h-3.5 w-3.5" />
                </IconButton>
              </div>
            </SettingsSection>
          )}
        </div>
      ),
    },
    {
      id: 'position',
      label: 'Position',
      icon: <Move className="h-4 w-4" />,
      content: selectedElement ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">Transform</span>
            <IconButton label="Reset transform" onClick={resetPosition}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>

          {(selectedElement.groupName || selectedElement.sourceFormat) && (
            <div className="rounded-md border border-primary/30 bg-primary/10 px-2.5 py-2 text-[13px]">
              <div className="font-semibold text-primary">
                {selectedElement.groupName || 'Imported vector'}
              </div>
              <div className="text-[12px] text-[var(--text-secondary)]">
                {selectedElement.sourceFormat?.toUpperCase()} editable path
              </div>
            </div>
          )}

          {isCrossingAny && (
            <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/10 px-2.5 py-2 text-[13px] text-primary">
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>Auto edge stitching active</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <NumberInput
              label="X"
              value={Math.round(selectedElement.x)}
              onChange={(v) => onUpdateElement({ x: v })}
            />
            <NumberInput
              label="Y"
              value={Math.round(selectedElement.y)}
              onChange={(v) => onUpdateElement({ y: v })}
            />
            <NumberInput
              label="W"
              value={Math.round(selectedElement.width)}
              min={10}
              onChange={(v) => onUpdateElement({ width: Math.max(10, v) })}
            />
            <NumberInput
              label="H"
              value={Math.round(selectedElement.height)}
              min={10}
              onChange={(v) => onUpdateElement({ height: Math.max(10, v) })}
            />
          </div>

          <SliderRow
            label="Rotation"
            value={selectedElement.rotation}
            min={0}
            max={360}
            step={1}
            unit="°"
            onChange={(v) => onUpdateElement({ rotation: v })}
          />

          <div className="grid grid-cols-2 gap-1.5">
            <ActionButton
              label="Flip H"
              onClick={() => onUpdateElement({ scaleX: selectedElement.scaleX * -1 })}
            >
              <FlipHorizontal className="h-3.5 w-3.5" />
              <span>Flip H</span>
            </ActionButton>
            <ActionButton
              label="Flip V"
              onClick={() => onUpdateElement({ scaleY: selectedElement.scaleY * -1 })}
            >
              <FlipVertical className="h-3.5 w-3.5" />
              <span>Flip V</span>
            </ActionButton>
          </div>
        </div>
      ) : (
        <p className="py-6 text-center text-xs text-[var(--text-secondary)]">Select a layer</p>
      ),
    },
    {
      id: 'style',
      label: 'Style',
      icon: <Palette className="h-4 w-4" />,
      content: selectedElement ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">Appearance</span>
            <IconButton label="Reset style" onClick={resetStyle}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>

          <ColorField
            label="Fill"
            value={selectedElement.fill === 'none' ? '#ffffff' : selectedElement.fill}
            onChange={(v) => onUpdateElement({ fill: v })}
          />

          <div className="grid grid-cols-8 gap-1">
            {TEXTILE_PALETTE.map((col) => (
              <button
                key={col}
                type="button"
                title={col}
                aria-label={`Fill ${col}`}
                onClick={() => onUpdateElement({ fill: col })}
                style={{ backgroundColor: col }}
                className={`h-6 w-6 rounded border transition ${
                  selectedElement.fill.toLowerCase() === col.toLowerCase()
                    ? 'border-primary scale-105'
                    : 'border-[var(--card-border)] hover:scale-105'
                }`}
              />
            ))}
          </div>

          <SliderRow
            label="Opacity"
            value={Math.round(selectedElement.opacity * 100)}
            min={10}
            max={100}
            step={5}
            unit="%"
            onChange={(v) => onUpdateElement({ opacity: v / 100 })}
          />

          <SettingsSection title="Advanced" defaultOpen={false}>
            <ColorField
              label="Stroke"
              value={selectedElement.stroke === 'none' ? '#000000' : selectedElement.stroke}
              onChange={(v) => onUpdateElement({ stroke: v })}
            />
            <SliderRow
              label="Stroke width"
              value={selectedElement.strokeWidth}
              min={0}
              max={16}
              step={1}
              unit="px"
              onChange={(v) =>
                onUpdateElement({
                  strokeWidth: v,
                  stroke: selectedElement.stroke === 'none' ? '#ffffff' : selectedElement.stroke,
                })
              }
            />
          </SettingsSection>
        </div>
      ) : (
        <p className="py-6 text-center text-xs text-[var(--text-secondary)]">Select a layer</p>
      ),
    },
    {
      id: 'layout',
      label: 'Layout',
      icon: <LayoutGrid className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">Artboard & Repeat</span>
            <IconButton label="Reset layout" onClick={resetLayout}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>

          <Row label="Unit">
            <SegmentedToggle<PhysicalUnit>
              size="sm"
              value={settings.physicalUnit}
              options={[
                { id: 'cm', label: 'CM' },
                { id: 'inch', label: 'IN' },
                { id: 'mm', label: 'MM' },
              ]}
              onChange={(u) =>
                setSettings((prev) => ({
                  ...prev,
                  physicalUnit: u,
                  physicalSize:
                    u === 'inch' && prev.physicalUnit === 'cm'
                      ? +(prev.physicalSize / 2.54).toFixed(1)
                      : u === 'cm' && prev.physicalUnit === 'inch'
                      ? +(prev.physicalSize * 2.54).toFixed(1)
                      : prev.physicalSize,
                }))
              }
            />
          </Row>

          <NumberInput
            label={`Tile (${settings.physicalUnit})`}
            value={settings.physicalSize}
            min={2}
            max={100}
            step={0.5}
            onChange={(v) =>
              setSettings((prev) => ({
                ...prev,
                physicalSize: Math.min(100, Math.max(2, v)),
              }))
            }
          />

          <Row label="Repeat">
            <SegmentedToggle<RepeatType>
              size="sm"
              value={settings.repeatType}
              options={[
                { id: 'grid', label: 'Grid' },
                { id: 'half-drop', label: 'Drop' },
                { id: 'half-brick', label: 'Brick' },
              ]}
              onChange={(val) =>
                setSettings((prev) => ({ ...prev, repeatType: val }))
              }
            />
          </Row>

          <ToggleRow
            label="Transparent"
            checked={settings.backgroundTransparent}
            onChange={(checked) =>
              setSettings((prev) => ({ ...prev, backgroundTransparent: checked }))
            }
          />

          {!settings.backgroundTransparent && (
            <ColorField
              label="Base color"
              value={settings.backgroundColor}
              onChange={(v) => setSettings((prev) => ({ ...prev, backgroundColor: v }))}
            />
          )}
        </div>
      ),
    },
    {
      id: 'output',
      label: 'Output',
      icon: <Download className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">Fabric & Print</span>
            <IconButton label="Reset output" onClick={resetOutput}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>

          <PresetChips
            label="Bolt width"
            values={[110, 140, 150]}
            current={settings.fabricBoltWidth}
            unit={settings.physicalUnit}
            onPick={(w) =>
              setSettings((prev) => ({ ...prev, fabricBoltWidth: w }))
            }
          />

          <PresetChips
            label="Resolution"
            values={[150, 300, 600]}
            current={settings.dpi}
            unit=" DPI"
            onPick={(d) => setSettings((prev) => ({ ...prev, dpi: d }))}
          />

          <SettingsSection title="Advanced" defaultOpen={false}>
            <SliderRow
              label="Seam allowance"
              value={Math.min(
                settings.physicalUnit === 'inch' ? 2 : 5,
                Math.max(0, settings.seamAllowance)
              )}
              min={0}
              max={settings.physicalUnit === 'inch' ? 2 : 5}
              step={settings.physicalUnit === 'inch' ? 0.25 : 0.5}
              unit={` ${settings.physicalUnit}`}
              onChange={(v) =>
                setSettings((prev) => ({
                  ...prev,
                  seamAllowance: Math.min(
                    settings.physicalUnit === 'inch' ? 2 : 5,
                    Math.max(0, v)
                  ),
                }))
              }
            />
            <ToggleRow
              label="Seam guide"
              checked={settings.showBleedGuide}
              onChange={(checked) =>
                setSettings((prev) => ({ ...prev, showBleedGuide: checked }))
              }
            />
          </SettingsSection>
        </div>
      ),
    },
  ];

  return (
    <div className="mono-icons order-4 flex h-full shrink-0">
      <InspectorFrame
        title={selectedElement ? selectedElement.name || selectedElement.type : 'Pattern Tile'}
        subtitle={
          selectedElement
            ? selectedElement.type
            : `${settings.physicalSize}${settings.physicalUnit}`
        }
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as InspectorTabId)}
        headerActions={
          <SettingsSearch
            items={searchItems}
            onNavigate={(item) => {
              setActiveTab(item.tabId as InspectorTabId);
            }}
          />
        }
      />
    </div>
  );
};
