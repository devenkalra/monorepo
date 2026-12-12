import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { getLoginUrl } from '../utils/apiUrl';
import AppsMenu from '../components/AppsMenu';
import TripMapPanel from '../components/TripMapPanel';
import { ShareTripModal } from '../components/TripCollaboration';
import { EntityInspector } from '../components/inspector';
import {
  HelpButton,
  HelpDrawer,
  NudgeBanner,
  NudgeBeacon,
  NudgeProvider,
  updateNudgeStore,
} from '@bldrdojo/nudges';
import { addDaysIso, buildTripViewModel, makeInspectParam } from './tripModel';
import { TRIP_SCREEN_LABELS, TRIP_TIPS } from '../nudges/tripTips';
import AiJsonImportModal from './AiJsonImportModal';

const VIEW_TABS = [
  { to: 'itinerary', label: 'Itinerary' },
  { to: 'ideas', label: 'Ideas' },
  { to: 'calendar', label: 'Calendar' },
  { to: 'table', label: 'Table' },
  { to: 'media', label: 'Media & Docs' },
  { to: 'report', label: 'Report' },
];

export default function TripSingleCanvasLayout() {
  const { tripId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [rawTrip, setRawTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cascadeToast, setCascadeToast] = useState(() => location.state?.importNotice || '');
  const [shareOpen, setShareOpen] = useState(false);
  const [aiImportOpen, setAiImportOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [copying, setCopying] = useState(false);
  const menuRef = useRef(null);

  const inspectParam = searchParams.get('inspect') || '';
  const mapScope = searchParams.get('map') || '';
  const [mapEverOpened, setMapEverOpened] = useState(Boolean(mapScope));
  useEffect(() => {
    if (mapScope) setMapEverOpened(true);
  }, [mapScope]);

  const loadTrip = useCallback(async ({ silent = false } = {}) => {
    if (!tripId) return;
    if (!silent) setLoading(true);
    setError('');
    try {
      const data = await api.json(`/api/trips/trips/${tripId}/`);
      setRawTrip(data);
    } catch (err) {
      if (err?.message === 'Unauthorized') {
        window.location.replace(getLoginUrl(`${window.location.pathname}${window.location.search}`));
        return;
      }
      setError(err.message || 'Failed to load trip');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    loadTrip();
  }, [loadTrip]);

  // Close ⋯ overflow menu on outside click
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointerDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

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

  const handleExportZip = async () => {
    if (!rawTrip || exporting) return;
    setMenuOpen(false);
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

  const handleCopyTrip = async () => {
    if (!rawTrip || copying) return;
    setMenuOpen(false);
    setCopying(true);
    try {
      const copied = await api.json(`/api/trips/trips/${rawTrip.id}/copy/`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (copied?.id) {
        navigate(`/trips/${copied.id}/itinerary`);
      }
    } catch (err) {
      setError(err.message || 'Could not copy trip.');
    } finally {
      setCopying(false);
    }
  };

  const handleDeleteTrip = async () => {
    if (!rawTrip || !vm?.isOwner) return;
    setMenuOpen(false);
    if (!window.confirm(`Delete "${rawTrip.title}"? This cannot be undone.`)) return;
    try {
      await api.json(`/api/trips/trips/${rawTrip.id}/`, { method: 'DELETE' });
      navigate('/trips');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLeaveTrip = async () => {
    setMenuOpen(false);
    if (
      !rawTrip ||
      !window.confirm(
        `Unlink "${rawTrip.title}"? This will remove the trip from your list until you are re-invited.`,
      )
    ) {
      return;
    }
    try {
      await api.json(`/api/trips/trips/${rawTrip.id}/leave/`, { method: 'POST' });
      navigate('/trips');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleInsertDay = useCallback(
    async (legId = null) => {
      if (!rawTrip) return;
      const legDays = legId && vm ? vm.daysByLegId.get(legId) || [] : [];
      const allDays = vm?.days || [];
      let nextDate = '';
      if (legDays.length > 0 && legDays[legDays.length - 1]?.date) {
        nextDate = addDaysIso(legDays[legDays.length - 1].date, 1);
      } else if (allDays.length > 0 && allDays[allDays.length - 1]?.date) {
        nextDate = addDaysIso(allDays[allDays.length - 1].date, 1);
      } else if (rawTrip.start_date) {
        nextDate = rawTrip.start_date;
      } else {
        nextDate = new Date().toISOString().slice(0, 10);
      }
      try {
        await api.json(`/api/trips/trips/${rawTrip.id}/insert-day/`, {
          method: 'POST',
          body: JSON.stringify({ date: nextDate, leg_id: legId, ripple: true }),
        });
        await loadTrip({ silent: true });
        setCascadeToast('Added a new day and synced trip dates.');
      } catch (err) {
        setError(err.message);
      }
    },
    [rawTrip, vm, loadTrip],
  );

  const openMap = useCallback(
    (scope = 'trip') => {
      updateNudgeStore((prev) => {
        if (prev.states?.['trips.map.beacon'] === 'completed') return prev;
        return {
          ...prev,
          states: { ...prev.states, 'trips.map.beacon': 'completed' },
        };
      });
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (next.get('map') === scope) next.delete('map');
          else next.set('map', scope);
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const closeMap = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('map');
        return next;
      },
      { replace: false },
    );
  }, [setSearchParams]);

  const workspaceCtx = useMemo(
    () => ({
      vm,
      inspectParam,
      setInspect,
      mapScope,
      openMap,
      closeMap,
      reloadTrip: () => loadTrip({ silent: true }),
      onCascadeMessage: setCascadeToast,
      onInsertDay: handleInsertDay,
    }),
    [vm, inspectParam, setInspect, mapScope, openMap, closeMap, loadTrip, handleInsertDay],
  );

  const activeScreen = useMemo(() => {
    const seg = location.pathname.split('/').filter(Boolean).pop() || 'itinerary';
    return TRIP_SCREEN_LABELS[seg] ? seg : 'itinerary';
  }, [location.pathname]);

  const nudgeContext = useMemo(() => {
    if (!vm) return {};
    let maxStopsInDay = 0;
    for (const d of vm.days) {
      const count = (d.stops || []).length;
      if (count > maxStopsInDay) maxStopsInDay = count;
    }
    let hoursUntilStart = null;
    if (vm.raw.start_date) {
      const startMs = Date.parse(`${vm.raw.start_date}T00:00:00`);
      if (!Number.isNaN(startMs)) {
        hoursUntilStart = (startMs - Date.now()) / 3_600_000;
      }
    }
    return {
      scheduledCount: vm.allScheduledStops.length,
      maxStopsInDay,
      hoursUntilStart,
      navigateTo: (tab) => navigate(`/trips/${vm.raw.id}/${tab}`),
    };
  }, [vm, navigate]);

  if (loading && !vm) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-surface-subtle text-sm text-ink-muted">
        Loading trip…
      </div>
    );
  }

  if (error && !vm) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-surface-subtle p-6">
        <p className="text-sm text-danger">{error}</p>
        <div className="flex items-center gap-2">
          <a
            href={getLoginUrl(`${window.location.pathname}${window.location.search}`)}
            className="inline-flex min-h-11 items-center rounded-full bg-accent px-4 text-xs font-medium text-surface hover:opacity-90"
          >
            Sign in
          </a>
          <Link
            to="/trips"
            className="inline-flex min-h-11 items-center rounded-full border border-border bg-surface px-4 text-xs font-medium text-ink hover:border-accent"
          >
            ← Back to Trips
          </Link>
        </div>
      </div>
    );
  }

  return (
    <NudgeProvider app="trips" tips={TRIP_TIPS} screen={activeScreen} context={nudgeContext}>
    <div className="min-h-dvh bg-surface text-ink">
      {/* Sticky Chrome: Compact Top Bar + Single-Row Scrollable View Switcher */}
      <div className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur print:hidden">
        {/* Top Bar (h-14) */}
        <header className="flex h-14 w-full items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          {/* Left: AppsMenu + Back to /trips + Trip Title */}
          <div className="flex min-w-0 items-center gap-1.5">
            <AppsMenu current="trips" />
            <Link
              to="/trips"
              className="inline-flex min-h-11 shrink-0 items-center rounded-full px-2 text-sm font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink"
              title="All trips"
            >
              ← Trips
            </Link>
            <span className="text-border">/</span>
            <button
              type="button"
              onClick={() => setInspect(makeInspectParam('trip', vm.raw.id))}
              className="min-h-11 min-w-0 truncate rounded-md px-1.5 text-left text-base font-semibold text-ink hover:text-accent"
              title="Edit trip settings"
            >
              {vm.raw.title}
            </button>
            {!vm.canEdit && (
              <span className="hidden shrink-0 rounded-full bg-warn-soft px-2.5 py-0.5 text-xs font-medium text-warn sm:inline-block">
                View only
              </span>
            )}
          </div>

          {/* Right: Map + Share (or Leave) + ? Help + ⋯ Overflow Menu */}
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="relative inline-flex items-center">
              <button
                type="button"
                onClick={() => openMap('trip')}
                aria-pressed={mapScope === 'trip'}
                title={mapScope === 'trip' ? 'Close trip map' : 'Open trip map'}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors ${
                  mapScope === 'trip'
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-border bg-surface text-ink hover:bg-surface-subtle'
                }`}
              >
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4">
                  <path d="M7.5 3.5l5 2 4.5-2v11l-4.5 2-5-2-4.5 2v-11l4.5-2z" strokeLinejoin="round" />
                  <path d="M7.5 3.5v11M12.5 5.5v11" />
                </svg>
                <span className="hidden sm:inline">Map</span>
              </button>
              <NudgeBeacon tipId="trips.map.beacon" align="right" className="-ml-2 -mt-5" />
            </div>
            {vm.isOwner ? (
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm font-medium transition-colors ${
                  vm.raw.public_enabled || (vm.raw.share_count || 0) > 0
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-border bg-surface text-ink hover:bg-surface-subtle'
                }`}
              >
                Share
                {(vm.raw.share_count || 0) > 0 ? ` (${vm.raw.share_count})` : ''}
              </button>
            ) : vm.canComment ? (
              <button
                type="button"
                onClick={handleLeaveTrip}
                className="inline-flex min-h-9 items-center rounded-full border border-border bg-surface px-3.5 text-sm font-medium text-ink-muted hover:border-danger hover:text-danger"
              >
                Leave
              </button>
            ) : null}

            <HelpButton />

            {/* Read-only viewers get a prominent Copy Trip button in the top bar */}
            {!vm.canEdit && (
              <button
                type="button"
                onClick={handleCopyTrip}
                disabled={copying}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-medium text-surface transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {copying ? 'Copying…' : 'Copy Trip'}
              </button>
            )}

            {/* ⋯ Overflow Menu */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-label="Trip actions"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-base font-semibold text-ink-muted hover:bg-surface-subtle hover:text-ink"
              >
                ⋯
              </button>
              {menuOpen && (
                <div className="absolute right-0 z-40 mt-1 w-48 overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setInspect(makeInspectParam('trip', vm.raw.id));
                    }}
                    className="flex min-h-10 w-full items-center px-3.5 text-left text-sm font-medium text-ink hover:bg-surface-subtle"
                  >
                    Trip Settings
                  </button>
                  {vm.canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setAiImportOpen(true);
                      }}
                      className="flex min-h-10 w-full items-center px-3.5 text-left text-sm font-medium text-ink hover:bg-surface-subtle"
                    >
                      Import / Merge AI JSON
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyTrip}
                    disabled={copying}
                    className="flex min-h-10 w-full items-center px-3.5 text-left text-sm font-medium text-ink hover:bg-surface-subtle disabled:opacity-50"
                  >
                    {copying ? 'Copying…' : 'Copy Trip'}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportZip}
                    disabled={exporting}
                    className="flex min-h-10 w-full items-center px-3.5 text-left text-sm font-medium text-ink hover:bg-surface-subtle disabled:opacity-50"
                  >
                    {exporting ? 'Exporting…' : 'Export .zip'}
                  </button>
                  {vm.isOwner ? (
                    <button
                      type="button"
                      onClick={handleDeleteTrip}
                      className="flex min-h-10 w-full items-center border-t border-border px-3.5 text-left text-sm font-medium text-danger hover:bg-danger-soft"
                    >
                      Delete Trip
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleLeaveTrip}
                      className="flex min-h-10 w-full items-center border-t border-border px-3.5 text-left text-sm font-medium text-danger hover:bg-danger-soft"
                    >
                      Unlink Trip
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Single-Row Horizontally Scrollable Primary View Switcher */}
        <nav
          aria-label="Trip views"
          className="flex w-full items-center gap-1.5 overflow-x-auto px-4 pb-2.5 pt-0.5 sm:px-6 lg:px-8"
        >
          {VIEW_TABS.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              preventScrollReset
              className={({ isActive }) =>
                `inline-flex min-h-9 shrink-0 items-center rounded-full px-4 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-ink text-surface'
                    : 'bg-surface-subtle text-ink-muted hover:text-ink'
                }`
              }
            >
              {tab.label}
              {tab.to === 'ideas' && (() => {
                const count =
                  vm.ideas.length +
                  (vm.lodgings || []).filter((l) => (l.assigned_day_ids || []).length === 0).length;
                return count > 0 ? <span className="ml-1.5 opacity-75">{count}</span> : null;
              })()}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Responsive Main Canvas + Optional Map (mounted once on first open and reused for the session) */}
      <div className="flex w-full flex-col lg:flex-row">
        {mapEverOpened && (
          <TripMapPanel
            vm={vm}
            mapScope={mapScope}
            visible={Boolean(mapScope)}
            onChangeScope={(nextScope) => openMap(nextScope)}
            onClose={closeMap}
            onInspect={(entityType, entityId) => setInspect(makeInspectParam(entityType, entityId))}
            onReload={() => loadTrip({ silent: true })}
          />
        )}
        <main className="order-2 min-w-0 flex-1 px-4 pb-20 pt-6 sm:px-6 lg:order-1 lg:px-8">
          {error && (
            <div className="mb-4 flex items-center justify-between rounded-lg bg-danger-soft px-3.5 py-2.5 text-xs text-danger">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} className="ml-3 font-medium hover:underline">
                Dismiss
              </button>
            </div>
          )}
          <NudgeBanner />
          <Outlet context={workspaceCtx} />
        </main>
      </div>

      {/* Dismissible Bottom Cascade Toast */}
      {cascadeToast && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-border bg-ink px-4 py-3 text-xs text-surface shadow-lg"
        >
          <span className="leading-snug">{cascadeToast}</span>
          <button
            type="button"
            onClick={() => setCascadeToast('')}
            className="shrink-0 font-semibold text-accent-soft hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Floating Overlay Inspector Sheet (?inspect=<type>:<id>) */}
      <EntityInspector
        vm={vm}
        onReload={() => loadTrip({ silent: true })}
        onCascadeMessage={setCascadeToast}
        onDeletedTrip={() => navigate('/trips')}
      />

      {/* Share Modal */}
      {shareOpen && vm && (
        <ShareTripModal
          trip={vm.raw}
          onClose={() => setShareOpen(false)}
          onChanged={() => loadTrip({ silent: true })}
        />
      )}

      {/* Incremental AI JSON Import Modal */}
      {aiImportOpen && vm && (
        <AiJsonImportModal
          mode="merge"
          vm={vm}
          onClose={() => setAiImportOpen(false)}
          onReload={() => loadTrip({ silent: true })}
          onMerged={(summaryText) => setCascadeToast(`Merged AI JSON: ${summaryText}`)}
        />
      )}

      {/* Contextual Help Drawer */}
      <HelpDrawer screenLabel={TRIP_SCREEN_LABELS[activeScreen]} />
    </div>
    </NudgeProvider>
  );
}
