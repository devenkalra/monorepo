import React, { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import api from '../services/api';
import {
  STOP_TYPE_LABELS,
  formatDayHeading,
  formatShortDate,
  formatStopTimeSummary,
  makeInspectParam,
  stopPrimaryDetail,
  zoneShortAbbr,
} from './tripModel';

function typeIcon(stopType) {
  if (stopType === 'travel') return '✈';
  if (stopType === 'event') return '★';
  return '●';
}

function getCommentCount(vm, key) {
  return (vm.commentIndex?.threads || []).filter((t) => t.targetKey === key && !t.resolved).length;
}

/* ============================================================================
 * 1. Itinerary Lens (/trips/:tripId/itinerary)
 * ============================================================================ */

export function ItineraryLens() {
  const {
    vm,
    inspectParam,
    setInspect,
    activeLegFilter,
    setActiveLegFilter,
    reloadTrip,
    onInsertDay,
    onStartAddLeg,
  } = useOutletContext();

  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [collapsedLegs, setCollapsedLegs] = useState({});
  const [collapsedDays, setCollapsedDays] = useState({});
  const [quickAddDayId, setQuickAddDayId] = useState(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickType, setQuickType] = useState('activity');
  const [quickTime, setQuickTime] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);
  const [dragOverDayId, setDragOverDayId] = useState(null);

  const showSetupBanner = !bannerDismissed && vm.canEdit && (vm.legs.length === 0 || vm.travelCount === 0);

  const setupSteps = [
    {
      num: 1,
      label: 'Trip Dates',
      done: Boolean(vm.raw.start_date && vm.raw.end_date),
      onClick: () => setInspect(makeInspectParam('trip', vm.raw.id)),
    },
    {
      num: 2,
      label: 'Add Legs',
      done: vm.legs.length > 0,
      onClick: onStartAddLeg,
    },
    {
      num: 3,
      label: 'Flights & Stays',
      done: vm.travelCount > 0 || vm.lodgings.length > 0,
      onClick: () => {
        if (vm.days[0]) {
          setQuickAddDayId(vm.days[0].id);
          setQuickType('travel');
        } else {
          onInsertDay(null);
        }
      },
    },
    {
      num: 4,
      label: 'Daily Activities',
      done: vm.allScheduledStops.some((s) => s.stop_type === 'activity'),
      onClick: () => {
        if (vm.days[0]) {
          setQuickAddDayId(vm.days[0].id);
          setQuickType('activity');
        }
      },
    },
  ];

  const handleQuickAdd = async (e, dayId) => {
    e.preventDefault();
    if (!quickTitle.trim() || !vm.canEdit) return;
    setSavingQuick(true);
    try {
      const created = await api.json('/api/trips/stops/', {
        method: 'POST',
        body: JSON.stringify({
          trip_id: vm.raw.id,
          day_id: dayId,
          stop_type: quickType,
          title: quickTitle.trim(),
          start_time: quickTime || null,
        }),
      });
      setQuickTitle('');
      setQuickTime('');
      setQuickAddDayId(null);
      await reloadTrip();
      if (created?.id) {
        setInspect(makeInspectParam('stop', created.id, created.stop_type));
      }
    } finally {
      setSavingQuick(false);
    }
  };

  const handleDropIdeaOnDay = async (e, dayId) => {
    e.preventDefault();
    setDragOverDayId(null);
    if (!vm.canEdit) return;
    const ideaId = e.dataTransfer.getData('application/x-trip-idea-id');
    if (!ideaId) return;
    await api.json(`/api/trips/stops/${ideaId}/`, {
      method: 'PATCH',
      body: JSON.stringify({ day_id: dayId }),
    });
    await reloadTrip();
  };

  const visibleSections = useMemo(() => {
    const sections = [];
    for (const leg of vm.legs) {
      if (activeLegFilter && activeLegFilter !== leg.id) continue;
      sections.push({
        key: `leg-${leg.id}`,
        leg,
        days: vm.daysByLegId.get(leg.id) || [],
      });
    }
    if (!activeLegFilter && vm.unassignedDays.length > 0) {
      sections.push({
        key: 'unassigned',
        leg: null,
        days: vm.unassignedDays,
      });
    }
    return sections;
  }, [vm, activeLegFilter]);

  return (
    <div className="mx-auto max-w-4xl px-6 py-6">
      {/* Progressive Setup Banner */}
      {showSetupBanner && (
        <div className="mb-6 border-y border-border bg-surface px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Trip Setup
            </span>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              className="text-xs text-ink-muted hover:text-ink"
            >
              Dismiss
            </button>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {setupSteps.map((step, idx) => (
              <React.Fragment key={step.num}>
                <button
                  type="button"
                  onClick={step.onClick}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    step.done
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-border bg-surface-subtle text-ink hover:border-accent'
                  }`}
                >
                  <span>{step.done ? '✓' : `${step.num}.`}</span>
                  <span>{step.label}</span>
                </button>
                {idx < setupSteps.length - 1 && <span className="text-xs text-ink-muted">→</span>}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {/* Active Leg Filter Indicator */}
      {activeLegFilter && (
        <div className="mb-4 flex items-center justify-between border-b border-border pb-2 text-xs">
          <span className="text-ink-muted">
            Filtered to leg:{' '}
            <strong className="text-ink">{vm.legById.get(activeLegFilter)?.title}</strong>
          </span>
          <button
            type="button"
            onClick={() => setActiveLegFilter(null)}
            className="font-medium text-accent hover:underline"
          >
            Show all legs
          </button>
        </div>
      )}

      {/* Empty Trip State */}
      {vm.days.length === 0 && (
        <div className="border-y border-border bg-surface px-6 py-10 text-center">
          <p className="text-sm font-medium text-ink">No days scheduled yet.</p>
          <p className="mt-1 text-xs text-ink-muted">
            Set trip dates in the inspector or add your first day to start building the itinerary.
          </p>
          {vm.canEdit && (
            <div className="mt-4 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setInspect(makeInspectParam('trip', vm.raw.id))}
                className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-accent"
              >
                Set Trip Dates
              </button>
              <button
                type="button"
                onClick={() => onInsertDay(null)}
                className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90"
              >
                + Add First Day
              </button>
            </div>
          )}
        </div>
      )}

      {/* Frameless Leg → Day → Item Hierarchy (No Nested Cards) */}
      <div className="space-y-8">
        {visibleSections.map(({ key, leg, days }) => {
          const isLegCollapsed = Boolean(collapsedLegs[key]);
          const legComments = leg ? getCommentCount(vm, `leg:${leg.id}`) : 0;
          return (
            <section key={key} id={leg ? `leg-${leg.id}` : 'leg-unassigned'} className="scroll-mt-4">
              {/* Leg Header */}
              {leg && (
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCollapsedLegs((prev) => ({ ...prev, [key]: !prev[key] }))}
                      className="text-xs text-ink-muted hover:text-ink"
                    >
                      {isLegCollapsed ? '▸' : '▾'}
                    </button>
                    <h2 className="text-base font-semibold text-ink">{leg.title}</h2>
                    {leg.destination && (
                      <span className="text-xs text-ink-muted">· {leg.destination}</span>
                    )}
                    <span className="text-xs text-ink-muted">
                      ({days.length} {days.length === 1 ? 'day' : 'days'})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {legComments > 0 && (
                      <button
                        type="button"
                        onClick={() => setInspect(makeInspectParam('leg', leg.id))}
                        className="text-xs text-ink-muted hover:text-accent"
                      >
                        💬 {legComments}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setInspect(makeInspectParam('leg', leg.id))}
                      className="rounded px-2 py-0.5 text-xs text-ink-muted hover:bg-surface hover:text-accent"
                    >
                      Inspect
                    </button>
                  </div>
                </div>
              )}

              {/* Days within Leg */}
              {!isLegCollapsed && (
                <div className="mt-3 divide-y divide-border bg-surface">
                  {days.map((day) => {
                    const isDayCollapsed = Boolean(collapsedDays[day.id]);
                    const dayTz = vm.zones.dayZone.get(day.id) || vm.zones.defaultTz;
                    const dayAbbr = zoneShortAbbr(dayTz, day.date);
                    const stops = [...(day.stops || [])].sort((a, b) => {
                      if (a.start_time && b.start_time) return String(a.start_time).localeCompare(String(b.start_time));
                      if (a.start_time) return -1;
                      if (b.start_time) return 1;
                      return (a.position ?? 0) - (b.position ?? 0);
                    });
                    const stays = vm.lodgingsByDayId.get(day.id) || [];
                    const dayComments = getCommentCount(vm, `day:${day.id}`);
                    const isDragOver = dragOverDayId === day.id;

                    return (
                      <div
                        key={day.id}
                        id={`day-${day.id}`}
                        onDragOver={(e) => {
                          if (!vm.canEdit) return;
                          e.preventDefault();
                          setDragOverDayId(day.id);
                        }}
                        onDragLeave={() => setDragOverDayId((cur) => (cur === day.id ? null : cur))}
                        onDrop={(e) => handleDropIdeaOnDay(e, day.id)}
                        className={`scroll-mt-4 transition-colors ${
                          isDragOver ? 'bg-accent-soft' : ''
                        }`}
                      >
                        {/* Day Header Bar */}
                        <div className="flex items-center justify-between bg-surface-subtle px-4 py-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setCollapsedDays((prev) => ({ ...prev, [day.id]: !prev[day.id] }))}
                              className="text-xs text-ink-muted hover:text-ink"
                            >
                              {isDayCollapsed ? '▸' : '▾'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setInspect(makeInspectParam('day', day.id))}
                              className="truncate text-left text-xs font-semibold text-ink hover:text-accent"
                            >
                              {formatDayHeading(day.date)}
                              {day.title ? ` — ${day.title}` : ''}
                            </button>
                            {dayAbbr && (
                              <span className="shrink-0 text-[11px] text-ink-muted">{dayAbbr}</span>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {dayComments > 0 && (
                              <button
                                type="button"
                                onClick={() => setInspect(makeInspectParam('day', day.id))}
                                className="text-[11px] text-ink-muted hover:text-accent"
                              >
                                💬 {dayComments}
                              </button>
                            )}
                            {vm.canEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setQuickAddDayId(quickAddDayId === day.id ? null : day.id);
                                  setQuickTitle('');
                                  setQuickTime('');
                                }}
                                className="rounded px-2 py-0.5 text-xs font-medium text-accent hover:bg-surface"
                              >
                                + Add
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Day Items (Max 3 data points per row) */}
                        {!isDayCollapsed && (
                          <div className="divide-y divide-border">
                            {stops.map((stop) => {
                              const param = makeInspectParam('stop', stop.id, stop.stop_type);
                              const isSelected = inspectParam === param;
                              const timeSummary = formatStopTimeSummary(stop, day.date, dayTz);
                              const detail = stopPrimaryDetail(stop);
                              const commentCount = getCommentCount(vm, `stop:${stop.id}`);
                              const attCount = (stop.attachments || []).length;

                              return (
                                <button
                                  key={stop.id}
                                  type="button"
                                  onClick={() => setInspect(param)}
                                  className={`flex w-full items-center gap-4 px-4 py-2.5 text-left transition-colors ${
                                    isSelected ? 'bg-accent-soft' : 'hover:bg-surface-subtle'
                                  }`}
                                >
                                  {/* (1) Local Time / Cross-TZ arrival badge */}
                                  <div className="w-36 shrink-0">
                                    <div className="text-xs font-medium text-ink">{timeSummary.primary}</div>
                                    {timeSummary.crossBadge && (
                                      <div className="text-[11px] font-medium text-accent">{timeSummary.crossBadge}</div>
                                    )}
                                  </div>

                                  {/* (2) Type icon + Title */}
                                  <div className="flex min-w-0 flex-1 items-center gap-2">
                                    <span
                                      className={`shrink-0 text-xs ${
                                        stop.stop_type === 'travel'
                                          ? 'text-info'
                                          : stop.stop_type === 'event'
                                            ? 'text-warn'
                                            : 'text-accent'
                                      }`}
                                      title={STOP_TYPE_LABELS[stop.stop_type] || 'Item'}
                                    >
                                      {typeIcon(stop.stop_type)}
                                    </span>
                                    <span className="truncate text-sm font-medium text-ink">{stop.title}</span>
                                  </div>

                                  {/* (3) Primary detail + subtle attachment/comment counters */}
                                  <div className="flex max-w-xs shrink-0 items-center gap-2.5 text-xs text-ink-muted">
                                    {detail && <span className="truncate">{detail}</span>}
                                    {commentCount > 0 && <span className="shrink-0">💬 {commentCount}</span>}
                                    {attCount > 0 && <span className="shrink-0">📎 {attCount}</span>}
                                  </div>
                                </button>
                              );
                            })}

                            {/* Lodging / Overnight Stays for this day */}
                            {stays.map((stay) => {
                              const param = makeInspectParam('lodging', stay.id);
                              const isSelected = inspectParam === param;
                              const commentCount = getCommentCount(vm, `lodging:${stay.id}`);
                              const attCount = (stay.attachments || []).length;
                              return (
                                <button
                                  key={`stay-${stay.id}`}
                                  type="button"
                                  onClick={() => setInspect(param)}
                                  className={`flex w-full items-center gap-4 px-4 py-2 text-left transition-colors ${
                                    isSelected ? 'bg-accent-soft' : 'hover:bg-surface-subtle'
                                  }`}
                                >
                                  <div className="w-36 shrink-0 text-xs text-ink-muted">Overnight</div>
                                  <div className="flex min-w-0 flex-1 items-center gap-2">
                                    <span className="shrink-0 text-xs text-ink-muted">⌂</span>
                                    <span className="truncate text-sm font-medium text-ink">{stay.name}</span>
                                  </div>
                                  <div className="flex max-w-xs shrink-0 items-center gap-2.5 text-xs text-ink-muted">
                                    {stay.address && <span className="truncate">{stay.address}</span>}
                                    {commentCount > 0 && <span className="shrink-0">💬 {commentCount}</span>}
                                    {attCount > 0 && <span className="shrink-0">📎 {attCount}</span>}
                                  </div>
                                </button>
                              );
                            })}

                            {stops.length === 0 && stays.length === 0 && quickAddDayId !== day.id && (
                              <div className="px-4 py-3 text-xs text-ink-muted">
                                Open day{vm.canEdit ? ' — drop an idea here or click + Add.' : '.'}
                              </div>
                            )}

                            {/* Inline Quick-Add Row */}
                            {vm.canEdit && quickAddDayId === day.id && (
                              <form
                                onSubmit={(e) => handleQuickAdd(e, day.id)}
                                className="flex flex-wrap items-center gap-2 bg-surface-subtle px-4 py-2.5"
                              >
                                <select
                                  value={quickType}
                                  onChange={(e) => setQuickType(e.target.value)}
                                  className="rounded border border-border bg-surface px-2 py-1 text-xs text-ink"
                                >
                                  <option value="activity">Activity</option>
                                  <option value="travel">Travel</option>
                                  <option value="event">Event</option>
                                </select>
                                <input
                                  type="time"
                                  value={quickTime}
                                  onChange={(e) => setQuickTime(e.target.value)}
                                  className="rounded border border-border bg-surface px-2 py-1 text-xs text-ink"
                                />
                                <input
                                  autoFocus
                                  type="text"
                                  value={quickTitle}
                                  onChange={(e) => setQuickTitle(e.target.value)}
                                  placeholder="Title (e.g. Flight to Tokyo, Dinner at…)"
                                  className="min-w-48 flex-1 rounded border border-border bg-surface px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  disabled={savingQuick || !quickTitle.trim()}
                                  className="rounded bg-accent px-3 py-1 text-xs font-medium text-surface disabled:opacity-50"
                                >
                                  {savingQuick ? 'Adding…' : 'Add'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickAddDayId(null)}
                                  className="px-2 py-1 text-xs text-ink-muted hover:text-ink"
                                >
                                  Cancel
                                </button>
                              </form>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. Table Lens (/trips/:tripId/table) — Flat Master Schedule Table
 * ============================================================================ */

export function TableLens() {
  const { vm, inspectParam, setInspect, activeLegFilter } = useOutletContext();
  const [legFilter, setLegFilter] = useState(activeLegFilter ? String(activeLegFilter) : 'all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    setLegFilter(activeLegFilter ? String(activeLegFilter) : 'all');
  }, [activeLegFilter]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vm.allScheduledStops.filter((s) => {
      if (legFilter !== 'all' && String(s.leg?.id || '') !== legFilter) return false;
      if (typeFilter !== 'all' && s.stop_type !== typeFilter) return false;
      if (!q) return true;
      return (
        (s.title || '').toLowerCase().includes(q) ||
        stopPrimaryDetail(s).toLowerCase().includes(q) ||
        (s.day?.date || '').includes(q)
      );
    });
  }, [vm.allScheduledStops, legFilter, typeFilter, search]);

  return (
    <div className="mx-auto max-w-5xl px-6 py-6">
      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search schedule…"
          className="w-56 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
        />
        <select
          value={legFilter}
          onChange={(e) => setLegFilter(e.target.value)}
          className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="all">All legs</option>
          {vm.legs.map((l) => (
            <option key={l.id} value={String(l.id)}>{l.title}</option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="all">All types</option>
          <option value="activity">Activity</option>
          <option value="travel">Travel</option>
          <option value="event">Event</option>
        </select>
        <span className="ml-auto text-xs text-ink-muted">{rows.length} items</span>
      </div>

      <div className="overflow-x-auto border-y border-border bg-surface">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-surface-subtle text-[11px] uppercase tracking-wide text-ink-muted">
              <th className="px-4 py-2 font-medium">Date & Time</th>
              <th className="px-4 py-2 font-medium">Item</th>
              <th className="px-4 py-2 font-medium">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-ink-muted">
                  No scheduled items match the current filters.
                </td>
              </tr>
            )}
            {rows.map((stop) => {
              const param = makeInspectParam('stop', stop.id, stop.stop_type);
              const isSelected = inspectParam === param;
              const timeSummary = formatStopTimeSummary(stop, stop.day?.date, stop.effectiveTz);
              const detail = stopPrimaryDetail(stop);
              const commentCount = getCommentCount(vm, `stop:${stop.id}`);
              const attCount = (stop.attachments || []).length;

              return (
                <tr
                  key={stop.id}
                  onClick={() => setInspect(param)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? 'bg-accent-soft' : 'hover:bg-surface-subtle'
                  }`}
                >
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <div className="font-medium text-ink">
                      {formatShortDate(stop.day?.date)} · {timeSummary.primary}
                    </div>
                    {timeSummary.crossBadge && (
                      <div className="text-[11px] font-medium text-accent">{timeSummary.crossBadge}</div>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className={stop.stop_type === 'travel' ? 'text-info' : 'text-accent'}>
                        {typeIcon(stop.stop_type)}
                      </span>
                      <span className="font-medium text-ink">{stop.title}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-ink-muted">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate">{detail || '—'}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        {commentCount > 0 && <span>💬 {commentCount}</span>}
                        {attCount > 0 && <span>📎 {attCount}</span>}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. Calendar Lens (/trips/:tripId/calendar) — Multi-Day Calendar Grid
 * ============================================================================ */

export function CalendarLens() {
  const { vm, inspectParam, setInspect, activeLegFilter } = useOutletContext();

  const days = useMemo(() => {
    if (!activeLegFilter) return vm.days;
    return vm.days.filter((d) => d.leg_id === activeLegFilter);
  }, [vm.days, activeLegFilter]);

  return (
    <div className="px-6 py-6">
      {days.length === 0 ? (
        <div className="border-y border-border bg-surface px-6 py-10 text-center text-xs text-ink-muted">
          No scheduled days to display on the calendar.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-px border border-border bg-border sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
          {days.map((day) => {
            const leg = day.leg_id ? vm.legById.get(day.leg_id) : null;
            const dayTz = vm.zones.dayZone.get(day.id) || vm.zones.defaultTz;
            const stops = [...(day.stops || [])].sort((a, b) => {
              if (a.start_time && b.start_time) return String(a.start_time).localeCompare(String(b.start_time));
              if (a.start_time) return -1;
              if (b.start_time) return 1;
              return (a.position ?? 0) - (b.position ?? 0);
            });

            return (
              <div key={day.id} className="flex min-h-48 flex-col bg-surface">
                <button
                  type="button"
                  onClick={() => setInspect(makeInspectParam('day', day.id))}
                  className="border-b border-border bg-surface-subtle px-3 py-2 text-left hover:text-accent"
                >
                  <div className="text-xs font-semibold text-ink">{formatDayHeading(day.date)}</div>
                  {(leg || day.title) && (
                    <div className="truncate text-[11px] text-ink-muted">
                      {[leg?.title, day.title].filter(Boolean).join(' · ')}
                    </div>
                  )}
                </button>
                <div className="flex-1 divide-y divide-border">
                  {stops.length === 0 && (
                    <div className="px-3 py-4 text-[11px] text-ink-muted">Open</div>
                  )}
                  {stops.map((stop) => {
                    const param = makeInspectParam('stop', stop.id, stop.stop_type);
                    const isSelected = inspectParam === param;
                    const timeSummary = formatStopTimeSummary(stop, day.date, dayTz);
                    const commentCount = getCommentCount(vm, `stop:${stop.id}`);
                    const attCount = (stop.attachments || []).length;

                    return (
                      <button
                        key={stop.id}
                        type="button"
                        onClick={() => setInspect(param)}
                        className={`block w-full px-3 py-2 text-left transition-colors ${
                          isSelected ? 'bg-accent-soft' : 'hover:bg-surface-subtle'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px] text-ink-muted">
                          <span className="font-medium text-ink">{timeSummary.primary}</span>
                          <span className="flex gap-1">
                            {commentCount > 0 && <span>💬{commentCount}</span>}
                            {attCount > 0 && <span>📎{attCount}</span>}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-xs font-medium text-ink">
                          <span className="mr-1 text-accent">{typeIcon(stop.stop_type)}</span>
                          {stop.title}
                        </div>
                        {timeSummary.crossBadge && (
                          <div className="text-[11px] text-accent">{timeSummary.crossBadge}</div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 4. Documents Lens (/trips/:tripId/documents) — Global Rollup
 * ============================================================================ */

export function DocumentsLens() {
  const { vm, setInspect } = useOutletContext();
  const [kindFilter, setKindFilter] = useState('all');

  const docs = useMemo(() => {
    return vm.documents.filter((d) => {
      if (kindFilter === 'all') return true;
      return d.kind === kindFilter;
    });
  }, [vm.documents, kindFilter]);

  return (
    <div className="mx-auto max-w-4xl px-6 py-6">
      <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">Documents & Media</h2>
          <p className="text-xs text-ink-muted">
            All tickets, reservations, links, and photos attached across this trip.
          </p>
        </div>
        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
          className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="all">All ({vm.documents.length})</option>
          <option value="document">Documents</option>
          <option value="image">Images</option>
          <option value="url">Links</option>
        </select>
      </div>

      <div className="divide-y divide-border border-y border-border bg-surface">
        {docs.length === 0 && (
          <div className="px-4 py-10 text-center text-xs text-ink-muted">
            No documents or links attached yet. Open any item in the Inspector and use the Files & Images tab to upload.
          </div>
        )}
        {docs.map((doc) => {
          const href = doc.resolved_url || doc.url || doc.file_url || '';
          return (
            <div key={`${doc.entityType}-${doc.entityId}-${doc.id}`} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-surface-subtle">
              <div className="min-w-0 flex-1">
                <a
                  href={href || '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="block truncate text-sm font-medium text-accent hover:underline"
                >
                  {doc.title || doc.url || 'Untitled file'}
                </a>
                <div className="mt-0.5 text-xs text-ink-muted">
                  {doc.kind || 'file'} · {doc.entityTitle}
                  {doc.dayDate ? ` (${formatShortDate(doc.dayDate)})` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspect(makeInspectParam(doc.entityType, doc.entityId, doc.stopType))}
                className="shrink-0 rounded border border-border bg-surface px-2.5 py-1 text-xs text-ink-muted hover:border-accent hover:text-accent"
              >
                Inspect item
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
 * 5. Report Lens (/trips/:tripId/report) — Multi-level Markdown Report
 * ============================================================================ */

export function ReportLens() {
  const { vm } = useOutletContext();
  const [kind, setKind] = useState('summary');
  const [sections, setSections] = useState({ overview: true, days: true, todos: true, expenses: true });
  const [viewMode, setViewMode] = useState('formatted');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ kind });
    if (kind === 'full') {
      const selected = Object.entries(sections)
        .filter(([, on]) => on)
        .map(([k]) => k);
      if (selected.length) params.set('sections', selected.join(','));
    }
    api
      .json(`/api/trips/trips/${vm.raw.id}/report/?${params}`)
      .then((data) => {
        if (active) setReport(data);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [vm.raw.id, kind, sections]);

  const markdown = report?.markdown || '';

  const handleCopyMarkdown = async () => {
    if (!markdown) return;
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!markdown) return;
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(vm.raw.title || 'trip').replace(/[^a-z0-9-_]+/gi, '_')}_${kind}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-6">
      {/* Controls */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'summary', label: 'Summary' },
            { id: 'full', label: 'Full Report' },
            { id: 'expenses', label: 'Expenses' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setKind(opt.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                kind === opt.id
                  ? 'bg-accent text-surface'
                  : 'border border-border bg-surface text-ink hover:bg-surface-subtle'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'formatted' ? 'raw' : 'formatted')}
            className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink-muted hover:text-ink"
          >
            {viewMode === 'formatted' ? 'Raw Markdown' : 'Formatted'}
          </button>
          <button
            type="button"
            onClick={handleCopyMarkdown}
            disabled={!markdown}
            className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:border-accent disabled:opacity-50"
          >
            {copied ? 'Copied!' : 'Copy .md'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!markdown}
            className="rounded-md bg-accent px-2.5 py-1.5 text-xs font-medium text-surface disabled:opacity-50"
          >
            Download .md
          </button>
        </div>
      </div>

      {kind === 'full' && (
        <div className="mb-4 flex flex-wrap items-center gap-4 text-xs text-ink">
          {[
            ['overview', 'Overview'],
            ['days', 'Day by day'],
            ['todos', 'To-dos'],
            ['expenses', 'Expenses'],
          ].map(([k, label]) => (
            <label key={k} className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={sections[k]}
                onChange={(e) => setSections((s) => ({ ...s, [k]: e.target.checked }))}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      )}

      {error && <p className="mb-4 rounded bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p>}

      <div className="border-y border-border bg-surface px-6 py-6">
        {loading ? (
          <p className="text-xs text-ink-muted">Generating report…</p>
        ) : viewMode === 'raw' ? (
          <pre className="whitespace-pre-wrap font-mono text-xs text-ink">{markdown}</pre>
        ) : (
          <div className="prose prose-sm max-w-none text-ink">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
}
