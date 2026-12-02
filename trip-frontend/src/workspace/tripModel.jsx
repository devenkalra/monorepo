import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  dayDiff,
  epochToZoned,
  isValidZone,
  loadCityIndex,
  localZone,
  searchCities,
  zoneAbbr,
  zoneCity,
  zonedToEpoch,
} from '@bldrdojo/timezones';
import { buildCommentIndex } from '../components/TripCollaboration';

export const STOP_TYPE_LABELS = {
  activity: 'Activity',
  travel: 'Travel',
  event: 'Event',
};

const DEFAULT_ZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Asia/Tokyo',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Australia/Sydney',
  'UTC',
];

export function parseIsoDate(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export function formatShortDate(iso) {
  const dt = parseIsoDate(iso);
  if (!dt) return iso || 'Unscheduled';
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatDayHeading(iso) {
  const dt = parseIsoDate(iso);
  if (!dt) return iso || 'Unscheduled';
  return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatRange(start, end) {
  if (!start && !end) return 'Dates TBD';
  const a = parseIsoDate(start);
  const b = parseIsoDate(end);
  if (a && b) {
    const sameYear = a.getFullYear() === b.getFullYear();
    const sameMonth = sameYear && a.getMonth() === b.getMonth();
    const startStr = a.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const endStr = sameMonth
      ? `${b.getDate()}, ${b.getFullYear()}`
      : b.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `${startStr} – ${endStr}`;
  }
  return formatShortDate(start || end);
}

export function formatTime12h(hhmm) {
  if (!hhmm) return '';
  const parts = String(hhmm).split(':');
  if (parts.length < 2) return hhmm;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatDuration(mins) {
  if (!mins || mins <= 0) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

export function addDaysIso(iso, delta) {
  const dt = parseIsoDate(iso);
  if (!dt) return '';
  dt.setDate(dt.getDate() + delta);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function validOrFallback(tz, fallback) {
  return isValidZone(tz) ? tz : fallback;
}

export function zoneLabel(tz) {
  if (!tz) return '';
  if (!isValidZone(tz)) return tz;
  const city = zoneCity(tz);
  const abbr = zoneAbbr(tz);
  return abbr ? `${city} (${abbr})` : city;
}

export function zoneShortAbbr(tz, dateIso) {
  if (!tz || !isValidZone(tz)) return '';
  const refMs = dateIso ? Date.parse(`${dateIso}T12:00:00Z`) : Date.now();
  return zoneAbbr(tz, Number.isNaN(refMs) ? Date.now() : refMs);
}

export function resolveTripZones(rawTrip) {
  const defaultTz = validOrFallback(rawTrip?.default_timezone, localZone());
  const legZone = new Map();
  for (const leg of rawTrip?.legs || []) {
    legZone.set(leg.id, validOrFallback(leg.timezone, defaultTz));
  }
  const dayZone = new Map();
  for (const day of rawTrip?.days || []) {
    const inherited = (day.leg_id && legZone.get(day.leg_id)) || defaultTz;
    dayZone.set(day.id, validOrFallback(day.timezone, inherited));
  }
  return { defaultTz, legZone, dayZone };
}

export function zonedEnd(dateIso, timeStr, tz, durationMin, arrivalTz) {
  if (!dateIso || !timeStr || !durationMin) return null;
  const startTz = validOrFallback(tz, localZone());
  const endTz = validOrFallback(arrivalTz, startTz);
  const startMs = zonedToEpoch(dateIso, timeStr, startTz);
  if (Number.isNaN(startMs)) return null;
  const endMs = startMs + Number(durationMin) * 60_000;
  const startFmt = epochToZoned(startMs, startTz);
  const endFmt = epochToZoned(endMs, endTz);
  const diff = dayDiff(startFmt.date, endFmt.date);
  return {
    endTime: endFmt.time,
    endDate: endFmt.date,
    dayDiff: diff,
    startAbbr: zoneAbbr(startTz, startMs),
    endAbbr: zoneAbbr(endTz, endMs),
    crossZone: startTz !== endTz,
  };
}

export function zonedDuration(startDate, startTime, startTz, endDate, endTime, endTz) {
  if (!startDate || !startTime || !endDate || !endTime) return null;
  const tzA = validOrFallback(startTz, localZone());
  const tzB = validOrFallback(endTz, tzA);
  const a = zonedToEpoch(startDate, startTime, tzA);
  const b = zonedToEpoch(endDate, endTime, tzB);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  const mins = Math.round((b - a) / 60_000);
  return mins > 0 ? mins : null;
}

export function formatStopTimeSummary(stop, dayDate, effectiveTz) {
  if (!stop?.start_time) return { primary: 'Anytime', crossBadge: '' };
  const startTz = validOrFallback(stop.timezone, validOrFallback(effectiveTz, localZone()));
  const arrTz = validOrFallback(stop.arrival_timezone, startTz);
  const startStr = formatTime12h(stop.start_time);

  if (stop.duration_minutes) {
    const endInfo = zonedEnd(dayDate || '2026-01-01', stop.start_time, startTz, stop.duration_minutes, arrTz);
    if (endInfo) {
      const endStr = formatTime12h(endInfo.endTime);
      const dayTag = endInfo.dayDiff > 0 ? ` +${endInfo.dayDiff}d` : endInfo.dayDiff < 0 ? ` ${endInfo.dayDiff}d` : '';
      if (endInfo.crossZone) {
        return {
          primary: `${startStr} ${endInfo.startAbbr}`,
          crossBadge: `→ ${endStr} ${endInfo.endAbbr}${dayTag}`,
        };
      }
      return {
        primary: `${startStr} – ${endStr}${dayTag}`,
        crossBadge: '',
      };
    }
  }
  return { primary: startStr, crossBadge: '' };
}

export function stopPrimaryDetail(stop) {
  if (!stop) return '';
  if (stop.stop_type === 'travel') {
    const parts = [stop.carrier, stop.flight_number, stop.confirmation_code ? `Conf ${stop.confirmation_code}` : ''].filter(Boolean);
    if (parts.length) return parts.join(' · ');
    if (stop.departure_location && stop.arrival_location) return `${stop.departure_location} → ${stop.arrival_location}`;
  }
  return stop.location || stop.address || stop.venue || stop.confirmation_code || '';
}

export function parseInspectParam(param) {
  if (!param) return null;
  const [rawType, rawId] = String(param).split(':');
  const id = Number(rawId);
  if (!rawType || Number.isNaN(id)) return null;
  if (rawType === 'travel' || rawType === 'activity' || rawType === 'event') {
    return { type: 'stop', subType: rawType, id };
  }
  return { type: rawType, id };
}

export function makeInspectParam(type, id, stopType) {
  if (type === 'stop') {
    const prefix = stopType === 'travel' ? 'travel' : stopType === 'activity' ? 'activity' : 'stop';
    return `${prefix}:${id}`;
  }
  return `${type}:${id}`;
}

export function buildTripViewModel(rawTrip) {
  if (!rawTrip) return null;
  const zones = resolveTripZones(rawTrip);
  const legs = [...(rawTrip.legs || [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const days = [...(rawTrip.days || [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const lodgings = rawTrip.lodgings || [];
  const todos = rawTrip.todos || [];
  const commentIndex = buildCommentIndex(rawTrip.comments || []);

  const legById = new Map(legs.map((l) => [l.id, l]));
  const dayById = new Map(days.map((d) => [d.id, d]));

  const daysByLegId = new Map();
  const unassignedDays = [];
  for (const day of days) {
    if (day.leg_id && legById.has(day.leg_id)) {
      if (!daysByLegId.has(day.leg_id)) daysByLegId.set(day.leg_id, []);
      daysByLegId.get(day.leg_id).push(day);
    } else {
      unassignedDays.push(day);
    }
  }

  const allScheduledStops = [];
  for (const day of days) {
    const leg = day.leg_id ? legById.get(day.leg_id) : null;
    const tz = zones.dayZone.get(day.id) || zones.defaultTz;
    const stops = [...(day.stops || [])].sort((a, b) => {
      if (a.start_time && b.start_time) return String(a.start_time).localeCompare(String(b.start_time));
      if (a.start_time) return -1;
      if (b.start_time) return 1;
      return (a.position ?? 0) - (b.position ?? 0);
    });
    for (const s of stops) {
      allScheduledStops.push({ ...s, day, leg, effectiveTz: validOrFallback(s.timezone, tz) });
    }
  }

  const ideas = [...(rawTrip.ideas || [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const travelCount = allScheduledStops.filter((s) => s.stop_type === 'travel').length;

  const documents = [];
  for (const l of lodgings) {
    for (const att of l.attachments || []) {
      documents.push({
        ...att,
        entityType: 'lodging',
        entityId: l.id,
        entityTitle: l.name || 'Lodging',
        dayDate: l.check_in || '',
      });
    }
  }
  for (const s of allScheduledStops) {
    for (const att of s.attachments || []) {
      documents.push({
        ...att,
        entityType: 'stop',
        stopType: s.stop_type,
        entityId: s.id,
        entityTitle: s.title || 'Untitled',
        dayDate: s.day?.date || '',
      });
    }
  }
  for (const idea of ideas) {
    for (const att of idea.attachments || []) {
      documents.push({
        ...att,
        entityType: 'stop',
        stopType: idea.stop_type,
        entityId: idea.id,
        entityTitle: `${idea.title || 'Idea'} (Idea)`,
        dayDate: '',
      });
    }
  }

  const lodgingsByDayId = new Map();
  for (const day of days) {
    const matching = lodgings.filter((l) => {
      if (!l.check_in || !day.date) return false;
      const end = l.check_out || l.check_in;
      return day.date >= l.check_in && day.date < end;
    });
    lodgingsByDayId.set(day.id, matching);
  }

  const stopById = new Map();
  for (const s of allScheduledStops) stopById.set(s.id, s);
  for (const idea of ideas) {
    stopById.set(idea.id, {
      ...idea,
      day: null,
      leg: idea.leg_id ? legById.get(idea.leg_id) : null,
      effectiveTz: zones.defaultTz,
    });
  }
  const lodgingById = new Map(lodgings.map((l) => [l.id, l]));

  return {
    raw: rawTrip,
    zones,
    legs,
    days,
    legById,
    dayById,
    daysByLegId,
    unassignedDays,
    allScheduledStops,
    ideas,
    lodgings,
    lodgingsByDayId,
    todos,
    documents,
    commentIndex,
    stopById,
    lodgingById,
    travelCount,
    canEdit: rawTrip.my_role !== 'viewer',
  };
}

/**
 * Tailwind v4 city-searchable TimeZone picker powered by @bldrdojo/timezones + city-timezones.
 */
export function TimeZoneField({
  value,
  onChange,
  inheritedTz,
  allowInherit = false,
  placeholder = 'Search city or timezone (e.g. Tokyo, Bangkok, Denver)…',
  disabled = false,
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [cityIndex, setCityIndex] = useState(null);
  const blurTimer = useRef(null);

  useEffect(() => {
    if (!open || cityIndex) return;
    let active = true;
    loadCityIndex()
      .then((idx) => {
        if (active) setCityIndex(idx);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, cityIndex]);

  const validVal = isValidZone(value) ? value : '';
  const matches = useMemo(() => {
    const q = query.trim();
    if (!q) {
      return DEFAULT_ZONES.map((tz) => ({
        label: zoneCity(tz),
        detail: tz,
        timezone: tz,
      }));
    }
    if (!cityIndex) return [];
    return searchCities(cityIndex, q, 14);
  }, [query, cityIndex]);

  const displayLabel = validVal
    ? zoneLabel(validVal)
    : allowInherit && inheritedTz
      ? `Inherit (${zoneLabel(inheritedTz)})`
      : '';

  return (
    <div className="relative">
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          disabled={disabled}
          value={open ? query : displayLabel}
          placeholder={placeholder}
          onFocus={() => {
            if (blurTimer.current) clearTimeout(blurTimer.current);
            setQuery('');
            setOpen(true);
          }}
          onBlur={() => {
            blurTimer.current = setTimeout(() => setOpen(false), 150);
          }}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none disabled:opacity-60"
        />
        {!disabled && allowInherit && validVal && (
          <button
            type="button"
            onClick={() => onChange('')}
            title="Clear override and inherit"
            className="shrink-0 rounded border border-border bg-surface px-2 py-1 text-xs text-ink-muted hover:text-ink"
          >
            Inherit
          </button>
        )}
      </div>
      {open && !disabled && (
        <div className="absolute left-0 right-0 z-50 mt-1 max-h-56 overflow-y-auto rounded-md border border-border bg-surface shadow-lg">
          {allowInherit && inheritedTz && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange('');
                setOpen(false);
              }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs hover:bg-surface-subtle"
            >
              <span className="font-medium text-ink">Inherit ({zoneLabel(inheritedTz)})</span>
              <span className="text-ink-muted">{zoneShortAbbr(inheritedTz)}</span>
            </button>
          )}
          {matches.map((opt, idx) => (
            <button
              key={`${opt.timezone}-${opt.label}-${idx}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(opt.timezone);
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs hover:bg-surface-subtle ${
                validVal === opt.timezone ? 'bg-accent-soft font-semibold text-accent' : 'text-ink'
              }`}
            >
              <span className="truncate">
                {opt.label}
                {opt.detail && opt.detail !== opt.label ? ` — ${opt.detail}` : ''}
              </span>
              <span className="shrink-0 text-ink-muted">{zoneShortAbbr(opt.timezone)}</span>
            </button>
          ))}
          {matches.length === 0 && (
            <div className="px-3 py-2 text-xs text-ink-muted">
              {cityIndex ? 'No matching cities or timezones.' : 'Loading city index…'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
