import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import AppsMenu from '../components/AppsMenu';
import { ShareTripModal } from '../components/TripCollaboration';
import EntityInspector from './EntityInspector';
import IdeasTray from './IdeasTray';
import {
  buildTripViewModel,
  formatRange,
  formatShortDate,
  makeInspectParam,
  parseInspectParam,
} from './tripModel';

const LENS_TABS = [
  { to: 'itinerary', label: 'Itinerary' },
  { to: 'table', label: 'Table' },
  { to: 'calendar', label: 'Calendar' },
  { to: 'documents', label: 'Documents' },
  { to: 'report', label: 'Report' },
];

export default function TripWorkspaceLayout() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [rawTrip, setRawTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [activeLegFilter, setActiveLegFilter] = useState(null);
  const [cascadeBanner, setCascadeBanner] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [addingLeg, setAddingLeg] = useState(false);
  const [newLegTitle, setNewLegTitle] = useState('');

  const inspectParam = searchParams.get('inspect') || '';
  const inspect = useMemo(() => parseInspectParam(inspectParam), [inspectParam]);
  const ideasOpen = searchParams.get('ideas') === 'open';

  const loadTrip = useCallback(async ({ silent = false } = {}) => {
    if (!tripId) return;
    if (!silent) setLoading(true);
    setError('');
    try {
      const data = await api.json(`/api/trips/trips/${tripId}/`);
      setRawTrip(data);
    } catch (err) {
      setError(err.message || 'Failed to load trip');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    loadTrip();
  }, [loadTrip]);

  const vm = useMemo(() => buildTripViewModel(rawTrip), [rawTrip]);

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

  const toggleIdeas = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (next.get('ideas') === 'open') next.delete('ideas');
        else next.set('ideas', 'open');
        return next;
      },
      { replace: false },
    );
  }, [setSearchParams]);

  const handleExportZip = async () => {
    if (!rawTrip || exporting) return;
    setExporting(true);
    try {
      const res = await api.fetch(`/api/trips/trips/${rawTrip.id}/export/`);
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(rawTrip.title || 'trip').replace(/[^a-z0-9-_]+/gi, '_')}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  };

  const handleLeaveTrip = async () => {
    if (!rawTrip || !window.confirm(`Leave "${rawTrip.title}"? You will lose access unless re-invited.`)) return;
    try {
      await api.json(`/api/trips/trips/${rawTrip.id}/leave/`, { method: 'POST' });
      navigate('/trips');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateLeg = async (e) => {
    e.preventDefault();
    if (!newLegTitle.trim() || !rawTrip) return;
    try {
      await api.json('/api/trips/legs/', {
        method: 'POST',
        body: JSON.stringify({ trip_id: rawTrip.id, title: newLegTitle.trim() }),
      });
      setNewLegTitle('');
      setAddingLeg(false);
      await loadTrip({ silent: true });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleInsertDay = async (legId = null) => {
    if (!rawTrip) return;
    try {
      await api.json(`/api/trips/trips/${rawTrip.id}/insert-day/`, {
        method: 'POST',
        body: JSON.stringify({ leg_id: legId, ripple: true }),
      });
      await loadTrip({ silent: true });
      setCascadeBanner('Added a new day to the itinerary and synced trip dates.');
    } catch (err) {
      setError(err.message);
    }
  };

  const jumpToAnchor = (anchorId, legId = null) => {
    setActiveLegFilter(legId);
    requestAnimationFrame(() => {
      const el = document.getElementById(anchorId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const preservedSearch = searchParams.toString() ? `?${searchParams.toString()}` : '';

  const workspaceCtx = useMemo(
    () => ({
      vm,
      inspectParam,
      setInspect,
      ideasOpen,
      toggleIdeas,
      activeLegFilter,
      setActiveLegFilter,
      reloadTrip: () => loadTrip({ silent: true }),
      onCascadeMessage: setCascadeBanner,
      onInsertDay: handleInsertDay,
      onStartAddLeg: () => {
        setRailCollapsed(false);
        setAddingLeg(true);
      },
    }),
    [vm, inspectParam, setInspect, ideasOpen, toggleIdeas, activeLegFilter, loadTrip],
  );

  if (loading && !vm) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface-subtle text-sm text-ink-muted">
        Loading trip workspace…
      </div>
    );
  }

  if (error && !vm) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-surface-subtle p-6">
        <p className="text-sm text-danger">{error}</p>
        <Link to="/trips" className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-accent">
          ← Back to Trips
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-surface-subtle text-ink">
      {/* Zone 1: Top Bar (h-14) */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-3">
        {/* Left: AppsMenu, Back, Rail toggle, Trip Title & Date Range */}
        <div className="flex min-w-0 items-center gap-2">
          <AppsMenu />
          <Link
            to="/trips"
            className="rounded px-2 py-1 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink"
            title="All trips"
          >
            ← Trips
          </Link>
          <span className="text-border">/</span>
          <button
            type="button"
            onClick={() => setRailCollapsed((v) => !v)}
            title={railCollapsed ? 'Show outline rail' : 'Hide outline rail'}
            className="rounded px-1.5 py-1 text-xs text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            ☰
          </button>
          <button
            type="button"
            onClick={() => setInspect(makeInspectParam('trip', vm.raw.id))}
            className="min-w-0 truncate text-left text-sm font-semibold text-ink hover:text-accent"
            title="Inspect trip details"
          >
            {vm.raw.title}
          </button>
          <span className="hidden shrink-0 rounded-full bg-surface-subtle px-2.5 py-0.5 text-xs text-ink-muted sm:inline-block">
            {formatRange(vm.raw.start_date, vm.raw.end_date)}
          </span>
          {!vm.canEdit && (
            <span className="shrink-0 rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-medium text-warn">
              View only
            </span>
          )}
        </div>

        {/* Center: Primary Lens Tabs */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Trip views">
          {LENS_TABS.map((tab) => (
            <NavLink
              key={tab.to}
              to={`${tab.to}${preservedSearch}`}
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-accent-soft text-accent'
                    : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
                }`
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>

        {/* Right: Ideas toggle, Share, Export .zip */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={toggleIdeas}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              ideasOpen
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border bg-surface text-ink hover:bg-surface-subtle'
            }`}
          >
            Ideas{vm.ideas.length > 0 ? ` (${vm.ideas.length})` : ''}
          </button>

          {vm.raw.my_role === 'owner' ? (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle"
            >
              Share
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLeaveTrip}
              className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:border-danger hover:text-danger"
            >
              Leave
            </button>
          )}

          <button
            type="button"
            onClick={handleExportZip}
            disabled={exporting}
            className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle disabled:opacity-50"
          >
            {exporting ? 'Exporting…' : 'Export .zip'}
          </button>
        </div>
      </header>

      {/* Mobile lens tabs strip */}
      <nav className="flex items-center gap-1 overflow-x-auto border-b border-border bg-surface px-3 py-1.5 md:hidden">
        {LENS_TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={`${tab.to}${preservedSearch}`}
            className={({ isActive }) =>
              `shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ${
                isActive ? 'bg-accent-soft text-accent' : 'text-ink-muted'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      {/* Body: Left Outline Rail + Main Canvas + Ideas Tray + Universal Inspector */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Zone 2: Left Outline Rail (w-64, collapsible) */}
        {!railCollapsed && (
          <aside className="flex h-full w-64 shrink-0 flex-col border-r border-border bg-surface">
            <div className="flex-1 overflow-y-auto px-2 py-3">
              {/* Trip Overview root node */}
              <div className="group flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-surface-subtle">
                <button
                  type="button"
                  onClick={() => setActiveLegFilter(null)}
                  className={`min-w-0 flex-1 truncate text-left text-xs font-semibold ${
                    activeLegFilter === null ? 'text-accent' : 'text-ink'
                  }`}
                >
                  Trip Overview
                </button>
                <button
                  type="button"
                  onClick={() => setInspect(makeInspectParam('trip', vm.raw.id))}
                  title="Inspect trip"
                  className="rounded px-1.5 py-0.5 text-xs text-ink-muted opacity-60 hover:bg-surface hover:text-accent group-hover:opacity-100"
                >
                  ⓘ
                </button>
              </div>

              {/* Legs → Days tree */}
              <div className="mt-2 space-y-2">
                {vm.legs.map((leg) => {
                  const legDays = vm.daysByLegId.get(leg.id) || [];
                  const isFiltered = activeLegFilter === leg.id;
                  return (
                    <div key={leg.id} className="space-y-0.5">
                      <div
                        className={`group flex items-center justify-between rounded-md px-2 py-1.5 ${
                          isFiltered ? 'bg-accent-soft' : 'hover:bg-surface-subtle'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => jumpToAnchor(`leg-${leg.id}`, isFiltered ? null : leg.id)}
                          className={`min-w-0 flex-1 truncate text-left text-xs font-semibold ${
                            isFiltered ? 'text-accent' : 'text-ink'
                          }`}
                        >
                          {leg.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => setInspect(makeInspectParam('leg', leg.id))}
                          title={`Inspect ${leg.title}`}
                          className="rounded px-1.5 py-0.5 text-xs text-ink-muted opacity-60 hover:bg-surface hover:text-accent group-hover:opacity-100"
                        >
                          ⓘ
                        </button>
                      </div>

                      <div className="ml-2.5 space-y-0.5 border-l border-border pl-2">
                        {legDays.map((day) => {
                          const isSelectedDay = inspect?.type === 'day' && inspect.id === day.id;
                          return (
                            <div
                              key={day.id}
                              className={`group flex items-center justify-between rounded px-1.5 py-1 ${
                                isSelectedDay ? 'bg-accent-soft' : 'hover:bg-surface-subtle'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => jumpToAnchor(`day-${day.id}`, null)}
                                className="min-w-0 flex-1 truncate text-left text-xs text-ink-muted hover:text-ink"
                              >
                                <span className="font-medium text-ink">{formatShortDate(day.date)}</span>
                                {day.title ? ` · ${day.title}` : ''}
                              </button>
                              <button
                                type="button"
                                onClick={() => setInspect(makeInspectParam('day', day.id))}
                                title={`Inspect ${formatShortDate(day.date)}`}
                                className="rounded px-1 text-[11px] text-ink-muted opacity-0 hover:text-accent group-hover:opacity-100"
                              >
                                ⓘ
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Unassigned Days */}
                {vm.unassignedDays.length > 0 && (
                  <div className="space-y-0.5 pt-1">
                    <div className="px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                      {vm.legs.length > 0 ? 'Unassigned Days' : 'Days'}
                    </div>
                    <div className="space-y-0.5">
                      {vm.unassignedDays.map((day) => (
                        <div
                          key={day.id}
                          className="group flex items-center justify-between rounded px-2 py-1 hover:bg-surface-subtle"
                        >
                          <button
                            type="button"
                            onClick={() => jumpToAnchor(`day-${day.id}`, null)}
                            className="min-w-0 flex-1 truncate text-left text-xs text-ink-muted hover:text-ink"
                          >
                            <span className="font-medium text-ink">{formatShortDate(day.date)}</span>
                            {day.title ? ` · ${day.title}` : ''}
                          </button>
                          <button
                            type="button"
                            onClick={() => setInspect(makeInspectParam('day', day.id))}
                            title={`Inspect ${formatShortDate(day.date)}`}
                            className="rounded px-1 text-[11px] text-ink-muted opacity-0 hover:text-accent group-hover:opacity-100"
                          >
                            ⓘ
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Rail Footer Actions (hidden for read-only viewers) */}
            {vm.canEdit && (
              <div className="border-t border-border p-2.5 space-y-2">
                {addingLeg ? (
                  <form onSubmit={handleCreateLeg} className="space-y-1.5">
                    <input
                      autoFocus
                      value={newLegTitle}
                      onChange={(e) => setNewLegTitle(e.target.value)}
                      placeholder="Leg name (e.g. Kyoto)"
                      className="w-full rounded border border-border bg-surface-subtle px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAddingLeg(false);
                          setNewLegTitle('');
                        }}
                        className="rounded px-2 py-1 text-[11px] text-ink-muted hover:text-ink"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="rounded bg-accent px-2.5 py-1 text-[11px] font-medium text-surface"
                      >
                        Add Leg
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAddingLeg(true)}
                      className="flex-1 rounded-md border border-border bg-surface-subtle px-2 py-1.5 text-xs font-medium text-ink hover:border-accent hover:text-accent"
                    >
                      + Leg
                    </button>
                    <button
                      type="button"
                      onClick={() => handleInsertDay(activeLegFilter)}
                      className="flex-1 rounded-md border border-border bg-surface-subtle px-2 py-1.5 text-xs font-medium text-ink hover:border-accent hover:text-accent"
                    >
                      + Day
                    </button>
                  </div>
                )}
              </div>
            )}
          </aside>
        )}

        {/* Zone 3: Main Center Canvas (flex-1 overflow-y-auto) */}
        <main className="flex-1 overflow-y-auto bg-surface-subtle">
          {error && (
            <div className="border-b border-border bg-danger-soft px-6 py-2 text-xs text-danger flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} className="ml-4 font-medium hover:underline">
                Dismiss
              </button>
            </div>
          )}
          {cascadeBanner && (
            <div className="border-b border-border bg-info-soft px-6 py-2 text-xs text-info flex items-center justify-between">
              <span>{cascadeBanner}</span>
              <button type="button" onClick={() => setCascadeBanner('')} className="ml-4 font-medium hover:underline">
                Dismiss
              </button>
            </div>
          )}
          <Outlet context={workspaceCtx} />
        </main>

        {/* Ideas Split-Pane Drawer (?ideas=open) */}
        {ideasOpen && (
          <IdeasTray
            vm={vm}
            onClose={toggleIdeas}
            onInspect={setInspect}
            onReload={() => loadTrip({ silent: true })}
          />
        )}

        {/* Zone 4: Universal Right Contextual Inspector (?inspect=...) */}
        {inspect && (
          <EntityInspector
            vm={vm}
            inspect={inspect}
            onClose={() => setInspect('')}
            onReload={() => loadTrip({ silent: true })}
            onCascadeMessage={setCascadeBanner}
            onDeletedTrip={() => navigate('/trips')}
          />
        )}
      </div>

      {/* Share Modal */}
      {shareOpen && vm && (
        <ShareTripModal
          trip={vm.raw}
          onClose={() => setShareOpen(false)}
          onChanged={() => loadTrip({ silent: true })}
        />
      )}
    </div>
  );
}
