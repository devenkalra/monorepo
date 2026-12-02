import React, { useMemo, useState } from 'react';
import api from '../services/api';
import { formatShortDate, makeInspectParam } from './tripModel';

export default function IdeasTray({ vm, onClose, onInspect, onReload }) {
  const [query, setQuery] = useState('');
  const [legFilter, setLegFilter] = useState('all');
  const [newTitle, setNewTitle] = useState('');
  const [newLegId, setNewLegId] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  const filteredIdeas = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vm.ideas.filter((idea) => {
      if (legFilter !== 'all') {
        if (legFilter === 'none' && idea.leg_id) return false;
        if (legFilter !== 'none' && String(idea.leg_id) !== legFilter) return false;
      }
      if (!q) return true;
      return (
        (idea.title || '').toLowerCase().includes(q) ||
        (idea.location || '').toLowerCase().includes(q) ||
        (idea.notes || '').toLowerCase().includes(q)
      );
    });
  }, [vm.ideas, query, legFilter]);

  const handleAddIdea = async (e) => {
    e.preventDefault();
    if (!newTitle.trim() || !vm.canEdit) return;
    setAdding(true);
    setError('');
    try {
      await api.json('/api/trips/stops/', {
        method: 'POST',
        body: JSON.stringify({
          trip_id: vm.raw.id,
          day_id: null,
          leg_id: newLegId ? Number(newLegId) : null,
          stop_type: 'activity',
          title: newTitle.trim(),
        }),
      });
      setNewTitle('');
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  };

  const handleMoveToDay = async (ideaId, targetDayId) => {
    if (!targetDayId || !vm.canEdit) return;
    setBusyId(ideaId);
    setError('');
    try {
      await api.json(`/api/trips/stops/${ideaId}/`, {
        method: 'PATCH',
        body: JSON.stringify({ day_id: Number(targetDayId) }),
      });
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-border bg-surface-subtle">
      {/* Header */}
      <div className="flex h-12 items-center justify-between border-b border-border bg-surface px-4">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-ink">Ideas</span>
          <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-xs text-ink-muted">
            {vm.ideas.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close Ideas drawer"
          className="rounded p-1 text-xs text-ink-muted hover:bg-surface-subtle hover:text-ink"
        >
          ✕
        </button>
      </div>

      {/* Filters & Quick Add */}
      <div className="space-y-2 border-b border-border bg-surface p-3">
        {error && <p className="rounded bg-danger-soft px-2 py-1 text-xs text-danger">{error}</p>}
        <div className="flex gap-1.5">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter ideas…"
            className="w-full rounded-md border border-border bg-surface-subtle px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
          {vm.legs.length > 0 && (
            <select
              value={legFilter}
              onChange={(e) => setLegFilter(e.target.value)}
              className="max-w-28 rounded-md border border-border bg-surface-subtle px-1.5 py-1.5 text-xs text-ink"
            >
              <option value="all">All legs</option>
              <option value="none">General</option>
              {vm.legs.map((l) => (
                <option key={l.id} value={String(l.id)}>{l.title}</option>
              ))}
            </select>
          )}
        </div>

        {vm.canEdit && (
          <form onSubmit={handleAddIdea} className="space-y-1.5 pt-1">
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Jot down a place, café, activity…"
                className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={adding || !newTitle.trim()}
                className="shrink-0 rounded-md bg-accent px-2.5 py-1.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50"
              >
                + Add
              </button>
            </div>
            {vm.legs.length > 0 && (
              <select
                value={newLegId}
                onChange={(e) => setNewLegId(e.target.value)}
                className="w-full rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-ink-muted"
              >
                <option value="">Leg: General (any)</option>
                {vm.legs.map((l) => (
                  <option key={l.id} value={String(l.id)}>Leg: {l.title}</option>
                ))}
              </select>
            )}
          </form>
        )}
      </div>

      {/* Independent Scrollable List */}
      <div className="flex-1 divide-y divide-border overflow-y-auto">
        {filteredIdeas.length === 0 && (
          <div className="px-4 py-8 text-center text-xs text-ink-muted">
            {vm.ideas.length === 0
              ? 'No ideas yet. Collect places here and drag or move them onto any day.'
              : 'No ideas match your filter.'}
          </div>
        )}
        {filteredIdeas.map((idea) => {
          const leg = idea.leg_id ? vm.legById.get(idea.leg_id) : null;
          return (
            <div
              key={idea.id}
              draggable={vm.canEdit}
              onDragStart={(e) => {
                if (!vm.canEdit) return;
                e.dataTransfer.setData('application/x-trip-idea-id', String(idea.id));
                e.dataTransfer.effectAllowed = 'move';
              }}
              className="group bg-surface px-3.5 py-2.5 transition-colors hover:bg-surface-subtle"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onInspect(makeInspectParam('stop', idea.id, idea.stop_type))}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-xs font-medium text-ink group-hover:text-accent">
                    {idea.title}
                  </div>
                  {(idea.location || leg) && (
                    <div className="mt-0.5 truncate text-[11px] text-ink-muted">
                      {[leg?.title, idea.location].filter(Boolean).join(' · ')}
                    </div>
                  )}
                </button>
                {vm.canEdit && (
                  <span className="cursor-grab text-xs text-ink-muted opacity-40 group-hover:opacity-100" title="Drag onto a day">
                    ⋮⋮
                  </span>
                )}
              </div>

              {vm.canEdit && vm.days.length > 0 && (
                <div className="mt-2">
                  <select
                    defaultValue=""
                    disabled={busyId === idea.id}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val) handleMoveToDay(idea.id, val);
                      e.target.value = '';
                    }}
                    className="w-full rounded border border-border bg-surface-subtle px-2 py-1 text-[11px] text-ink hover:border-accent"
                  >
                    <option value="">{busyId === idea.id ? 'Moving…' : 'Move to Day…'}</option>
                    {vm.days.map((d) => (
                      <option key={d.id} value={d.id}>
                        {formatShortDate(d.date)}{d.title ? ` — ${d.title}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
