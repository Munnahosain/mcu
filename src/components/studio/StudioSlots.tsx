"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

/**
 * Slots let a page put content into the studio shell without owning the shell:
 * - <StudioInspector> renders into the right inspector column (desktop) or inline (mobile).
 * - <StudioTopbarActions> renders into the topbar's right-hand action area.
 */

type SlotContext = {
  inspectorEl: HTMLElement | null;
  actionsEl: HTMLElement | null;
  centerEl: HTMLElement | null;
  badgeEl: HTMLElement | null;
  inspectorOpen: boolean;
  toggleInspector: () => void;
  registerInspector: (id: string) => () => void;
};

const StudioSlotContext = createContext<SlotContext | null>(null);

export function StudioSlotsProvider({
  inspectorEl,
  actionsEl,
  centerEl,
  badgeEl,
  inspectorOpen,
  toggleInspector,
  onInspectorChange,
  children,
}: {
  inspectorEl: HTMLElement | null;
  actionsEl: HTMLElement | null;
  centerEl: HTMLElement | null;
  badgeEl: HTMLElement | null;
  inspectorOpen: boolean;
  toggleInspector: () => void;
  onInspectorChange: (hasInspector: boolean) => void;
  children: ReactNode;
}) {
  const [owners, setOwners] = useState<string[]>([]);

  const registerInspector = useCallback((id: string) => {
    setOwners((current) => (current.includes(id) ? current : [...current, id]));
    return () => setOwners((current) => current.filter((owner) => owner !== id));
  }, []);

  useEffect(() => {
    onInspectorChange(owners.length > 0);
  }, [owners.length, onInspectorChange]);

  const value = useMemo(
    () => ({ inspectorEl, actionsEl, centerEl, badgeEl, inspectorOpen, toggleInspector, registerInspector }),
    [inspectorEl, actionsEl, centerEl, badgeEl, inspectorOpen, toggleInspector, registerInspector],
  );
  return <StudioSlotContext.Provider value={value}>{children}</StudioSlotContext.Provider>;
}

const DESKTOP_QUERY = "(min-width: 1024px)";

function subscribeDesktop(callback: () => void) {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

export function useIsDesktop() {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  );
}

export function StudioInspector({
  title = "Properties",
  chip,
  footer,
  children,
}: {
  title?: string;
  chip?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const context = useContext(StudioSlotContext);
  const isDesktop = useIsDesktop();
  const id = useId();
  const usePortal = Boolean(context?.inspectorEl && isDesktop);
  const register = context?.registerInspector;

  useEffect(() => {
    if (!usePortal || !register) return;
    return register(id);
  }, [usePortal, register, id]);

  const content = (
    <>
      <div className="studio-inspector-scroll">
        <div className="studio-inspector-head">
          <span className="studio-inspector-title">{title}</span>
          {chip ? <span className="studio-mono text-[12px] text-[var(--s-on-surface-variant)]">{chip}</span> : null}
        </div>
        {children}
      </div>
      {footer ? <div className="studio-inspector-foot">{footer}</div> : null}
    </>
  );

  if (usePortal && context?.inspectorEl) return createPortal(content, context.inspectorEl);
  if (context && !isDesktop && !context.inspectorOpen) return null;
  return <div className="studio-inspector-inline">{content}</div>;
}

/** Hook for the "Inspector" button in a page's workspace bar. */
export function useInspectorToggle() {
  const context = useContext(StudioSlotContext);
  return { open: context?.inspectorOpen ?? true, toggle: context?.toggleInspector ?? (() => {}) };
}

export function StudioTopbarCenter({ children }: { children: ReactNode }) {
  const context = useContext(StudioSlotContext);
  if (!context?.centerEl) return null;
  return createPortal(children, context.centerEl);
}

export function StudioTopbarBadge({ children }: { children: ReactNode }) {
  const context = useContext(StudioSlotContext);
  if (!context?.badgeEl) return null;
  return createPortal(children, context.badgeEl);
}

export function StudioTopbarActions({ children }: { children: ReactNode }) {
  const context = useContext(StudioSlotContext);
  if (!context?.actionsEl) return null;
  return createPortal(children, context.actionsEl);
}

export function InspectorSection({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="studio-section">
      <div className="flex items-center justify-between">
        <span className="studio-section-title">{title}</span>
        {aside ? <span className="studio-mono text-[12px] text-[var(--primary)]">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

/** Workspace bar (h-10) at the top of the main column, as in the Stitch design. */
export function StudioHud({ left, right, children, showInspectorToggle = true }: { left?: ReactNode; right?: ReactNode; children?: ReactNode; showInspectorToggle?: boolean }) {
  const { open, toggle } = useInspectorToggle();
  return (
    <div className="studio-hud">
      <div className="flex min-w-0 items-center gap-3">{left}{children}</div>
      <div className="flex shrink-0 items-center gap-2">
        {right}
        {showInspectorToggle ? <button type="button" className="studio-hbtn studio-hbtn-strong" aria-pressed={open} onClick={toggle}>Inspector</button> : null}
      </div>
    </div>
  );
}

export function StudioCanvasHeader({
  title,
  count,
  right,
}: {
  title: ReactNode;
  count?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="studio-canvas-head">
      <div className="flex min-w-0 items-center gap-2">
        <h1 className="studio-canvas-title truncate">{title}</h1>
        {count !== undefined && count !== null ? <span className="studio-chip">{count}</span> : null}
      </div>
      {right ? <div className="flex shrink-0 items-center gap-2">{right}</div> : null}
    </div>
  );
}
