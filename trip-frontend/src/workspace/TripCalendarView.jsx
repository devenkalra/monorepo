import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  epochToZoned,
  isValidZone,
  localZone,
  zonedToEpoch,
} from '@bldrdojo/timezones';
import {
  addDaysIso,
  formatDayHeading,
  formatShortDate,
  formatTime12h,
  makeInspectParam,
  parseIsoDate,
  zoneLabel,
  zoneShortAbbr,
} from './tripModel';

const HOUR_HEIGHT = 56; // px per hour in Day & Week time grids
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toIsoDate(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function startOfWeekIso(iso) {
  const dt = parseIsoDate(iso) || new Date();
  const diff = dt.getDay(); // Sunday = 0
  dt.setDate(dt.getDate() - diff);
  return toIsoDate(dt);
}

function addMonthsIso(iso, delta) {
  const dt = parseIsoDate(iso) || new Date();
  dt.setDate(1);
  dt.setMonth(dt.getMonth() + delta);
  return toIsoDate(dt);
}

function getMonthGridDates(anchorIso) {
  const dt = parseIsoDate(anchorIso) || new Date();
  const year = dt.getFullYear();
  const month = dt.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const lastOfMonth = new Date(year, month + 1, 0);
  const start = new Date(firstOfMonth);
  start.setDate(start.getDate() - firstOfMonth.getDay());
  const end = new Date(lastOfMonth);
  end.setDate(end.getDate() + (6 - lastOfMonth.getDay()));

  const dates = [];
  const cur = new Date(start);
  while (cur <= end) {
    dates.push({
      iso: toIsoDate(cur),
      inMonth: cur.getMonth() === month,
      dayNum: cur.getDate(),
    });
    cur.setDate(cur.getDate() + 1);
  }
  return { dates, monthLabel: firstOfMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) };
}

