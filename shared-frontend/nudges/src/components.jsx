import React, { useEffect, useRef, useState } from 'react';
import { useNudges } from './NudgeContext';

/**
 * Floating dismissible popup card for the single highest-priority active nudge
 * on the current screen. Stays on the same page without shifting layout.
 */
export function NudgeBanner({ className = '' }) {
  const { activeNudge, dismiss, complete, context } = useNudges();
  if (!activeNudge) return null;

  const action =
    typeof activeNudge.action === 'function' ? activeNudge.action(context) : activeNudge.action;

  return (
    <div
      role="status"
      className={`print:hidden fixed bottom-5 right-5 z-40 w-[calc(100%-2.5rem)] max-w-sm rounded-2xl border border-accent/30 bg-surface p-4 text-xs text-ink shadow-xl ring-1 ring-ink/5 ${className}`}
    >
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-surface"
        >
          i
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold text-ink">{activeNudge.title}</p>
            <button
              type="button"
              onClick={() => dismiss(activeNudge.id)}
              aria-label="Dismiss tip"
              className="-mr-1 -mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface-subtle hover:text-ink"
            >
              ✕
            </button>
          </div>
          {activeNudge.body && (
            <p className="mt-1 leading-relaxed text-ink-muted">{activeNudge.body}</p>
          )}
          <div className="mt-3 flex items-center justify-end gap-2">
            {action && action.label && (
              <button
                type="button"
                onClick={() => {
                  complete(activeNudge.id);
                  action.onClick?.(context);
                }}
                className="min-h-8 rounded-full bg-accent px-3 text-xs font-medium text-surface hover:brightness-95"
              >
                {action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(activeNudge.id)}
              className="min-h-8 rounded-full border border-border bg-surface px-3 text-xs font-medium text-ink-muted hover:text-ink"
            >
              Got it
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Quiet pull-based beacon (subtle pulsing dot) next to a control.
 * Opens a small popover only when clicked; never auto-blocks UI.
 */
export function NudgeBeacon({ tipId, align = 'right', className = '' }) {
  const { tips, tipsEnabled, isTipDone, dismiss } = useNudges();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const tip = tips.find((t) => t.id === tipId);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open]);

  if (!tip || !tipsEnabled || isTipDone(tipId)) return null;

  return (
    <span ref={wrapRef} className={`print:hidden relative inline-flex items-center ${className}`}>
      <button
        type="button"
        aria-label={tip.title}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="relative inline-flex h-4 w-4 items-center justify-center rounded-full focus:outline-none"
      >
        <span className="absolute inline-flex h-3 w-3 animate-ping rounded-full bg-accent opacity-50" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
      </button>

      {open && (
        <div
          className={`absolute top-full z-50 mt-2 w-64 rounded-xl border border-border bg-surface p-3 text-left text-xs shadow-lg ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold text-ink">{tip.title}</p>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                dismiss(tip.id);
              }}
              aria-label="Dismiss tip"
              className="-mr-1 -mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface-subtle hover:text-ink"
            >
              ✕
            </button>
          </div>
          {tip.body && <p className="mt-1 leading-relaxed text-ink-muted">{tip.body}</p>}
          <div className="mt-2.5 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                dismiss(tip.id);
              }}
              className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-medium text-surface hover:brightness-95"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </span>
  );
}

/**
 * Compact ? button for the app header that toggles the floating Help popup.
 */
export function HelpButton({ className = '' }) {
  const { helpOpen, setHelpOpen } = useNudges();
  return (
    <button
      type="button"
      data-nudge-help-trigger="true"
      onClick={() => setHelpOpen((v) => !v)}
      aria-label="Help & tips for this screen"
      aria-expanded={helpOpen}
      title="Help & tips"
      className={`print:hidden inline-flex min-h-9 min-w-9 items-center justify-center rounded-full border text-xs font-bold transition-colors ${
        helpOpen
          ? 'border-accent bg-accent-soft text-accent'
          : 'border-border bg-surface text-ink-muted hover:bg-surface-subtle hover:text-ink'
      } ${className}`}
    >
      ?
    </button>
  );
}

/**
 * Floating dismissible popup card anchored below the header (stays on the same
 * page with no full-screen backdrop) showing all tips for the current screen.
 */
export function HelpDrawer({ screenLabel = '' }) {
  const {
    helpOpen,
    setHelpOpen,
    screen,
    screenTips,
    store,
    tipsEnabled,
    setTipsEnabled,
    resetAppTips,
  } = useNudges();
  const cardRef = useRef(null);

  useEffect(() => {
    if (!helpOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setHelpOpen(false);
    };
    const onPointerDown = (e) => {
      if (cardRef.current?.contains(e.target)) return;
      if (e.target?.closest?.('[data-nudge-help-trigger="true"]')) return;
      setHelpOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [helpOpen, setHelpOpen]);

  if (!helpOpen) return null;

  const heading = screenLabel || (screen ? `${screen.charAt(0).toUpperCase()}${screen.slice(1)}` : 'Help');

  return (
    <aside
      ref={cardRef}
      role="dialog"
      aria-label="Help and tips"
      className="print:hidden fixed right-4 top-16 z-50 flex max-h-[75dvh] w-[calc(100%-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl ring-1 ring-ink/5"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">
            Quick Guide
          </p>
          <h2 className="text-sm font-bold text-ink">{heading}</h2>
        </div>
        <button
          type="button"
          onClick={() => setHelpOpen(false)}
          aria-label="Close help"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-surface-subtle hover:text-ink"
        >
          ✕
        </button>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3">
        {screenTips.length === 0 ? (
          <p className="text-xs text-ink-muted">No tips registered for this screen yet.</p>
        ) : (
          screenTips.map((tip) => {
            const st = store.states?.[tip.id];
            return (
              <div
                key={tip.id}
                className="rounded-xl border border-border bg-surface-subtle/40 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-xs font-semibold text-ink">{tip.title}</h3>
                  {st && (
                    <span className="shrink-0 rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] font-medium text-ink-muted">
                      {st === 'completed' ? 'Done' : 'Seen'}
                    </span>
                  )}
                </div>
                {tip.body && (
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">{tip.body}</p>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="space-y-2.5 border-t border-border bg-surface-subtle/40 px-4 py-3 text-xs">
        <label className="flex cursor-pointer items-center justify-between gap-2">
          <span className="font-medium text-ink">Show proactive tips</span>
          <input
            type="checkbox"
            checked={tipsEnabled}
            onChange={(e) => setTipsEnabled(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-accent"
          />
        </label>
        <button
          type="button"
          onClick={() => resetAppTips()}
          className="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted hover:border-accent hover:text-ink"
        >
          Reset dismissed tips
        </button>
      </div>
    </aside>
  );
}
