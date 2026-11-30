'use client';

import React, { useRef, useState } from 'react';
import {
  Search,
  Eye,
  EyeOff,
  Trash2,
  Lock,
  Unlock,
  Folder,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  Layers,
  ArrowUp,
  ArrowDown,
  AlertTriangle,
  PenTool,
  Square,
  Circle,
  Type,
  Image as ImageIcon,
  Edit2,
} from "@/components/ui/icon-compat";
import { SvgElementNode, SvgTagName, AnimationTrack } from './types';

interface LayersPanelProps {
  style?: React.CSSProperties;
  elements: SvgElementNode[];
  selectedElementId: string | null;
  selectedElementIds?: string[];
  onSelectElement: (id: string | null) => void;
  onSelectElements?: (ids: string[], primaryId: string | null) => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onRenameElement: (id: string, newName: string) => void;
  onMoveElement: (id: string, direction: 'up' | 'down') => void;
  onDeleteElement: (id: string) => void;
  tracks: AnimationTrack[];
  isSingleFlattenedPath: boolean;
}

function getElementIcon(tagName: SvgTagName, isGroup: boolean, isExpanded?: boolean) {
  if (isGroup) {
    return isExpanded ? (
      <FolderOpen className="h-3.5 w-3.5 text-amber-500 shrink-0" />
    ) : (
      <Folder className="h-3.5 w-3.5 text-amber-500 shrink-0" />
    );
  }
  switch (tagName) {
    case 'path':
      return <PenTool className="h-3.5 w-3.5 text-primary shrink-0" />;
    case 'rect':
      return <Square className="h-3.5 w-3.5 text-emerald-500 shrink-0" />;
    case 'circle':
    case 'ellipse':
      return <Circle className="h-3.5 w-3.5 text-pink-500 shrink-0" />;
    case 'text':
      return <Type className="h-3.5 w-3.5 text-cyan-500 shrink-0" />;
    case 'image':
      return <ImageIcon className="h-3.5 w-3.5 text-amber-400 shrink-0" />;
    default:
      return <Layers className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />;
  }
}

