import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  STOP_TYPE_LABELS,
  formatDayHeading,
  formatShortDate,
  parseInspectParam,
} from '../../workspace/tripModel';
import DetailsTab from './DetailsTab';
import CommentsTab from './CommentsTab';
import FilesTab from './FilesTab';

function resolveTarget(vm, inspect) {
  if (!vm || !inspect) return null;
  if (inspect.type === 'trip') {
    return {
      kind: 'trip',
      entity: vm.raw,
      title: vm.raw.title || 'Trip',
      badge: 'Trip',
      commentKey: 'trip',
    };
  }
  if (inspect.type === 'leg') {
    const leg = vm.legById.get(inspect.id);
    if (!leg) return null;
    return {
      kind: 'leg',
      entity: leg,
      title: leg.name || leg.title || 'Leg',
      badge: 'Leg',
      commentKey: `leg:${leg.id}`,
    };
  }
  if (inspect.type === 'day') {
    const day = vm.dayById.get(inspect.id);
    if (!day) return null;
    return {
      kind: 'day',
      entity: day,
      title: day.title || formatDayHeading(day.date),
      badge: formatShortDate(day.date),
      commentKey: `day:${day.id}`,
    };
  }
  if (inspect.type === 'stop') {
    const stop = vm.stopById.get(inspect.id);
    if (!stop) return null;
    return {
      kind: 'stop',
      entity: stop,
      title: stop.title || 'Untitled item',
      badge: STOP_TYPE_LABELS[stop.stop_type] || 'Item',
      commentKey: `stop:${stop.id}`,
    };
  }
  if (inspect.type === 'lodging') {
    const lodging = vm.lodgingById.get(inspect.id);
    if (!lodging) return null;
    return {
      kind: 'lodging',
      entity: lodging,
      title: lodging.name || 'Lodging',
      badge: 'Stay',
      commentKey: `lodging:${lodging.id}`,
    };
  }
  if (inspect.type === 'add') {
    const day = vm.dayById.get(inspect.id);
    if (!day) return null;
    return {
      kind: 'add',
      entity: day,
      title: `Add to ${formatDayHeading(day.date)}`,
      badge: formatShortDate(day.date),
      commentKey: null,
    };
  }
  if (inspect.type === 'add-idea') {
    const leg = inspect.id ? vm.legById.get(inspect.id) : null;
    return {
      kind: 'add-idea',
      entity: leg,
      title: 'Add to Ideas',
      badge: leg ? leg.title : 'Ideas',
      commentKey: null,
    };
  }
  if (inspect.type === 'add-stay') {
    const day = inspect.id ? vm.dayById.get(inspect.id) : null;
    return {
      kind: 'add-stay',
      entity: day,
      title: day ? `Add Stay · ${formatDayHeading(day.date)}` : 'Add Stay / Hotel',
      badge: 'Stay',
      commentKey: null,
    };
  }
  return null;
}

function resolveAttachments(vm, target) {
  if (!vm || !target) return [];
  if (target.kind === 'stop' || target.kind === 'lodging') {
    return target.entity.attachments || [];
  }
  if (target.kind === 'trip') {
    return vm.documents || [];
  }
  if (target.kind === 'leg') {
    const legDayIds = new Set((vm.daysByLegId.get(target.entity.id) || []).map((d) => d.id));
    const list = [];
    for (const s of vm.allScheduledStops) {
      if (!legDayIds.has(s.day?.id)) continue;
      for (const att of s.attachments || []) {
        list.push({ ...att, entityType: 'stop', stopType: s.stop_type, entityId: s.id, entityTitle: s.title });
      }
    }
    return list;
  }
  if (target.kind === 'day') {
    const list = [];
    for (const s of target.entity.stops || []) {
      for (const att of s.attachments || []) {
        list.push({ ...att, entityType: 'stop', stopType: s.stop_type, entityId: s.id, entityTitle: s.title });
      }
    }
    for (const stay of vm.lodgingsByDayId.get(target.entity.id) || []) {
      for (const att of stay.attachments || []) {
        list.push({ ...att, entityType: 'lodging', entityId: stay.id, entityTitle: stay.name });
      }
    }
    return list;
  }
  return [];
}

/**
 * Floating Overlay Inspector Sheet (`?inspect=<entityType>:<id>`).
 * Floats over the centered single-column canvas with a dimmed backdrop,
 * never pushing or squeezing the underlying layout.
 */