function formatHourLabel(hour, compact = false) {
  if (compact) {
    if (hour === 0) return '12a';
    if (hour < 12) return `${hour}a`;
    if (hour === 12) return '12p';
    return `${hour - 12}p`;
  }
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

function parseMinutes(hhmm) {
  if (!hhmm) return 0;
  const [h, m] = String(hhmm).split(':').map(Number);
  return (Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(m) ? 0 : m);
}

function typeIcon(stopType) {
  if (stopType === 'travel') return '✈';
  if (stopType === 'event') return '★';
  if (stopType === 'food') return '🍽';
  return '●';
}

function stopColors(stopType, isSelected) {
  if (stopType === 'travel') {
    return isSelected
      ? 'border-sky-500 bg-sky-100 text-sky-950 ring-2 ring-sky-400/50'
      : 'border-sky-300/90 bg-sky-50/95 text-sky-950 hover:bg-sky-100/90';
  }
  if (stopType === 'event') {
    return isSelected
      ? 'border-violet-500 bg-violet-100 text-violet-950 ring-2 ring-violet-400/50'
      : 'border-violet-300/90 bg-violet-50/95 text-violet-950 hover:bg-violet-100/90';
  }
  if (stopType === 'food') {
    return isSelected
      ? 'border-amber-500 bg-amber-100 text-amber-950 ring-2 ring-amber-400/50'
      : 'border-amber-300/90 bg-amber-50/95 text-amber-950 hover:bg-amber-100/90';
  }
  return isSelected
    ? 'border-teal-600 bg-teal-100 text-teal-950 ring-2 ring-teal-500/40'
    : 'border-teal-300/90 bg-teal-50/95 text-teal-950 hover:bg-teal-100/90';
}

/**
 * Project all scheduled stops into the chosen viewTz.
 * - Stops with start_time become 1+ daily timed segments in viewTz (splitting cleanly across midnight).
 * - Stops without start_time are grouped under their assigned day.date in untimedByDate.
 */
function projectStopsForTimezone(vm, viewTz) {
  const timedByDate = new Map();
  const untimedByDate = new Map();

  const pushTimed = (iso, seg) => {
    if (!timedByDate.has(iso)) timedByDate.set(iso, []);
    timedByDate.get(iso).push(seg);
  };
  const pushUntimed = (iso, entry) => {
    if (!untimedByDate.has(iso)) untimedByDate.set(iso, []);
    untimedByDate.get(iso).push(entry);
  };

  for (const day of vm.days) {
    if (!day.date) continue;
    const dayTz = vm.zones.dayZone.get(day.id) || vm.zones.defaultTz;
    const stops = [...(day.stops || [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

    for (const stop of stops) {
      if (!stop.start_time) {
        pushUntimed(day.date, { stop, day });
        continue;
      }

      const sourceTz = isValidZone(stop.timezone) ? stop.timezone : dayTz;
      const startMs = zonedToEpoch(day.date, stop.start_time, sourceTz);
      if (Number.isNaN(startMs)) {
        pushUntimed(day.date, { stop, day });
        continue;
      }

      const hasExplicitDuration = Boolean(stop.duration_minutes && Number(stop.duration_minutes) > 0);
      const durationMin = hasExplicitDuration ? Number(stop.duration_minutes) : 60;
      const endMs = startMs + durationMin * 60_000;

      const startInView = epochToZoned(startMs, viewTz);
      const endInView = epochToZoned(endMs, viewTz);

      const startMin = parseMinutes(startInView.time);
      const endMinRaw = parseMinutes(endInView.time);

      const startLabel = formatTime12h(startInView.time);
      const shortStartLabel = startLabel.replace(':00 ', '');
      const endLabel = hasExplicitDuration ? formatTime12h(endInView.time) : '';
      const timeRangeLabel = endLabel ? `${startLabel} – ${endLabel}` : startLabel;

      const sourceAbbr = zoneShortAbbr(sourceTz, day.date);
      const viewAbbr = zoneShortAbbr(viewTz, startInView.date);
      const origNote =
        sourceTz !== viewTz
          ? `${formatTime12h(stop.start_time)} ${sourceAbbr}`
          : '';

      if (startInView.date === endInView.date) {
        const clampedEnd = Math.max(startMin + 25, endMinRaw || (endMs > startMs ? 1440 : startMin + 30));
        pushTimed(startInView.date, {
          key: `${stop.id}-${startInView.date}`,
          stop,
          day,
          dateIso: startInView.date,
          startMin,
          endMin: Math.min(1440, clampedEnd),
          shortStartLabel,
          timeRangeLabel,
          origNote,
          viewAbbr,
          isStart: true,
          isEnd: true,
        });
      } else {
        // Multi-day segment split across midnight in viewTz (cap at 7 days for safety)
        let curIso = startInView.date;
        let guard = 0;
        while (curIso <= endInView.date && guard < 7) {
          const isStart = curIso === startInView.date;
          const isEnd = curIso === endInView.date;
          const segStart = isStart ? startMin : 0;
          const segEnd = isEnd ? endMinRaw : 1440;
          if (!isEnd || segEnd > 0) {
            pushTimed(curIso, {
              key: `${stop.id}-${curIso}`,
              stop,
              day,
              dateIso: curIso,
              startMin: segStart,
              endMin: Math.min(1440, Math.max(segStart + 25, segEnd)),
              shortStartLabel: isStart ? shortStartLabel : '↳',
              timeRangeLabel: isStart ? timeRangeLabel : `cont. until ${endLabel || startLabel}`,
              origNote: isStart ? origNote : '',
              viewAbbr,
              isStart,
              isEnd,
            });
          }
          curIso = addDaysIso(curIso, 1);
          guard += 1;
        }
      }
    }
  }

  for (const [, list] of timedByDate) {
    list.sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  }

  return { timedByDate, untimedByDate };
}

/**
 * Assign side-by-side columns for overlapping segments in a single day.
 */
function layoutDaySegments(segments) {
  if (!segments || segments.length === 0) return [];
  const sorted = [...segments].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  // Group into connected overlap clusters
  const clusters = [];
  let currentCluster = [];
  let clusterEnd = -1;

  for (const seg of sorted) {
    if (currentCluster.length === 0 || seg.startMin < clusterEnd) {
      currentCluster.push(seg);
      clusterEnd = Math.max(clusterEnd, seg.endMin);
    } else {
      clusters.push(currentCluster);
      currentCluster = [seg];
      clusterEnd = seg.endMin;
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster);

  const positioned = [];
  for (const cluster of clusters) {
    const colEnds = [];
    const items = [];
    for (const seg of cluster) {
      let col = colEnds.findIndex((end) => end <= seg.startMin);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(seg.endMin);
      } else {
        colEnds[col] = seg.endMin;
      }
      items.push({ ...seg, col });
    }
    const totalCols = colEnds.length;
    for (const item of items) {
      positioned.push({ ...item, totalCols });
    }
  }
  return positioned;
}

export default function TripCalendarView() {
  const { vm, inspectParam, setInspect } = useOutletContext();
  const tripId = vm.raw?.id;

  // Remembered calendar view mode ('day' | 'week' | 'month')
  const [viewMode, setViewMode] = useState(() => {
    try {
      const saved = localStorage.getItem('trip_calendar_view_mode');
      if (saved === 'day' || saved === 'week' || saved === 'month') return saved;
    } catch {
      // ignore storage errors
    }
    return 'week';
  });

  // Available timezones for the dropdown: trip's distinct timezones (+ browser local if different)
  const tzOptions = useMemo(() => {
    const opts = [];
    const seen = new Set();
    const list = vm.tripTimezones?.length ? vm.tripTimezones : [vm.zones.defaultTz];
    for (const tz of list) {
      if (tz && isValidZone(tz) && !seen.has(tz)) {
        seen.add(tz);
        opts.push({ tz, label: zoneLabel(tz), isLocalExtra: false });
      }
    }
    const browserTz = localZone();
    if (browserTz && isValidZone(browserTz) && !seen.has(browserTz)) {
      seen.add(browserTz);
      opts.push({ tz: browserTz, label: `${zoneLabel(browserTz)} · Local`, isLocalExtra: true });
    }
    return opts;
  }, [vm.tripTimezones, vm.zones.defaultTz]);

  // Remembered timezone per trip
  const tzStorageKey = tripId ? `trip_calendar_tz_${tripId}` : 'trip_calendar_tz_default';
  const [viewTz, setViewTz] = useState(() => {
    try {
      const saved = localStorage.getItem(tzStorageKey);
      if (saved && isValidZone(saved)) return saved;
    } catch {
      // ignore
    }
    return vm.zones.defaultTz;
  });

  // Sync viewTz when switching trips
  useEffect(() => {
    try {
      const saved = localStorage.getItem(tzStorageKey);
      if (saved && isValidZone(saved)) {
        setViewTz(saved);
        return;
      }
    } catch {
      // ignore
    }
    setViewTz(vm.zones.defaultTz);
  }, [tzStorageKey, vm.zones.defaultTz]);

  const handleTzChange = (nextTz) => {
    setViewTz(nextTz);
    try {
      localStorage.setItem(tzStorageKey, nextTz);
    } catch {
      // ignore
    }
  };

  const handleModeChange = (nextMode) => {
    setViewMode(nextMode);
    try {
      localStorage.setItem('trip_calendar_view_mode', nextMode);
    } catch {
      // ignore
    }
  };

  // Collapsible untimed ("Anytime") block toggle
  const [untimedCollapsed, setUntimedCollapsed] = useState(false);

  // Anchor date (ISO YYYY-MM-DD) — defaults to first scheduled day of trip
  const firstTripDate = vm.days[0]?.date || toIsoDate(new Date());
  const [anchorDate, setAnchorDate] = useState(firstTripDate);

  useEffect(() => {
    setAnchorDate(firstTripDate);
  }, [tripId, firstTripDate]);

  const dayByDate = useMemo(() => {
    const map = new Map();
    for (const d of vm.days) {
      if (d.date) map.set(d.date, d);
    }
    return map;
  }, [vm.days]);

  const { timedByDate, untimedByDate } = useMemo(
    () => projectStopsForTimezone(vm, viewTz),
    [vm, viewTz],
  );

  // Rolling 7-day window starting on anchorDate (so Trip Start is column 1 and Prev/Next slide by 1 day)
  const weekDates = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDaysIso(anchorDate, i));
  }, [anchorDate]);

  // Columns rendered in the time grid: always 1 in Day mode, always 7 in Week mode
  const visibleDates = useMemo(() => {
    if (viewMode === 'day') return [anchorDate];
    if (viewMode === 'week') return weekDates;
    return [];
  }, [viewMode, anchorDate, weekDates]);

  const monthData = useMemo(
    () => (viewMode === 'month' ? getMonthGridDates(anchorDate) : null),
    [viewMode, anchorDate],
  );

  // Auto-scroll time grid to earliest timed event (minus 1h) or 7 AM
  const scrollContainerRef = useRef(null);
  useEffect(() => {
    if (viewMode === 'month') return;
    const el = scrollContainerRef.current;
    if (!el) return;
    let earliestMin = 7 * 60;
    let foundAny = false;
    for (const iso of visibleDates) {
      const segs = timedByDate.get(iso);
      if (segs && segs.length > 0) {
        if (!foundAny) {
          earliestMin = segs[0].startMin;
          foundAny = true;
        } else {
          earliestMin = Math.min(earliestMin, segs[0].startMin);
        }
      }
    }
    const targetHour = Math.max(0, Math.floor(earliestMin / 60) - 1);
    el.scrollTop = targetHour * HOUR_HEIGHT;
  }, [viewMode, anchorDate, viewTz]); // eslint-disable-line react-hooks/exhaustive-deps

  const stepRange = (delta) => {
    if (viewMode === 'day' || viewMode === 'week') setAnchorDate((d) => addDaysIso(d, delta));
    else setAnchorDate((d) => addMonthsIso(d, delta));
  };

  const rangeHeading = useMemo(() => {
    if (viewMode === 'day') return formatDayHeading(anchorDate);
    if (viewMode === 'week') {
      const start = weekDates[0];
      const end = weekDates[weekDates.length - 1];
      return `${formatShortDate(start)} – ${formatShortDate(end)}`;
    }
    return monthData?.monthLabel || '';
  }, [viewMode, anchorDate, weekDates, monthData]);

  const anyUntimedInVisible = useMemo(
    () => visibleDates.some((iso) => (untimedByDate.get(iso) || []).length > 0),
    [visibleDates, untimedByDate],
  );

  if (vm.days.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-surface px-6 py-10 text-center text-xs text-ink-muted">
        No scheduled days to display on the calendar.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Top Toolbar: Navigation | View Mode (Day / Week / Month) | Timezone Dropdown */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border bg-surface px-3 py-2.5">
        {/* Left: Prev / Range / Next + Trip Start */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => stepRange(-1)}
            aria-label="Previous"
            className="inline-flex h-8 items-center rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-subtle"
          >
            ‹ Prev
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(firstTripDate)}
            className="inline-flex h-8 items-center rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-subtle"
            title="Jump to trip start"
          >
            Trip start
          </button>
          <button
            type="button"
            onClick={() => stepRange(1)}
            aria-label="Next"
            className="inline-flex h-8 items-center rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-subtle"
          >
            Next ›
          </button>
          <span className="ml-1 text-sm font-semibold text-ink">{rangeHeading}</span>
        </div>

        {/* Right: Timezone selector + Day/Week/Month switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-ink-muted">
            <span className="hidden sm:inline">TZ:</span>
            <select
              aria-label="Calendar timezone"
              value={viewTz}
              onChange={(e) => handleTzChange(e.target.value)}
              className="h-8 max-w-[200px] rounded-lg border border-border bg-surface-subtle px-2 text-xs font-medium text-ink focus:border-accent focus:outline-none"
            >
              {tzOptions.map((opt) => (
                <option key={opt.tz} value={opt.tz}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div
            role="tablist"
            aria-label="Calendar view mode"
            className="inline-flex rounded-lg border border-border bg-surface-subtle p-0.5"
          >
            {[
              { id: 'day', label: 'Day' },
              { id: 'week', label: 'Week' },
              { id: 'month', label: 'Month' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={viewMode === m.id}
                onClick={() => handleModeChange(m.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === m.id
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ================= DAY / WEEK TIME-GRID VIEW ================= */}
      {(viewMode === 'day' || viewMode === 'week') && (() => {
        const isWeekGrid = visibleDates.length > 1;
        const gridColsCls = isWeekGrid
          ? 'grid-cols-[34px_repeat(7,minmax(0,1fr))] sm:grid-cols-[48px_repeat(7,minmax(0,1fr))]'
          : 'grid-cols-[46px_minmax(0,1fr)] sm:grid-cols-[54px_minmax(0,1fr)]';

        return (
          <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-surface">
            <div className="w-full min-w-0">
              {/* Sticky Day Column Headers */}
              <div className={`grid border-b border-border bg-surface-subtle/70 ${gridColsCls}`}>
                <div className="flex items-center justify-center border-r border-border px-0.5 py-2 text-[9px] font-semibold uppercase tracking-tight text-ink-muted sm:px-1 sm:text-[10px]">
                  {zoneShortAbbr(viewTz, anchorDate)}
                </div>
                {visibleDates.map((iso) => {
                  const day = dayByDate.get(iso);
                  const leg = day?.leg_id ? vm.legById.get(day.leg_id) : null;
                  const dt = parseIsoDate(iso);
                  const dayParam = day ? makeInspectParam('day', day.id) : null;
                  const isDaySelected = dayParam && inspectParam === dayParam;

                  return (
                    <div
                      key={iso}
                      onClick={() => {
                        if (dayParam) setInspect(dayParam);
                      }}
                      className={`min-w-0 border-r border-border px-1 py-1.5 last:border-r-0 sm:px-2 sm:py-2 ${
                        day ? 'cursor-pointer hover:bg-surface' : 'opacity-65'
                      } ${isDaySelected ? 'bg-accent-soft' : ''}`}
                    >
                      {isWeekGrid ? (
                        <>
                          <div className="flex flex-col items-center justify-between gap-0.5 sm:flex-row sm:gap-1">
                            <span className="truncate text-[10px] font-medium uppercase tracking-wide text-ink-muted sm:text-[11px]">
                              <span className="sm:hidden">{dt ? WEEKDAYS_SHORT[dt.getDay()].slice(0, 2) : ''}</span>
                              <span className="hidden sm:inline">{dt ? WEEKDAYS_SHORT[dt.getDay()] : ''}</span>
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAnchorDate(iso);
                                handleModeChange('day');
                              }}
                              title="Open Day view"
                              className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[11px] font-semibold transition-colors sm:h-6 sm:min-w-6 sm:text-xs ${
                                day
                                  ? 'bg-accent-soft text-accent hover:bg-accent hover:text-surface'
                                  : 'text-ink-muted hover:bg-surface'
                              }`}
                            >
                              {dt?.getDate()}
                            </button>
                          </div>
                          <div className="mt-0.5 hidden truncate text-[11px] font-medium text-ink sm:block">
                            {day?.title || leg?.title || (day ? 'Trip day' : '')}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                            {dt ? WEEKDAYS_SHORT[dt.getDay()] : ''}
                          </div>
                          <div className="mt-0.5 truncate text-sm font-semibold text-ink">
                            {formatDayHeading(iso)}
                            {day?.title ? ` — ${day.title}` : ''}
                          </div>
                          {leg && (
                            <div className="truncate text-[11px] text-ink-muted">{leg.title}</div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Collapsible Untimed ("Anytime") Band at top of Day/Week */}
              {anyUntimedInVisible && (
                <div className={`grid border-b border-border bg-surface-subtle/40 ${gridColsCls}`}>
                  <button
                    type="button"
                    onClick={() => setUntimedCollapsed((c) => !c)}
                    title={untimedCollapsed ? 'Expand untimed items' : 'Collapse untimed items'}
                    className="flex flex-col items-center justify-center gap-0.5 border-r border-border px-0.5 py-2 text-[9px] font-semibold text-ink-muted hover:bg-surface-subtle hover:text-ink sm:px-1 sm:text-[10px]"
                  >
                    <span>{untimedCollapsed ? '▸' : '▾'}</span>
                    <span className="leading-tight sm:hidden">All</span>
                    <span className="hidden leading-tight sm:inline">Anytime</span>
                  </button>

                  {visibleDates.map((iso) => {
                    const untimed = untimedByDate.get(iso) || [];
                    return (
                      <div
                        key={iso}
                        className="min-w-0 border-r border-border p-0.5 last:border-r-0 sm:p-1.5"
                      >
                        {untimed.length === 0 ? null : untimedCollapsed ? (
                          <button
                            type="button"
                            onClick={() => setUntimedCollapsed(false)}
                            className="w-full truncate rounded border border-dashed border-border bg-surface px-1 py-0.5 text-center text-[10px] font-medium text-ink-muted hover:border-accent hover:text-accent sm:rounded-md sm:px-2 sm:py-1 sm:text-left sm:text-[11px]"
                          >
                            <span className="sm:hidden">{untimed.length} ▾</span>
                            <span className="hidden sm:inline">{untimed.length} untimed ▾</span>
                          </button>
                        ) : (
                          <div className="space-y-1">
                            {untimed.map(({ stop }) => {
                              const param = makeInspectParam('stop', stop.id, stop.stop_type);
                              const isSelected = inspectParam === param;
                              return (
                                <button
                                  key={stop.id}
                                  type="button"
                                  onClick={() => setInspect(param)}
                                  title={stop.title}
                                  className={`flex w-full min-w-0 items-center gap-0.5 rounded border px-1 py-0.5 text-left text-[10px] font-medium transition-colors sm:gap-1 sm:rounded-md sm:px-2 sm:py-1 sm:text-xs ${stopColors(
                                    stop.stop_type,
                                    isSelected,
                                  )}`}
                                >
                                  <span className="hidden shrink-0 text-[10px] opacity-80 sm:inline">
                                    {typeIcon(stop.stop_type)}
                                  </span>
                                  <span className="truncate">{stop.title}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Scrollable 24-hour Time Grid */}
              <div
                ref={scrollContainerRef}
                className="max-h-[68vh] overflow-y-auto"
              >
                <div
                  className={`grid ${gridColsCls}`}
                  style={{ height: `${24 * HOUR_HEIGHT}px` }}
                >
                  {/* Hour Labels Gutter */}
                  <div className="relative border-r border-border bg-surface-subtle/30">
                    {HOURS.map((h) => (
                      <div
                        key={h}
                        style={{ top: `${h * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT}px` }}
                        className="absolute inset-x-0 flex items-start justify-end pr-1 pt-0.5 text-[9px] font-medium tabular-nums text-ink-muted sm:pr-2 sm:text-[10px]"
                      >
                        {h === 0 ? '' : (
                          <>
                            <span className="sm:hidden">{formatHourLabel(h, true)}</span>
                            <span className="hidden sm:inline">{formatHourLabel(h, false)}</span>
                          </>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Day Columns */}
                  {visibleDates.map((iso) => {
                    const day = dayByDate.get(iso);
                    const positioned = layoutDaySegments(timedByDate.get(iso));

                    return (
                      <div
                        key={iso}
                        className={`relative border-r border-border last:border-r-0 ${
                          day ? 'bg-surface' : 'bg-surface-subtle/25'
                        }`}
                      >
                        {/* Hour Gridlines */}
                        {HOURS.map((h) => (
                          <div
                            key={h}
                            style={{ top: `${h * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT}px` }}
                            className="pointer-events-none absolute inset-x-0 border-t border-border/60 first:border-t-0"
                          />
                        ))}

                        {/* Timed Events */}
                        {positioned.map((seg) => {
                          const topPx = (seg.startMin / 60) * HOUR_HEIGHT;
                          const heightPx = Math.max(24, ((seg.endMin - seg.startMin) / 60) * HOUR_HEIGHT);
                          const widthPct = 100 / seg.totalCols;
                          const leftPct = seg.col * widthPct;
                          const param = makeInspectParam('stop', seg.stop.id, seg.stop.stop_type);
                          const isSelected = inspectParam === param;
                          const compact = heightPx < 44;

                          return (
                            <button
                              key={seg.key}
                              type="button"
                              onClick={() => setInspect(param)}
                              style={{
                                top: `${topPx + 1}px`,
                                height: `${heightPx - 2}px`,
                                left: `calc(${leftPct}% + 2px)`,
                                width: `calc(${widthPct}% - 4px)`,
                              }}
                              title={`${seg.stop.title} · ${seg.timeRangeLabel}${seg.origNote ? ` (${seg.origNote})` : ''}`}
                              className={`absolute z-10 flex flex-col overflow-hidden rounded-md border px-1 py-0.5 text-left shadow-xs transition-colors sm:rounded-lg sm:px-2 sm:py-1 ${stopColors(
                                seg.stop.stop_type,
                                isSelected,
                              )}`}
                            >
                              <div className="flex items-center gap-0.5 text-[10px] font-semibold leading-tight sm:gap-1 sm:text-[11px]">
                                <span className="hidden shrink-0 text-[10px] opacity-80 sm:inline">
                                  {typeIcon(seg.stop.stop_type)}
                                </span>
                                <span className="truncate">{seg.stop.title}</span>
                              </div>
                              {!compact && (
                                <div className="mt-0.5 hidden truncate text-[10px] opacity-80 sm:block">
                                  {seg.timeRangeLabel}
                                  {seg.origNote ? ` · ${seg.origNote}` : ''}
                                </div>
                              )}
                              {heightPx >= 64 && seg.stop.location && (
                                <div className="mt-0.5 hidden truncate text-[10px] opacity-70 sm:block">
                                  {seg.stop.location}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================= MONTH GRID VIEW ================= */}
      {viewMode === 'month' && monthData && (
        <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-surface">
          {/* Month Header Controls for Untimed Collapse */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle/60 px-3 py-1.5 text-[11px] text-ink-muted">
            <span className="truncate">Showing times in {zoneLabel(viewTz)}</span>
            <button
              type="button"
              onClick={() => setUntimedCollapsed((c) => !c)}
              className="shrink-0 rounded px-2 py-0.5 font-medium text-ink hover:bg-surface"
            >
              {untimedCollapsed ? '▸ Show untimed items' : '▾ Collapse untimed items'}
            </button>
          </div>

          <div className="grid grid-cols-7 border-b border-border bg-surface-subtle/40 text-center text-[10px] font-semibold uppercase tracking-wide text-ink-muted sm:text-[11px]">
            {WEEKDAYS_SHORT.map((wd) => (
              <div key={wd} className="min-w-0 border-r border-border py-1.5 last:border-r-0">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {monthData.dates.map(({ iso, inMonth, dayNum }) => {
              const day = dayByDate.get(iso);
              const untimed = untimedByDate.get(iso) || [];
              const timed = timedByDate.get(iso) || [];

              return (
                <div
                  key={iso}
                  className={`min-h-[84px] min-w-0 border-b border-r border-border p-1 last:border-r-0 sm:min-h-[112px] sm:p-1.5 ${
                    inMonth ? (day ? 'bg-surface' : 'bg-surface-subtle/20') : 'bg-surface-subtle/45 opacity-60'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAnchorDate(iso);
                        handleModeChange('day');
                      }}
                      title="Open Day view"
                      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold transition-colors ${
                        day
                          ? 'bg-accent-soft text-accent hover:bg-accent hover:text-surface'
                          : 'text-ink-muted hover:bg-surface-subtle'
                      }`}
                    >
                      {dayNum}
                    </button>
                    {day?.title && (
                      <span className="truncate text-[10px] font-medium text-ink-muted">
                        {day.title}
                      </span>
                    )}
                  </div>

                  {/* Collapsible Untimed Block at top of cell */}
                  {untimed.length > 0 && (
                    <div className="mb-1">
                      {untimedCollapsed ? (
                        <button
                          type="button"
                          onClick={() => setUntimedCollapsed(false)}
                          className="w-full rounded border border-dashed border-border bg-surface-subtle px-1.5 py-0.5 text-left text-[10px] font-medium text-ink-muted hover:border-accent hover:text-accent"
                        >
                          {untimed.length} untimed ▾
                        </button>
                      ) : (
                        <div className="space-y-0.5 rounded-md border border-border/70 bg-surface-subtle/60 p-1">
                          {untimed.map(({ stop }) => {
                            const param = makeInspectParam('stop', stop.id, stop.stop_type);
                            const isSelected = inspectParam === param;
                            return (
                              <button
                                key={stop.id}
                                type="button"
                                onClick={() => setInspect(param)}
                                className={`block w-full truncate rounded border px-1.5 py-0.5 text-left text-[10px] font-medium ${stopColors(
                                  stop.stop_type,
                                  isSelected,
                                )}`}
                              >
                                {typeIcon(stop.stop_type)} {stop.title}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Timed Items */}
                  <div className="space-y-0.5">
                    {timed.map((seg) => {
                      const param = makeInspectParam('stop', seg.stop.id, seg.stop.stop_type);
                      const isSelected = inspectParam === param;
                      return (
                        <button
                          key={seg.key}
                          type="button"
                          onClick={() => setInspect(param)}
                          title={`${seg.stop.title} · ${seg.timeRangeLabel}`}
                          className={`flex w-full items-center gap-1 truncate rounded border px-1.5 py-0.5 text-left text-[10px] font-medium ${stopColors(
                            seg.stop.stop_type,
                            isSelected,
                          )}`}
                        >
                          <span className="shrink-0 opacity-75">
                            {seg.shortStartLabel}
                          </span>
                          <span className="truncate">{seg.stop.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