export const LayersPanel: React.FC<LayersPanelProps> = ({
  style,
  elements,
  selectedElementId,
  selectedElementIds,
  onSelectElement,
  onSelectElements,
  onToggleVisibility,
  onToggleLock,
  onRenameElement,
  onMoveElement,
  onDeleteElement,
  tracks,
  isSingleFlattenedPath,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const selectionAnchorRef = useRef<string | null>(null);
  const orderedIds: string[] = [];
  const collectIds = (nodes: SvgElementNode[]) => nodes.forEach((node) => {
    orderedIds.push(node.id);
    collectIds(node.children);
  });
  collectIds(elements);
  const setSelection = (ids: string[], primaryId: string | null) => {
    if (onSelectElements) onSelectElements(ids, primaryId);
    else onSelectElement(primaryId);
  };
  const selectLayer = (id: string, event: React.MouseEvent) => {
    const currentIds = selectedElementIds?.length ? selectedElementIds : selectedElementId ? [selectedElementId] : [];
    if (event.shiftKey && selectionAnchorRef.current) {
      const anchorIndex = orderedIds.indexOf(selectionAnchorRef.current);
      const targetIndex = orderedIds.indexOf(id);
      if (anchorIndex >= 0 && targetIndex >= 0) {
        const start = Math.min(anchorIndex, targetIndex);
        const end = Math.max(anchorIndex, targetIndex);
        const ids = orderedIds.slice(start, end + 1);
        setSelection(ids, id);
      } else onSelectElement(id);
    } else if (event.ctrlKey || event.metaKey) {
      const ids = currentIds.includes(id) ? currentIds.filter((item) => item !== id) : [...currentIds, id];
      setSelection(ids, ids.includes(id) ? id : ids.at(-1) ?? null);
    } else {
      selectionAnchorRef.current = id;
      setSelection([id], id);
    }
    selectionAnchorRef.current = id;
  };
  const groupIds: string[] = [];
  const collectGroupIds = (nodes: SvgElementNode[]) => {
    nodes.forEach((node) => {
      if (node.children.length > 0) groupIds.push(node.id);
      collectGroupIds(node.children);
    });
  };
  collectGroupIds(elements);
  const allGroupsExpanded = groupIds.every((id) => expandedGroups[id] !== false);

  const toggleGroup = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedGroups((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const startEditing = (node: SvgElementNode, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(node.id);
    setEditingText(node.name);
  };

  const commitEditing = (id: string) => {
    if (editingText.trim()) {
      onRenameElement(id, editingText.trim());
    }
    setEditingId(null);
  };

  // Check if element has animated tracks
  const hasAnimation = (elId: string): boolean => {
    return tracks.some((t) => t.elementId === elId && t.keyframes && t.keyframes.length > 0);
  };

  const renderNode = (node: SvgElementNode, depth: number = 0) => {
    const isSelected = (selectedElementIds ?? [selectedElementId]).includes(node.id);
    const isExpanded = expandedGroups[node.id] ?? true;
    const hasChildren = node.children && node.children.length > 0;
    const animated = hasAnimation(node.id);

    // Search filter
    if (searchQuery.trim()) {
      const matchSelf = node.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchChildren = node.children?.some((c) =>
        c.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
      if (!matchSelf && !matchChildren) return null;
    }

    return (
      <div key={node.id} className="flex flex-col select-none">
        <div
          onClick={(event) => selectLayer(node.id, event)}
          className={`group flex items-center justify-between py-1.5 px-2 cursor-pointer transition-all border-l-2 text-xs ${
            isSelected
              ? 'bg-primary/15 text-primary border-primary font-bold'
              : 'hover:bg-[var(--hover-bg)] text-[var(--text-secondary)] border-transparent'
          }`}
          style={{ paddingLeft: `${Math.max(8, depth * 16 + 6)}px` }}
        >
          {/* Left item details: Chevron + Icon + Name */}
          <div className="flex items-center gap-1.5 min-w-0 flex-1 mr-2">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => toggleGroup(node.id, e)}
                className="p-0.5 rounded text-[var(--text-muted)] hover:text-foreground transition-colors"
              >
                {isExpanded ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
              </button>
            ) : (
              <span className="w-3" />
            )}

            {getElementIcon(node.tagName, node.isGroup, isExpanded)}

            {/* Name / Editable input */}
            {editingId === node.id ? (
              <input
                type="text"
                value={editingText}
                autoFocus
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setEditingText(e.target.value)}
                onBlur={() => commitEditing(node.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitEditing(node.id);
                  if (e.key === 'Escape') setEditingId(null);
                }}
                className="bg-[var(--input-bg)] text-foreground px-2 py-0.5 text-xs rounded-lg border border-primary outline-none w-full"
              />
            ) : (
              <span
                onDoubleClick={(e) => startEditing(node, e)}
                className="truncate text-[11px] font-semibold tracking-tight text-foreground/90 group-hover:text-foreground"
                title={`${node.name} (<${node.tagName}>)`}
              >
                {node.name}
              </span>
            )}

            {/* Animated Indicator dot */}
            {animated && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-primary shrink-0 animate-pulse"
                title="Contains animated keyframe tracks"
              />
            )}
          </div>

          {/* Right actions: Layer reorder, Lock, Visibility */}
          <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteElement(node.id);
              }}
              className="p-1 rounded text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10"
              title={`Delete ${node.name}`}
              aria-label={`Delete ${node.name}`}
            >
              <Trash2 className="h-3 w-3" />
            </button>
            {/* Move Up/Down */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoveElement(node.id, 'up');
              }}
              className="p-1 rounded text-[var(--text-muted)] hover:text-foreground hover:bg-[var(--hover-bg)]"
              title="Move layer up"
            >
              <ArrowUp className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoveElement(node.id, 'down');
              }}
              className="p-1 rounded text-[var(--text-muted)] hover:text-foreground hover:bg-[var(--hover-bg)]"
              title="Move layer down"
            >
              <ArrowDown className="h-3 w-3" />
            </button>

            {/* Rename */}
            <button
              type="button"
              onClick={(e) => startEditing(node, e)}
              className="p-1 rounded text-[var(--text-muted)] hover:text-foreground hover:bg-[var(--hover-bg)]"
              title="Rename layer"
            >
              <Edit2 className="h-3 w-3" />
            </button>

            {/* Lock */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleLock(node.id);
              }}
              className={`p-1 rounded transition-colors ${
                node.locked ? 'text-amber-500' : 'text-[var(--text-muted)] hover:text-foreground'
              }`}
              title={node.locked ? 'Unlock element' : 'Lock element'}
            >
              {node.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
            </button>

            {/* Visibility */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleVisibility(node.id);
              }}
              className={`p-1 rounded transition-colors ${
                node.visible ? 'text-[var(--text-muted)] hover:text-foreground' : 'text-red-500'
              }`}
              title={node.visible ? 'Hide element' : 'Show element'}
            >
              {node.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            </button>
          </div>
        </div>

        {/* Render child elements if expanded */}
        {hasChildren && isExpanded && (
          <div className="flex flex-col">
            {node.children!.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside style={style} className="svg-motion-layers-panel w-64 border-r border-[var(--card-border)] bg-[var(--card-bg)] flex flex-col h-full select-none z-10 shrink-0 text-foreground transition-colors">
      {/* Header */}
      <div className="p-3 border-b border-[var(--card-border)] bg-[var(--card-bg)] flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Layers className="h-4 w-4 text-primary" />
          <span className="text-xs font-bold text-foreground tracking-wide uppercase">Layers</span>
          <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-[var(--input-bg)] text-[var(--text-secondary)] border border-[var(--card-border)]">
            {elements.length}
          </span>
        </div>

        {/* Expand/Collapse All */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setExpandedGroups(Object.fromEntries(groupIds.map((id) => [id, !allGroupsExpanded])))}
            disabled={groupIds.length === 0}
            className="text-[10px] text-[var(--text-muted)] hover:text-foreground px-2 py-0.5 rounded-lg hover:bg-[var(--hover-bg)] transition-colors font-medium"
            title={allGroupsExpanded ? 'Collapse all groups' : 'Expand all groups'}
          >
            {allGroupsExpanded ? 'Collapse' : 'Expand'}
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="px-3 py-2 border-b border-[var(--card-border)] bg-[var(--card-bg)]">
        <div className="relative flex items-center">
          <Search className="h-3.5 w-3.5 absolute left-2.5 text-[var(--text-muted)] pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search layers..."
            className="w-full bg-[var(--input-bg)] text-xs text-foreground pl-8 pr-2.5 py-1.5 rounded-xl border border-[var(--input-border)] focus:border-primary outline-none placeholder:text-[var(--text-muted)] transition-all font-medium"
          />
        </div>
      </div>

      {/* Flattened SVG Notice Banner if single vector path detected */}
      {isSingleFlattenedPath && (
        <div className="m-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-200 text-xs">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-[11px] leading-tight text-amber-600 dark:text-amber-300">
                Single Vector Object
              </p>
              <p className="text-[10px] leading-relaxed opacity-90">
                This artwork is a single path, so it moves as one object. You can still animate its
                position, scale, rotation, or use the <strong>Draw Path</strong> reveal preset.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Layer Tree List */}
      <div className="flex-1 overflow-y-auto no-scrollbar py-1">
        {elements.length === 0 ? (
          <div className="p-6 text-center text-[var(--text-muted)] text-xs flex flex-col items-center gap-2">
            <Layers className="h-8 w-8 text-[var(--text-muted)] opacity-50 stroke-[1.5]" />
            <p className="font-semibold">No layers detected</p>
            <p className="text-[10px]">Upload an SVG to begin.</p>
          </div>
        ) : (
          elements.map((el) => renderNode(el, 0))
        )}
      </div>

      {/* Footer Info */}
      <div className="p-2.5 border-t border-[var(--card-border)] bg-[var(--card-bg)] text-[10px] text-[var(--text-muted)] flex items-center justify-between font-medium">
        <span>Double-click to rename</span>
        <span>Drag / Arrow to nudge</span>
      </div>
    </aside>
  );
};

export default LayersPanel;
