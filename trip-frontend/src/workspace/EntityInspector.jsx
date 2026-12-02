import React, { useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import {
  STOP_TYPE_LABELS,
  TimeZoneField,
  addDaysIso,
  formatDayHeading,
  formatDuration,
  formatShortDate,
  formatTime12h,
  zonedDuration,
  zonedEnd,
} from './tripModel';

const INPUT_CLS =
  'w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none disabled:opacity-60';
const LABEL_CLS = 'block text-xs font-medium text-ink-muted mb-1';

function resolveTarget(vm, inspect) {
  if (!vm || !inspect) return null;
  if (inspect.type === 'trip') {
    return { kind: 'trip', entity: vm.raw, title: vm.raw.title || 'Trip', badge: 'Trip', commentKey: 'trip' };
  }
  if (inspect.type === 'leg') {
    const leg = vm.legById.get(inspect.id);
    if (!leg) return null;
    return { kind: 'leg', entity: leg, title: leg.title || 'Leg', badge: 'Leg', commentKey: `leg:${leg.id}` };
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
  return null;
}

export default function EntityInspector({
  vm,
  inspect,
  onClose,
  onReload,
  onCascadeMessage,
  onDeletedTrip,
}) {
  const [tab, setTab] = useState('details');
  const target = useMemo(() => resolveTarget(vm, inspect), [vm, inspect]);

  // Reset to details tab when entity changes unless user already navigated tabs
  useEffect(() => {
    setTab('details');
  }, [inspect?.type, inspect?.id]);

  if (!target) {
    return (
      <aside className="flex h-full w-96 shrink-0 flex-col border-l border-border bg-surface">
        <div className="flex h-12 items-center justify-between border-b border-border px-4">
          <span className="text-sm font-medium text-ink-muted">Inspector</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-xs text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            ✕
          </button>
        </div>
        <div className="p-4 text-sm text-ink-muted">Item not found or was removed.</div>
      </aside>
    );
  }

  const threadList = (vm.commentIndex?.threads || []).filter((t) =>
    target.commentKey === 'trip' ? t.targetKey === 'trip' : t.targetKey === target.commentKey,
  );
  const openCommentCount = threadList.filter((t) => !t.resolved).length;
  const attachmentList =
    target.kind === 'stop' || target.kind === 'lodging'
      ? target.entity.attachments || []
      : target.kind === 'trip'
        ? vm.documents
        : [];

  return (
    <aside className="flex h-full w-96 shrink-0 flex-col border-l border-border bg-surface">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-ink-muted">
              {target.badge}
            </span>
          </div>
          <h2 className="mt-1 truncate text-sm font-semibold text-ink">{target.title}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close inspector"
          className="rounded p-1 text-ink-muted hover:bg-surface-subtle hover:text-ink"
        >
          ✕
        </button>
      </div>

      {/* Exact 3-tab structure */}
      <div className="flex border-b border-border px-4">
        {[
          { id: 'details', label: 'Details' },
          { id: 'comments', label: `Comments${openCommentCount ? ` (${openCommentCount})` : ''}` },
          { id: 'files', label: `Files & Images${attachmentList.length ? ` (${attachmentList.length})` : ''}` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              tab === t.id
                ? 'border-accent text-accent'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4">
        {tab === 'details' && (
          <DetailsTab
            vm={vm}
            target={target}
            onReload={onReload}
            onClose={onClose}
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
            attachments={attachmentList}
            onReload={onReload}
          />
        )}
      </div>
    </aside>
  );
}

/* ============================================================================
 * Tab 1 — Details
 * ============================================================================ */

function DetailsTab({ vm, target, onReload, onClose, onCascadeMessage, onDeletedTrip }) {
  const canEdit = vm.canEdit;
  if (target.kind === 'trip') {
    return (
      <TripDetailsForm
        trip={target.entity}
        canEdit={canEdit}
        onReload={onReload}
        onCascadeMessage={onCascadeMessage}
        onDeletedTrip={onDeletedTrip}
      />
    );
  }
  if (target.kind === 'leg') {
    return (
      <LegDetailsForm
        leg={target.entity}
        defaultTz={vm.zones.defaultTz}
        canEdit={canEdit}
        onReload={onReload}
        onClose={onClose}
      />
    );
  }
  if (target.kind === 'day') {
    return (
      <DayDetailsForm
        vm={vm}
        day={target.entity}
        canEdit={canEdit}
        onReload={onReload}
        onClose={onClose}
        onCascadeMessage={onCascadeMessage}
      />
    );
  }
  if (target.kind === 'stop') {
    return (
      <StopDetailsForm
        vm={vm}
        stop={target.entity}
        canEdit={canEdit}
        onReload={onReload}
        onClose={onClose}
      />
    );
  }
  if (target.kind === 'lodging') {
    return (
      <LodgingDetailsForm
        lodging={target.entity}
        canEdit={canEdit}
        onReload={onReload}
        onClose={onClose}
      />
    );
  }
  return null;
}

function TripDetailsForm({ trip, canEdit, onReload, onCascadeMessage, onDeletedTrip }) {
  const [title, setTitle] = useState(trip.title || '');
  const [startDate, setStartDate] = useState(trip.start_date || '');
  const [endDate, setEndDate] = useState(trip.end_date || '');
  const [defaultTz, setDefaultTz] = useState(trip.default_timezone || '');
  const [notes, setNotes] = useState(trip.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setTitle(trip.title || '');
    setStartDate(trip.start_date || '');
    setEndDate(trip.end_date || '');
    setDefaultTz(trip.default_timezone || '');
    setNotes(trip.notes || '');
    setError('');
    setSavedNotice(false);
  }, [trip.id, trip.title, trip.start_date, trip.end_date, trip.default_timezone, trip.notes]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setError('');
    setSavedNotice(false);
    const datesChanged = startDate !== (trip.start_date || '') || endDate !== (trip.end_date || '');
    try {
      await api.json(`/api/trips/trips/${trip.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: title.trim() || trip.title,
          start_date: startDate || null,
          end_date: endDate || null,
          default_timezone: defaultTz,
          notes,
        }),
      });
      await onReload();
      setSavedNotice(true);
      if (datesChanged && onCascadeMessage) {
        onCascadeMessage(`Trip dates updated to ${startDate || 'TBD'} – ${endDate || 'TBD'}. Scheduled days were synced.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!canEdit || !window.confirm(`Delete "${trip.title}"? This cannot be undone.`)) return;
    setSaving(true);
    try {
      await api.json(`/api/trips/trips/${trip.id}/`, { method: 'DELETE' });
      onDeletedTrip?.();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-3">
      {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}
      <div>
        <label className={LABEL_CLS}>Trip Title</label>
        <input className={INPUT_CLS} value={title} onChange={(e) => setTitle(e.target.value)} disabled={!canEdit} required />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={LABEL_CLS}>Start Date</label>
          <input type="date" className={INPUT_CLS} value={startDate} onChange={(e) => setStartDate(e.target.value)} disabled={!canEdit} />
        </div>
        <div>
          <label className={LABEL_CLS}>End Date</label>
          <input type="date" className={INPUT_CLS} value={endDate} onChange={(e) => setEndDate(e.target.value)} disabled={!canEdit} />
        </div>
      </div>
      <div>
        <label className={LABEL_CLS}>Default Timezone</label>
        <TimeZoneField value={defaultTz} onChange={setDefaultTz} disabled={!canEdit} />
      </div>
      <div>
        <label className={LABEL_CLS}>Trip Notes</label>
        <textarea rows={4} className={INPUT_CLS} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!canEdit} />
      </div>
      {canEdit && (
        <div className="flex items-center justify-between pt-2 border-t border-border">
          <button
            type="button"
            onClick={handleDelete}
            disabled={saving}
            className="text-xs font-medium text-danger hover:underline disabled:opacity-50"
          >
            Delete trip
          </button>
          <div className="flex items-center gap-2">
            {savedNotice && <span className="text-xs text-accent">Saved</span>}
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

function LegDetailsForm({ leg, defaultTz, canEdit, onReload, onClose }) {
  const [title, setTitle] = useState(leg.title || '');
  const [destination, setDestination] = useState(leg.destination || '');
  const [timezone, setTimezone] = useState(leg.timezone || '');
  const [notes, setNotes] = useState(leg.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setTitle(leg.title || '');
    setDestination(leg.destination || '');
    setTimezone(leg.timezone || '');
    setNotes(leg.notes || '');
    setError('');
    setSavedNotice(false);
  }, [leg.id, leg.title, leg.destination, leg.timezone, leg.notes]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setError('');
    setSavedNotice(false);
    try {
      await api.json(`/api/trips/legs/${leg.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: title.trim() || leg.title,
          destination,
          timezone,
          notes,
        }),
      });
      await onReload();
      setSavedNotice(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!canEdit || !window.confirm(`Delete leg "${leg.title}"? Days in this leg will become unassigned.`)) return;
    setSaving(true);
    try {
      await api.json(`/api/trips/legs/${leg.id}/`, { method: 'DELETE' });
      await onReload();
      onClose();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-3">
      {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}
      <div>
        <label className={LABEL_CLS}>Leg Title</label>
        <input className={INPUT_CLS} value={title} onChange={(e) => setTitle(e.target.value)} disabled={!canEdit} required />
      </div>
      <div>
        <label className={LABEL_CLS}>Destination / Region</label>
        <input className={INPUT_CLS} value={destination} onChange={(e) => setDestination(e.target.value)} disabled={!canEdit} />
      </div>
      <div>
        <label className={LABEL_CLS}>Timezone</label>
        <TimeZoneField value={timezone} onChange={setTimezone} inheritedTz={defaultTz} allowInherit disabled={!canEdit} />
      </div>
      <div>
        <label className={LABEL_CLS}>Notes</label>
        <textarea rows={4} className={INPUT_CLS} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!canEdit} />
      </div>
      {canEdit && (
        <div className="flex items-center justify-between pt-2 border-t border-border">
          <button type="button" onClick={handleDelete} disabled={saving} className="text-xs font-medium text-danger hover:underline">
            Delete leg
          </button>
          <div className="flex items-center gap-2">
            {savedNotice && <span className="text-xs text-accent">Saved</span>}
            <button type="submit" disabled={saving} className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50">
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

function DayDetailsForm({ vm, day, canEdit, onReload, onClose, onCascadeMessage }) {
  const [title, setTitle] = useState(day.title || '');
  const [legId, setLegId] = useState(day.leg_id ? String(day.leg_id) : '');
  const [timezone, setTimezone] = useState(day.timezone || '');
  const [notes, setNotes] = useState(day.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const inheritedTz = (legId && vm.zones.legZone.get(Number(legId))) || vm.zones.defaultTz;

  useEffect(() => {
    setTitle(day.title || '');
    setLegId(day.leg_id ? String(day.leg_id) : '');
    setTimezone(day.timezone || '');
    setNotes(day.notes || '');
    setError('');
    setSavedNotice(false);
  }, [day.id, day.title, day.leg_id, day.timezone, day.notes]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setError('');
    setSavedNotice(false);
    try {
      await api.json(`/api/trips/days/${day.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({
          title,
          leg_id: legId ? Number(legId) : null,
          timezone,
          notes,
        }),
      });
      await onReload();
      setSavedNotice(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveDay = async () => {
    if (!canEdit || !window.confirm(`Remove ${formatDayHeading(day.date)}? Subsequent days may shift.`)) return;
    setSaving(true);
    try {
      await api.json(`/api/trips/trips/${vm.raw.id}/remove-day/`, {
        method: 'POST',
        body: JSON.stringify({ day_id: day.id, ripple: true }),
      });
      await onReload();
      onCascadeMessage?.(`Removed ${formatDayHeading(day.date)} and cascaded subsequent day dates.`);
      onClose();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-3">
      {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}
      <div className="rounded-md bg-surface-subtle px-3 py-2 text-xs text-ink-muted">
        Date: <span className="font-semibold text-ink">{formatDayHeading(day.date)}</span>
      </div>
      <div>
        <label className={LABEL_CLS}>Day Heading</label>
        <input className={INPUT_CLS} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Arrival & Old Town" disabled={!canEdit} />
      </div>
      <div>
        <label className={LABEL_CLS}>Leg</label>
        <select className={INPUT_CLS} value={legId} onChange={(e) => setLegId(e.target.value)} disabled={!canEdit}>
          <option value="">Unassigned</option>
          {vm.legs.map((l) => (
            <option key={l.id} value={l.id}>{l.title}</option>
          ))}
        </select>
      </div>
      <div>
        <label className={LABEL_CLS}>Timezone</label>
        <TimeZoneField value={timezone} onChange={setTimezone} inheritedTz={inheritedTz} allowInherit disabled={!canEdit} />
      </div>
      <div>
        <label className={LABEL_CLS}>Day Notes</label>
        <textarea rows={4} className={INPUT_CLS} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!canEdit} />
      </div>
      {canEdit && (
        <div className="flex items-center justify-between pt-2 border-t border-border">
          <button type="button" onClick={handleRemoveDay} disabled={saving} className="text-xs font-medium text-danger hover:underline">
            Remove day
          </button>
          <div className="flex items-center gap-2">
            {savedNotice && <span className="text-xs text-accent">Saved</span>}
            <button type="submit" disabled={saving} className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50">
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

function StopDetailsForm({ vm, stop, canEdit, onReload, onClose }) {
  const [stopType, setStopType] = useState(stop.stop_type || 'activity');
  const [title, setTitle] = useState(stop.title || '');
  const [dayId, setDayId] = useState(stop.day_id ? String(stop.day_id) : '');
  const [startTime, setStartTime] = useState(stop.start_time ? String(stop.start_time).slice(0, 5) : '');
  const [durationMinutes, setDurationMinutes] = useState(stop.duration_minutes ? String(stop.duration_minutes) : '');
  const [timezone, setTimezone] = useState(stop.timezone || '');
  const [arrivalTimezone, setArrivalTimezone] = useState(stop.arrival_timezone || '');
  const [arrivalTime, setArrivalTime] = useState('');
  const [arrivalDayOffset, setArrivalDayOffset] = useState('0');
  const [location, setLocation] = useState(stop.location || '');
  const [carrier, setCarrier] = useState(stop.carrier || '');
  const [flightNumber, setFlightNumber] = useState(stop.flight_number || '');
  const [confirmationCode, setConfirmationCode] = useState(stop.confirmation_code || '');
  const [bookingUrl, setBookingUrl] = useState(stop.booking_url || '');
  const [cost, setCost] = useState(stop.cost != null ? String(stop.cost) : '');
  const [currency, setCurrency] = useState(stop.currency || 'USD');
  const [notes, setNotes] = useState(stop.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const selectedDay = dayId ? vm.dayById.get(Number(dayId)) : null;
  const inheritedTz = (selectedDay && vm.zones.dayZone.get(selectedDay.id)) || vm.zones.defaultTz;
  const effectiveDepTz = timezone || inheritedTz;
  const effectiveArrTz = arrivalTimezone || effectiveDepTz;

  useEffect(() => {
    setStopType(stop.stop_type || 'activity');
    setTitle(stop.title || '');
    setDayId(stop.day_id ? String(stop.day_id) : '');
    const st = stop.start_time ? String(stop.start_time).slice(0, 5) : '';
    setStartTime(st);
    setDurationMinutes(stop.duration_minutes ? String(stop.duration_minutes) : '');
    setTimezone(stop.timezone || '');
    setArrivalTimezone(stop.arrival_timezone || '');
    setLocation(stop.location || '');
    setCarrier(stop.carrier || '');
    setFlightNumber(stop.flight_number || '');
    setConfirmationCode(stop.confirmation_code || '');
    setBookingUrl(stop.booking_url || '');
    setCost(stop.cost != null ? String(stop.cost) : '');
    setCurrency(stop.currency || 'USD');
    setNotes(stop.notes || '');
    setError('');
    setSavedNotice(false);

    // Precompute arrival local time for travel items
    const dayDate = (stop.day_id && vm.dayById.get(stop.day_id)?.date) || '2026-01-01';
    const depTz = stop.timezone || (stop.day_id && vm.zones.dayZone.get(stop.day_id)) || vm.zones.defaultTz;
    const arrTz = stop.arrival_timezone || depTz;
    if (st && stop.duration_minutes) {
      const endInfo = zonedEnd(dayDate, st, depTz, stop.duration_minutes, arrTz);
      if (endInfo) {
        setArrivalTime(endInfo.endTime);
        setArrivalDayOffset(String(endInfo.dayDiff));
      } else {
        setArrivalTime('');
        setArrivalDayOffset('0');
      }
    } else {
      setArrivalTime('');
      setArrivalDayOffset('0');
    }
  }, [stop.id, stop.updated_at]);

  // Compute cross-timezone arrival & duration read-only summary for Travel
  const computedTravelSummary = useMemo(() => {
    if (stopType !== 'travel' || !startTime) return null;
    const dayDate = selectedDay?.date || '2026-01-01';
    if (arrivalTime) {
      const arrDate = addDaysIso(dayDate, Number(arrivalDayOffset || 0));
      const mins = zonedDuration(dayDate, startTime, effectiveDepTz, arrDate, arrivalTime, effectiveArrTz);
      if (mins != null) {
        const endInfo = zonedEnd(dayDate, startTime, effectiveDepTz, mins, effectiveArrTz);
        return {
          durationMins: mins,
          text: `${formatTime12h(startTime)} ${endInfo?.startAbbr || ''} → ${formatTime12h(arrivalTime)} ${endInfo?.endAbbr || ''}${
            Number(arrivalDayOffset) > 0 ? ` (+${arrivalDayOffset}d)` : ''
          } · ${formatDuration(mins)}`,
        };
      }
    }
    if (durationMinutes && Number(durationMinutes) > 0) {
      const endInfo = zonedEnd(dayDate, startTime, effectiveDepTz, Number(durationMinutes), effectiveArrTz);
      if (endInfo) {
        return {
          durationMins: Number(durationMinutes),
          text: `${formatTime12h(startTime)} ${endInfo.startAbbr} → ${formatTime12h(endInfo.endTime)} ${endInfo.endAbbr}${
            endInfo.dayDiff > 0 ? ` (+${endInfo.dayDiff}d)` : ''
          } · ${formatDuration(Number(durationMinutes))}`,
        };
      }
    }
    return null;
  }, [stopType, startTime, arrivalTime, arrivalDayOffset, durationMinutes, selectedDay?.date, effectiveDepTz, effectiveArrTz]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setError('');
    setSavedNotice(false);
    try {
      const finalDuration =
        stopType === 'travel' && computedTravelSummary?.durationMins
          ? computedTravelSummary.durationMins
          : durationMinutes
            ? Number(durationMinutes)
            : null;

      await api.json(`/api/trips/stops/${stop.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({
          stop_type: stopType,
          title: title.trim() || stop.title,
          day_id: dayId ? Number(dayId) : null,
          start_time: startTime || null,
          duration_minutes: finalDuration,
          timezone,
          arrival_timezone: stopType === 'travel' ? arrivalTimezone : '',
          location,
          carrier: stopType === 'travel' ? carrier : '',
          flight_number: stopType === 'travel' ? flightNumber : '',
          confirmation_code: confirmationCode,
          booking_url: bookingUrl,
          cost: cost === '' ? null : Number(cost),
          currency: currency || 'USD',
          notes,
        }),
      });
      await onReload();
      setSavedNotice(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!canEdit || !window.confirm(`Delete "${stop.title}"?`)) return;
    setSaving(true);
    try {
      await api.json(`/api/trips/stops/${stop.id}/`, { method: 'DELETE' });
      await onReload();
      onClose();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-3">
      {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={LABEL_CLS}>Type</label>
          <select className={INPUT_CLS} value={stopType} onChange={(e) => setStopType(e.target.value)} disabled={!canEdit}>
            <option value="activity">Activity</option>
            <option value="travel">Travel</option>
            <option value="event">Event</option>
          </select>
        </div>
        <div>
          <label className={LABEL_CLS}>Day</label>
          <select className={INPUT_CLS} value={dayId} onChange={(e) => setDayId(e.target.value)} disabled={!canEdit}>
            <option value="">Ideas (Unscheduled)</option>
            {vm.days.map((d) => (
              <option key={d.id} value={d.id}>
                {formatShortDate(d.date)}{d.title ? ` — ${d.title}` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className={LABEL_CLS}>Title</label>
        <input className={INPUT_CLS} value={title} onChange={(e) => setTitle(e.target.value)} disabled={!canEdit} required />
      </div>

      {stopType === 'travel' ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={LABEL_CLS}>Carrier / Airline</label>
              <input className={INPUT_CLS} value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="e.g. ANA, Amtrak" disabled={!canEdit} />
            </div>
            <div>
              <label className={LABEL_CLS}>Flight / Train #</label>
              <input className={INPUT_CLS} value={flightNumber} onChange={(e) => setFlightNumber(e.target.value)} placeholder="e.g. NH 105" disabled={!canEdit} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={LABEL_CLS}>Departure Time</label>
              <input type="time" className={INPUT_CLS} value={startTime} onChange={(e) => setStartTime(e.target.value)} disabled={!canEdit} />
            </div>
            <div>
              <label className={LABEL_CLS}>Arrival Time (local)</label>
              <div className="flex gap-1">
                <input type="time" className={INPUT_CLS} value={arrivalTime} onChange={(e) => setArrivalTime(e.target.value)} disabled={!canEdit} />
                <select
                  className="rounded-md border border-border bg-surface px-1.5 py-1 text-xs text-ink"
                  value={arrivalDayOffset}
                  onChange={(e) => setArrivalDayOffset(e.target.value)}
                  disabled={!canEdit}
                  title="Arrival day offset"
                >
                  <option value="0">+0d</option>
                  <option value="1">+1d</option>
                  <option value="2">+2d</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Departure City / Timezone</label>
            <TimeZoneField value={timezone} onChange={setTimezone} inheritedTz={inheritedTz} allowInherit disabled={!canEdit} />
          </div>
          <div>
            <label className={LABEL_CLS}>Arrival City / Timezone</label>
            <TimeZoneField value={arrivalTimezone} onChange={setArrivalTimezone} inheritedTz={effectiveDepTz} allowInherit disabled={!canEdit} />
          </div>

          {computedTravelSummary && (
            <div className="rounded-md border border-border bg-accent-soft px-3 py-2 text-xs text-accent">
              <div className="font-medium">Computed Cross-TZ Duration</div>
              <div className="mt-0.5 text-ink">{computedTravelSummary.text}</div>
            </div>
          )}
        </>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={LABEL_CLS}>Start Time</label>
            <input type="time" className={INPUT_CLS} value={startTime} onChange={(e) => setStartTime(e.target.value)} disabled={!canEdit} />
          </div>
          <div>
            <label className={LABEL_CLS}>Duration (min)</label>
            <input type="number" min="0" className={INPUT_CLS} value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} placeholder="60" disabled={!canEdit} />
          </div>
        </div>
      )}

      <div>
        <label className={LABEL_CLS}>Location / Address</label>
        <input className={INPUT_CLS} value={location} onChange={(e) => setLocation(e.target.value)} disabled={!canEdit} />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={LABEL_CLS}>Confirmation #</label>
          <input className={INPUT_CLS} value={confirmationCode} onChange={(e) => setConfirmationCode(e.target.value)} disabled={!canEdit} />
        </div>
        <div>
          <label className={LABEL_CLS}>Cost</label>
          <div className="flex gap-1">
            <input type="number" step="0.01" className={INPUT_CLS} value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0.00" disabled={!canEdit} />
            <input className="w-16 rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-ink" value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={!canEdit} />
          </div>
        </div>
      </div>

      <div>
        <label className={LABEL_CLS}>Booking / Reference URL</label>
        <input type="url" className={INPUT_CLS} value={bookingUrl} onChange={(e) => setBookingUrl(e.target.value)} placeholder="https://…" disabled={!canEdit} />
      </div>

      <div>
        <label className={LABEL_CLS}>Notes</label>
        <textarea rows={3} className={INPUT_CLS} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!canEdit} />
      </div>

      {canEdit && (
        <div className="flex items-center justify-between border-t border-border pt-2">
          <button type="button" onClick={handleDelete} disabled={saving} className="text-xs font-medium text-danger hover:underline">
            Delete item
          </button>
          <div className="flex items-center gap-2">
            {savedNotice && <span className="text-xs text-accent">Saved</span>}
            <button type="submit" disabled={saving} className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50">
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

function LodgingDetailsForm({ lodging, canEdit, onReload, onClose }) {
  const [name, setName] = useState(lodging.name || '');
  const [address, setAddress] = useState(lodging.address || '');
  const [checkIn, setCheckIn] = useState(lodging.check_in || '');
  const [checkOut, setCheckOut] = useState(lodging.check_out || '');
  const [confirmationCode, setConfirmationCode] = useState(lodging.confirmation_code || '');
  const [bookingUrl, setBookingUrl] = useState(lodging.booking_url || '');
  const [cost, setCost] = useState(lodging.cost != null ? String(lodging.cost) : '');
  const [currency, setCurrency] = useState(lodging.currency || 'USD');
  const [notes, setNotes] = useState(lodging.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setName(lodging.name || '');
    setAddress(lodging.address || '');
    setCheckIn(lodging.check_in || '');
    setCheckOut(lodging.check_out || '');
    setConfirmationCode(lodging.confirmation_code || '');
    setBookingUrl(lodging.booking_url || '');
    setCost(lodging.cost != null ? String(lodging.cost) : '');
    setCurrency(lodging.currency || 'USD');
    setNotes(lodging.notes || '');
    setError('');
    setSavedNotice(false);
  }, [lodging.id]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setError('');
    setSavedNotice(false);
    try {
      await api.json(`/api/trips/lodgings/${lodging.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim() || lodging.name,
          address,
          check_in: checkIn || null,
          check_out: checkOut || null,
          confirmation_code: confirmationCode,
          booking_url: bookingUrl,
          cost: cost === '' ? null : Number(cost),
          currency: currency || 'USD',
          notes,
        }),
      });
      await onReload();
      setSavedNotice(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!canEdit || !window.confirm(`Delete stay "${lodging.name}"?`)) return;
    setSaving(true);
    try {
      await api.json(`/api/trips/lodgings/${lodging.id}/`, { method: 'DELETE' });
      await onReload();
      onClose();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-3">
      {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}
      <div>
        <label className={LABEL_CLS}>Hotel / Stay Name</label>
        <input className={INPUT_CLS} value={name} onChange={(e) => setName(e.target.value)} disabled={!canEdit} required />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={LABEL_CLS}>Check-in</label>
          <input type="date" className={INPUT_CLS} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} disabled={!canEdit} />
        </div>
        <div>
          <label className={LABEL_CLS}>Check-out</label>
          <input type="date" className={INPUT_CLS} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} disabled={!canEdit} />
        </div>
      </div>
      <div>
        <label className={LABEL_CLS}>Address</label>
        <input className={INPUT_CLS} value={address} onChange={(e) => setAddress(e.target.value)} disabled={!canEdit} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={LABEL_CLS}>Confirmation #</label>
          <input className={INPUT_CLS} value={confirmationCode} onChange={(e) => setConfirmationCode(e.target.value)} disabled={!canEdit} />
        </div>
        <div>
          <label className={LABEL_CLS}>Total Cost</label>
          <div className="flex gap-1">
            <input type="number" step="0.01" className={INPUT_CLS} value={cost} onChange={(e) => setCost(e.target.value)} disabled={!canEdit} />
            <input className="w-16 rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-ink" value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={!canEdit} />
          </div>
        </div>
      </div>
      <div>
        <label className={LABEL_CLS}>Booking URL</label>
        <input type="url" className={INPUT_CLS} value={bookingUrl} onChange={(e) => setBookingUrl(e.target.value)} disabled={!canEdit} />
      </div>
      <div>
        <label className={LABEL_CLS}>Notes</label>
        <textarea rows={3} className={INPUT_CLS} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!canEdit} />
      </div>
      {canEdit && (
        <div className="flex items-center justify-between border-t border-border pt-2">
          <button type="button" onClick={handleDelete} disabled={saving} className="text-xs font-medium text-danger hover:underline">
            Delete stay
          </button>
          <div className="flex items-center gap-2">
            {savedNotice && <span className="text-xs text-accent">Saved</span>}
            <button type="submit" disabled={saving} className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50">
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

/* ============================================================================
 * Tab 2 — Comments (DRF /api/trips/comments/)
 * ============================================================================ */

function CommentsTab({ vm, target, threads, onReload }) {
  const [body, setBody] = useState('');
  const [replyDrafts, setReplyDrafts] = useState({});
  const [replyOpenId, setReplyOpenId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const postComment = async (e) => {
    e.preventDefault();
    if (!body.trim()) return;
    setSaving(true);
    setError('');
    try {
      const payload = { trip_id: vm.raw.id, body: body.trim() };
      if (target.kind === 'leg') payload.leg_id = target.entity.id;
      else if (target.kind === 'day') payload.day_id = target.entity.id;
      else if (target.kind === 'stop') payload.stop_id = target.entity.id;
      else if (target.kind === 'lodging') payload.lodging_id = target.entity.id;
      await api.json('/api/trips/comments/', { method: 'POST', body: JSON.stringify(payload) });
      setBody('');
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const postReply = async (e, rootId) => {
    e.preventDefault();
    const text = (replyDrafts[rootId] || '').trim();
    if (!text) return;
    setSaving(true);
    setError('');
    try {
      await api.json('/api/trips/comments/', {
        method: 'POST',
        body: JSON.stringify({ trip_id: vm.raw.id, parent_id: rootId, body: text }),
      });
      setReplyDrafts((d) => ({ ...d, [rootId]: '' }));
      setReplyOpenId(null);
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleResolve = async (thread) => {
    setSaving(true);
    try {
      const endpoint = thread.resolved ? 'reopen' : 'resolve';
      await api.json(`/api/trips/comments/${thread.id}/${endpoint}/`, { method: 'POST' });
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteComment = async (commentId) => {
    if (!window.confirm('Delete this comment?')) return;
    setSaving(true);
    try {
      await api.json(`/api/trips/comments/${commentId}/`, { method: 'DELETE' });
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}

      <form onSubmit={postComment} className="space-y-2">
        <textarea
          rows={2}
          className={INPUT_CLS}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={`Add a comment on ${target.title}…`}
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || !body.trim()}
            className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Posting…' : 'Post comment'}
          </button>
        </div>
      </form>

      <div className="divide-y divide-border border-t border-border">
        {threads.length === 0 && (
          <p className="py-6 text-center text-xs text-ink-muted">No comments yet for this item.</p>
        )}
        {threads.map((thread) => (
          <div key={thread.id} className={`py-3 ${thread.resolved ? 'opacity-60' : ''}`}>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-ink">{thread.author_name || thread.author_username || 'Traveler'}</span>
              <div className="flex items-center gap-2 text-[11px] text-ink-muted">
                <button type="button" onClick={() => toggleResolve(thread)} className="hover:text-accent">
                  {thread.resolved ? 'Reopen' : 'Resolve'}
                </button>
                <button type="button" onClick={() => setReplyOpenId(replyOpenId === thread.id ? null : thread.id)} className="hover:text-ink">
                  Reply
                </button>
                {vm.canEdit && (
                  <button type="button" onClick={() => deleteComment(thread.id)} className="hover:text-danger">
                    Delete
                  </button>
                )}
              </div>
            </div>
            <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{thread.body}</p>

            {(thread.replies || []).length > 0 && (
              <div className="mt-2 space-y-2 border-l-2 border-border pl-3">
                {thread.replies.map((r) => (
                  <div key={r.id}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">{r.author_name || r.author_username || 'Traveler'}</span>
                      {vm.canEdit && (
                        <button type="button" onClick={() => deleteComment(r.id)} className="text-[11px] text-ink-muted hover:text-danger">
                          Delete
                        </button>
                      )}
                    </div>
                    <p className="mt-0.5 whitespace-pre-wrap text-xs text-ink">{r.body}</p>
                  </div>
                ))}
              </div>
            )}

            {replyOpenId === thread.id && (
              <form onSubmit={(e) => postReply(e, thread.id)} className="mt-2 flex gap-1.5">
                <input
                  className={INPUT_CLS}
                  value={replyDrafts[thread.id] || ''}
                  onChange={(e) => setReplyDrafts((d) => ({ ...d, [thread.id]: e.target.value }))}
                  placeholder="Write a reply…"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="shrink-0 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-surface"
                >
                  Send
                </button>
              </form>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * Tab 3 — Files & Images (/api/gallery/upload/ + /api/trips/attachments/)
 * ============================================================================ */

function FilesTab({ vm, target, attachments, onReload }) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const supportsDirectAttach = target.kind === 'stop' || target.kind === 'lodging';

  const handleFileUpload = async (file) => {
    if (!file || !supportsDirectAttach || !vm.canEdit) return;
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('add_to_gallery', 'false');
      const uploaded = await api.json('/api/gallery/upload/', { method: 'POST', body: form });
      const isImage = (file.type || '').startsWith('image/');
      const payload = {
        kind: isImage ? 'image' : 'document',
        title: title.trim() || uploaded.filename || file.name,
        asset_id: uploaded.user_media_id,
        url: uploaded.url,
        ...(target.kind === 'lodging' ? { lodging_id: target.entity.id } : { stop_id: target.entity.id }),
      };
      await api.json('/api/trips/attachments/', { method: 'POST', body: JSON.stringify(payload) });
      setTitle('');
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUrlAttach = async (e) => {
    e.preventDefault();
    if (!url.trim() || !supportsDirectAttach || !vm.canEdit) return;
    setBusy(true);
    setError('');
    try {
      const payload = {
        kind: 'url',
        title: title.trim() || url.trim(),
        url: url.trim(),
        ...(target.kind === 'lodging' ? { lodging_id: target.entity.id } : { stop_id: target.entity.id }),
      };
      await api.json('/api/trips/attachments/', { method: 'POST', body: JSON.stringify(payload) });
      setTitle('');
      setUrl('');
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAttachment = async (attId) => {
    if (!vm.canEdit || !window.confirm('Remove this attachment?')) return;
    setBusy(true);
    try {
      await api.json(`/api/trips/attachments/${attId}/`, { method: 'DELETE' });
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}

      {supportsDirectAttach && vm.canEdit && (
        <div className="space-y-3 border-b border-border pb-4">
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) handleFileUpload(f);
            }}
            className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-border bg-surface-subtle px-4 py-5 text-center hover:border-accent"
          >
            <span className="text-xs font-medium text-ink">
              {busy ? 'Uploading…' : 'Drop PDF, ticket, or image here — or click to browse'}
            </span>
            <span className="mt-1 text-[11px] text-ink-muted">Attached directly to this item</span>
            <input
              type="file"
              className="hidden"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileUpload(f);
                e.target.value = '';
              }}
            />
          </label>

          <form onSubmit={handleUrlAttach} className="space-y-2">
            <input
              className={INPUT_CLS}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Label (optional)"
              disabled={busy}
            />
            <div className="flex gap-1.5">
              <input
                type="url"
                className={INPUT_CLS}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Paste link URL (https://…)"
                disabled={busy}
              />
              <button
                type="submit"
                disabled={busy || !url.trim()}
                className="shrink-0 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface disabled:opacity-50"
              >
                Add link
              </button>
            </div>
          </form>
        </div>
      )}

      {!supportsDirectAttach && (
        <p className="rounded-md bg-surface-subtle px-3 py-2 text-xs text-ink-muted">
          Files & images attach to individual Travel, Activity, or Stay items.
          {target.kind === 'trip' ? ' Showing all rolled-up trip files below.' : ''}
        </p>
      )}

      <div className="divide-y divide-border">
        {attachments.length === 0 && (
          <p className="py-6 text-center text-xs text-ink-muted">No files or links attached yet.</p>
        )}
        {attachments.map((att) => {
          const href = att.resolved_url || att.url || att.file_url || '';
          const isImg = att.kind === 'image' || /\.(png|jpe?g|webp|gif)$/i.test(href);
          return (
            <div key={att.id} className="flex items-start justify-between gap-2 py-2.5">
              <div className="min-w-0 flex-1">
                {isImg && href && (
                  <a href={href} target="_blank" rel="noreferrer" className="mb-1.5 block">
                    <img src={href} alt={att.title || 'Attachment'} className="max-h-32 rounded border border-border object-cover" />
                  </a>
                )}
                <a
                  href={href || '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="block truncate text-xs font-medium text-accent hover:underline"
                >
                  {att.title || att.url || 'Untitled attachment'}
                </a>
                <div className="mt-0.5 text-[11px] text-ink-muted">
                  {att.kind || 'file'}
                  {att.entityTitle ? ` · ${att.entityTitle}` : ''}
                </div>
              </div>
              {supportsDirectAttach && vm.canEdit && (
                <button
                  type="button"
                  onClick={() => handleDeleteAttachment(att.id)}
                  className="shrink-0 text-xs text-ink-muted hover:text-danger"
                >
                  Remove
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