export default function EntityInspector({
  vm,
  onReload,
  onCascadeMessage,
  onDeletedTrip,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const inspectParam = searchParams.get('inspect') || '';
  const inspect = useMemo(() => parseInspectParam(inspectParam), [inspectParam]);
  const [tab, setTab] = useState('details');

  const setInspect = useCallback(
    (value) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set('inspect', value);
          else next.delete('inspect');
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const handleClose = useCallback(() => setInspect(''), [setInspect]);

  useEffect(() => {
    setTab('details');
  }, [inspect?.type, inspect?.id]);

  useEffect(() => {
    if (!inspect) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspect, handleClose]);

  const target = useMemo(() => resolveTarget(vm, inspect), [vm, inspect]);
  const attachments = useMemo(() => resolveAttachments(vm, target), [vm, target]);

  if (!inspect) return null;

  const threadList = target
    ? (vm.commentIndex?.threads || []).filter((t) =>
        target.commentKey === 'trip' ? t.targetKey === 'trip' : t.targetKey === target.commentKey,
      )
    : [];
  const openCommentCount = threadList.filter((t) => !t.resolved).length;

  return (
    <>
      {/* Dimmed Backdrop */}
      <div
        aria-hidden="true"
        onClick={handleClose}
        className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[1px] transition-opacity"
      />

      {/* Floating Overlay Sheet */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={target ? `Inspect ${target.title}` : 'Inspector'}
        className={`fixed inset-x-0 bottom-0 top-10 z-50 flex w-full max-w-[100vw] max-h-[calc(100dvh-2.5rem)] flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-2xl sm:inset-y-4 sm:right-4 sm:left-auto sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl ${
          target?.kind === 'add' || target?.kind === 'add-idea' || target?.kind === 'add-stay'
            ? 'sm:w-[min(500px,calc(100vw-2rem))]'
            : 'sm:w-[min(440px,calc(100vw-2rem))]'
        }`}
      >
        {!target ? (
          <>
            <div className="flex min-h-14 shrink-0 items-center justify-between border-b border-border px-4">
              <span className="text-sm font-medium text-ink-muted">Inspector</span>
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-sm text-ink-muted hover:bg-surface-subtle hover:text-ink"
              >
                ✕
              </button>
            </div>
            <div className="p-5 text-sm text-ink-muted">Item not found or was removed.</div>
          </>
        ) : (
          <>
            {/* Sticky Sheet Header */}
            <div className="flex shrink-0 items-start justify-between gap-2 border-b border-border bg-surface px-4 py-3">
              <div className="min-w-0 py-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                    {target.badge}
                  </span>
                  {!vm.canEdit && (
                    <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[10px] font-medium text-warn">
                      Read only
                    </span>
                  )}
                </div>
                <h2 className="mt-1 truncate text-base font-semibold text-ink">{target.title}</h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                title="Close (Esc)"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-sm text-ink-muted hover:bg-surface-subtle hover:text-ink"
              >
                ✕
              </button>
            </div>

            {/* 3 Segmented Tabs: Details | Comments | Media & Docs */}
            {target.kind !== 'add' && target.kind !== 'add-idea' && target.kind !== 'add-stay' && (
              <div className="shrink-0 border-b border-border bg-surface px-4 py-2" role="tablist">
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-surface-subtle p-1">
                  {[
                    { id: 'details', label: 'Details' },
                    { id: 'comments', label: `Comments${openCommentCount ? ` (${openCommentCount})` : ''}` },
                    { id: 'files', label: `Media & Docs${attachments.length ? ` (${attachments.length})` : ''}` },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={tab === t.id}
                      onClick={() => setTab(t.id)}
                      className={`min-h-9 rounded-md px-2 text-xs font-medium transition-colors ${
                        tab === t.id
                          ? 'bg-surface text-ink shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Scrollable Sheet Body */}
            <div className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4">
              {tab === 'details' && (
                <DetailsTab
                  vm={vm}
                  target={target}
                  onReload={onReload}
                  onClose={handleClose}
                  onCascadeMessage={onCascadeMessage}
                  onDeletedTrip={onDeletedTrip}
                />
              )}
              {tab === 'comments' && (
                <CommentsTab
                  vm={vm}
                  target={target}
                  threads={threadList}
                  onReload={onReload}
                />
              )}
              {tab === 'files' && (
                <FilesTab
                  vm={vm}
                  target={target}
                  attachments={attachments}
                  onReload={onReload}
                  onSelectEntity={setInspect}
                />
              )}
            </div>
          </>
        )}
      </aside>
    </>
  );
}
