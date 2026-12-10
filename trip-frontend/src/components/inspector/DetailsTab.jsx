import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../services/api';
import AiSuggestionsPanel from '../../workspace/AiSuggestionsPanel';
import {
  TimeZoneField,
  addDaysIso,
  formatDayHeading,
  formatDuration,
  formatShortDate,
  formatTime12h,
  zoneLabel,
  zonedDuration,
  zonedEnd,
} from '../../workspace/tripModel';

const INPUT_CLS =
  'min-w-0 w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-base sm:text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none disabled:bg-surface-subtle disabled:text-ink-muted';
const LABEL_CLS = 'mb-1.5 block text-[15px] font-semibold text-ink';
const SECTION_CLS = 'space-y-3 rounded-xl border border-border/80 bg-surface-subtle/75 p-3.5';

export default function DetailsTab({
  vm,
  target,
  onReload,
  onClose,
  onCascadeMessage,
  onDeletedTrip,
}) {
  const canEdit = vm.canEdit;

  if (target.kind === 'trip') {
    return (
      <TripDetailsForm
        vm={vm}
        trip={target.entity}
        canEdit={canEdit}
        onReload={onReload}
        onClose={onClose}
        onCascadeMessage={onCascadeMessage}
        onDeletedTrip={onDeletedTrip}
      />
    );
  }
  if (target.kind === 'leg') {
    return (
      <LegDetailsForm
        vm={vm}
        leg={target.entity}
        defaultTz={vm.zones.defaultTz}
        canEdit={canEdit}
        onReload={onReload}
        onClose={onClose}
        onCascadeMessage={onCascadeMessage}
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
        vm={vm}
        lodging={target.entity}
        canEdit={canEdit}
        onReload={onReload}
        onClose={onClose}
      />
    );
  }
  if (target.kind === 'add') {
    return (
      <AddItemPanel
        vm={vm}
        day={target.entity}
        canEdit={canEdit}
        onReload={onReload}
        onClose={onClose}
      />
    );
  }
  if (target.kind === 'add-idea') {
    return (
      <AddItemPanel
        vm={vm}
        day={null}
        defaultLegId={target.entity?.id ?? null}
        isIdeaMode
        canEdit={canEdit}
        onReload={onReload}
        onClose={onClose}
      />
    );
  }
  if (target.kind === 'add-stay') {
    return (
      <LodgingDetailsForm
        vm={vm}
        lodging={{
          id: null,
          assigned_day_ids: target.entity?.id ? [target.entity.id] : [],
          currency: vm.raw?.currency || 'USD',
        }}
        canEdit={canEdit}
        onReload={onReload}
        onClose={onClose}
        isNew
      />
    );
  }
  return null;
}

function ReadOnlyField({ label, value }) {
  if (!value) return null;
  return (
    <div>
      <div className={LABEL_CLS}>{label}</div>
      <div className="whitespace-pre-wrap text-sm text-ink">{value}</div>
    </div>
  );
}

/* ============================================================================
 * Trip Details
 * ============================================================================ */

function diffDaysIso(aIso, bIso) {
  if (!aIso || !bIso) return 0;
  const [ay, am, ad] = aIso.split('-').map(Number);
  const [by, bm, bd] = bIso.split('-').map(Number);
  const aMs = Date.UTC(ay, am - 1, ad);
  const bMs = Date.UTC(by, bm - 1, bd);
  return Math.round((bMs - aMs) / 86400000);
}

function TripDetailsForm({ vm, trip, canEdit, onReload, onClose, onCascadeMessage, onDeletedTrip }) {
  const isOwner = vm?.isOwner ?? (!trip.my_role || trip.my_role === 'owner');
  const ownerName = trip.owner_label || 'Trip owner';
  const roleLabel = trip.my_role === 'editor' ? 'Editor' : trip.my_role === 'viewer' ? 'Viewer' : '';

  const [title, setTitle] = useState(trip.title || '');
  const [startDate, setStartDate] = useState(trip.start_date || '');
  const [endDate, setEndDate] = useState(trip.end_date || '');
  const [defaultTz, setDefaultTz] = useState(trip.timezone || trip.default_timezone || '');
  const [notes, setNotes] = useState(trip.notes || '');
  const [outOfRangeAction, setOutOfRangeAction] = useState('move_to_ideas');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setTitle(trip.title || '');
    setStartDate(trip.start_date || '');
    setEndDate(trip.end_date || '');
    setDefaultTz(trip.timezone || trip.default_timezone || '');
    setNotes(trip.notes || '');
    setOutOfRangeAction('move_to_ideas');
    setError('');
    setSavedNotice(false);
  }, [trip.id, trip.title, trip.start_date, trip.end_date, trip.timezone, trip.default_timezone, trip.notes]);

  const handleStartDateChange = (nextStart) => {
    // When changing start date, shift end date by the same delta to preserve trip length
    if (nextStart && startDate && endDate) {
      const delta = diffDaysIso(startDate, nextStart);
      if (delta !== 0) {
        setEndDate(addDaysIsoStr(endDate, delta));
      }
    }
    setStartDate(nextStart);
  };

  const dateChangePreview = useMemo(() => {
    const origStart = trip.start_date || vm?.days?.[0]?.date || '';
    const origEnd = trip.end_date || '';
    const datesChanged = startDate !== (trip.start_date || '') || endDate !== origEnd;
    if (!datesChanged) return null;

    const existingDays = vm?.days || [];
    const shiftDays = startDate && origStart && existingDays.length > 0
      ? diffDaysIso(origStart, startDate)
      : 0;

    const shiftedDates = existingDays.map((d) => ({
      day: d,
      newDate: d.date ? addDaysIsoStr(d.date, shiftDays) : '',
    }));

    const outOfRange = shiftedDates.filter(
      ({ newDate }) =>
        newDate &&
        ((endDate && newDate > endDate) || (startDate && newDate < startDate)),
    );
    const outDayIdSet = new Set(outOfRange.map(({ day }) => day.id));
    const affectedStops = outOfRange.reduce((acc, { day }) => acc + (day.stops?.length || 0), 0);

    const affectedStayIds = new Set();
    for (const stay of vm?.lodgings || []) {
      const nights = stay.assigned_day_ids || [];
      if (nights.some((dId) => outDayIdSet.has(dId))) {
        affectedStayIds.add(stay.id);
      }
    }

    let newDaysToAdd = 0;
    if (startDate && endDate && endDate >= startDate) {
      const keptDateSet = new Set(
        shiftedDates
          .filter(({ day }) => !outDayIdSet.has(day.id))
          .map(({ newDate }) => newDate),
      );
      const totalSpan = diffDaysIso(startDate, endDate) + 1;
      if (totalSpan > 0 && totalSpan <= 90) {
        let cur = startDate;
        for (let i = 0; i < totalSpan; i += 1) {
          if (!keptDateSet.has(cur)) newDaysToAdd += 1;
          cur = addDaysIsoStr(cur, 1);
        }
      }
    }

    return {
      shiftDays,
      outOfRangeCount: outOfRange.length,
      affectedStops,
      affectedStays: affectedStayIds.size,
      newDaysToAdd,
    };
  }, [startDate, endDate, trip.start_date, trip.end_date, vm?.days, vm?.lodgings]);

  const handleUnlink = async () => {
    if (
      !window.confirm(
        `Unlink "${trip.title}"? This will remove the trip from your list until you are re-invited.`,
      )
    ) {
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.json(`/api/trips/trips/${trip.id}/leave/`, { method: 'POST' });
      onDeletedTrip?.();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  if (!canEdit) {
    return (
      <div className="space-y-3.5">
        {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}
        {!isOwner && (
          <div className={SECTION_CLS}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="block text-xs font-medium text-ink-muted">Trip Owner</span>
                <span className="truncate text-sm font-semibold text-ink">{ownerName}</span>
              </div>
              {roleLabel && (
                <span className="shrink-0 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-ink-muted">
                  {roleLabel}
                </span>
              )}
            </div>
          </div>
        )}
        <ReadOnlyField label="Trip Title" value={trip.title} />
        <ReadOnlyField label="Dates" value={[trip.start_date, trip.end_date].filter(Boolean).join(' – ') || 'TBD'} />
        <ReadOnlyField label="Default Timezone" value={trip.timezone || trip.default_timezone} />
        <ReadOnlyField label="Notes" value={trip.notes} />
        {!isOwner && (
          <div className="flex items-center justify-between border-t border-border pt-3">
            <button
              type="button"
              onClick={handleUnlink}
              disabled={saving}
              className="text-xs font-medium text-danger hover:underline disabled:opacity-50"
            >
              {saving ? 'Unlinking…' : 'Unlink trip'}
            </button>
            <button
              type="button"
              onClick={() => onClose?.()}
              disabled={saving}
              className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink disabled:opacity-50"
            >
              Close
            </button>
          </div>
        )}
      </div>
    );
  }

  const handleSave = async (e) => {
    e.preventDefault();
    const datesChanged = startDate !== (trip.start_date || '') || endDate !== (trip.end_date || '');
    if (datesChanged && startDate && endDate && endDate < startDate) {
      setError('End date must be on or after start date.');
      return;
    }
    if (
      datesChanged &&
      dateChangePreview?.outOfRangeCount > 0 &&
      outOfRangeAction === 'delete'
    ) {
      const ok = window.confirm(
        `Delete ${dateChangePreview.outOfRangeCount} out-of-range day(s)${
          dateChangePreview.affectedStops > 0
            ? ` and ${dateChangePreview.affectedStops} scheduled item(s)`
            : ''
        }? This cannot be undone.`,
      );
      if (!ok) return;
    }

    setSaving(true);
    setError('');
    setSavedNotice(false);
    try {
      if (datesChanged) {
        await api.json(`/api/trips/trips/${trip.id}/update-dates/`, {
          method: 'POST',
          body: JSON.stringify({
            start_date: startDate || null,
            end_date: endDate || null,
            out_of_range_action: outOfRangeAction,
          }),
        });
      }
      await api.json(`/api/trips/trips/${trip.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: title.trim() || trip.title,
          timezone: defaultTz,
          notes,
        }),
      });
      await onReload();
      if (datesChanged) {
        const parts = [`Trip dates updated to ${startDate || 'TBD'} – ${endDate || 'TBD'}.`];
        if (dateChangePreview?.shiftDays) {
          parts.push(
            `Shifted days by ${dateChangePreview.shiftDays > 0 ? '+' : ''}${dateChangePreview.shiftDays}d.`,
          );
        }
        if (dateChangePreview?.newDaysToAdd > 0) {
          parts.push(`Added ${dateChangePreview.newDaysToAdd} day(s).`);
        }
        if (dateChangePreview?.outOfRangeCount > 0) {
          parts.push(
            outOfRangeAction === 'move_to_ideas'
              ? `Removed ${dateChangePreview.outOfRangeCount} day(s) and moved items to Ideas.`
              : `Deleted ${dateChangePreview.outOfRangeCount} out-of-range day(s).`,
          );
        }
        onCascadeMessage?.(parts.join(' '));
      }
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${trip.title}"? This cannot be undone.`)) return;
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
    <form onSubmit={handleSave} className="space-y-3.5">
      {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}
      {!isOwner && (
        <div className={SECTION_CLS}>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="block text-xs font-medium text-ink-muted">Trip Owner</span>
              <span className="truncate text-sm font-semibold text-ink">{ownerName}</span>
            </div>
            {roleLabel && (
              <span className="shrink-0 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-ink-muted">
                {roleLabel}
              </span>
            )}
          </div>
        </div>
      )}
      <div className={SECTION_CLS}>
        <div>
          <label className={LABEL_CLS}>Trip Title</label>
          <input className={INPUT_CLS} value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
      </div>
      <div className={SECTION_CLS}>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={LABEL_CLS}>Start Date</label>
            <input
              type="date"
              className={INPUT_CLS}
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>End Date</label>
            <input
              type="date"
              className={INPUT_CLS}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>

        {dateChangePreview && (
          <div className="space-y-2 rounded-lg border border-border bg-surface p-2.5 text-xs">
            {dateChangePreview.shiftDays !== 0 && (
              <div className="text-ink">
                All existing days will shift by{' '}
                <strong>
                  {dateChangePreview.shiftDays > 0 ? '+' : ''}
                  {dateChangePreview.shiftDays} day{Math.abs(dateChangePreview.shiftDays) === 1 ? '' : 's'}
                </strong>
                .
              </div>
            )}
            {dateChangePreview.newDaysToAdd > 0 && (
              <div className="text-accent">
                +{dateChangePreview.newDaysToAdd} new day{dateChangePreview.newDaysToAdd === 1 ? '' : 's'} will be added.
              </div>
            )}
            {dateChangePreview.outOfRangeCount > 0 && (
              <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 text-amber-950">
                <div className="font-semibold">
                  ⚠ {dateChangePreview.outOfRangeCount} day
                  {dateChangePreview.outOfRangeCount === 1 ? '' : 's'} outside the new date range
                  {(dateChangePreview.affectedStops > 0 || dateChangePreview.affectedStays > 0) && (
                    <span className="font-normal">
                      {' '}
                      ({[
                        dateChangePreview.affectedStops > 0
                          ? `${dateChangePreview.affectedStops} item${dateChangePreview.affectedStops === 1 ? '' : 's'}`
                          : '',
                        dateChangePreview.affectedStays > 0
                          ? `${dateChangePreview.affectedStays} stay${dateChangePreview.affectedStays === 1 ? '' : 's'}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(', ')})
                    </span>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="radio"
                      name="out-of-range-action"
                      value="move_to_ideas"
                      checked={outOfRangeAction === 'move_to_ideas'}
                      onChange={() => setOutOfRangeAction('move_to_ideas')}
                      className="mt-0.5 accent-accent"
                    />
                    <span>
                      <strong>Move items &amp; stays to Ideas</strong> (recommended — nothing is lost)
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="radio"
                      name="out-of-range-action"
                      value="delete"
                      checked={outOfRangeAction === 'delete'}
                      onChange={() => setOutOfRangeAction('delete')}
                      className="mt-0.5 accent-danger"
                    />
                    <span>
                      <strong>Delete out-of-range days &amp; items</strong> permanently
                    </span>
                  </label>
                </div>
              </div>
            )}
          </div>
        )}
        <div>
          <label className={LABEL_CLS}>Default Timezone</label>
          <TimeZoneField value={defaultTz} onChange={setDefaultTz} />
        </div>
      </div>
      <div className={SECTION_CLS}>
        <div>
          <label className={LABEL_CLS}>Trip Notes</label>
          <textarea rows={4} className={INPUT_CLS} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-border pt-3">
        {isOwner ? (
          <button
            type="button"
            onClick={handleDelete}
            disabled={saving}
            className="text-xs font-medium text-danger hover:underline disabled:opacity-50"
          >
            Delete trip
          </button>
        ) : (
          <button
            type="button"
            onClick={handleUnlink}
            disabled={saving}
            className="text-xs font-medium text-danger hover:underline disabled:opacity-50"
          >
            {saving ? 'Unlinking…' : 'Unlink trip'}
          </button>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onClose?.()}
            disabled={saving}
            className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>
    </form>
  );
}

/* ============================================================================
 * Leg Details
 * ============================================================================ */

function LegDetailsForm({ vm, leg, defaultTz, canEdit, onReload, onClose, onCascadeMessage }) {
  const [name, setName] = useState(leg.name || leg.title || '');
  const [location, setLocation] = useState(leg.location || leg.destination || '');
  const [timezone, setTimezone] = useState(leg.timezone || '');
  const [notes, setNotes] = useState(leg.notes || '');
  const [showTimezone, setShowTimezone] = useState(() => !vm.isSingleTimezone || Boolean(leg.timezone));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setShowTimezone(!vm.isSingleTimezone || Boolean(leg.timezone));
  }, [leg.id, leg.timezone, vm.isSingleTimezone]);

  const legIndex = vm.legs.findIndex((l) => l.id === leg.id);
  const canMoveUp = legIndex > 0;
  const canMoveDown = legIndex >= 0 && legIndex < vm.legs.length - 1;

  const handleReorderLeg = async (delta) => {
    const swapIdx = legIndex + delta;
    if (swapIdx < 0 || swapIdx >= vm.legs.length) return;
    const neighbor = vm.legs[swapIdx];
    setSaving(true);
    setError('');
    try {
      await api.json(`/api/trips/legs/${leg.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({ sort_order: neighbor.sort_order ?? swapIdx }),
      });
      await api.json(`/api/trips/legs/${neighbor.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({ sort_order: leg.sort_order ?? legIndex }),
      });
      await onReload();
      onCascadeMessage?.(
        `Reordered leg "${leg.name || leg.title}" ${delta < 0 ? 'earlier' : 'later'} in the trip outline.`,
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    setName(leg.name || leg.title || '');
    setLocation(leg.location || leg.destination || '');
    setTimezone(leg.timezone || '');
    setNotes(leg.notes || '');
    setError('');
    setSavedNotice(false);
  }, [leg.id, leg.name, leg.title, leg.location, leg.destination, leg.timezone, leg.notes]);

  if (!canEdit) {
    return (
      <div className="space-y-3">
        <ReadOnlyField label="Leg Title" value={leg.name || leg.title} />
        <ReadOnlyField label="Destination" value={leg.location || leg.destination} />
        <ReadOnlyField label="Timezone" value={leg.timezone || defaultTz} />
        <ReadOnlyField label="Notes" value={leg.notes} />
      </div>
    );
  }

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedNotice(false);
    try {
      await api.json(`/api/trips/legs/${leg.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim() || leg.name || leg.title,
          location,
          timezone,
          notes,
        }),
      });
      await onReload();
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete leg "${leg.name || leg.title}"? Days in this leg will become unassigned.`)) return;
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
    <div className="space-y-4">
      <form onSubmit={handleSave} className="space-y-3.5">
        {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}
        <div className={SECTION_CLS}>
          <div>
            <label className={LABEL_CLS}>Leg Title</label>
            <input className={INPUT_CLS} value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label className={LABEL_CLS}>Destination / Region</label>
            <input className={INPUT_CLS} value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
          {showTimezone ? (
            <div>
              <label className={LABEL_CLS}>Timezone</label>
              <TimeZoneField value={timezone} onChange={setTimezone} inheritedTz={defaultTz} allowInherit />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowTimezone(true)}
              className="text-xs font-medium text-ink-muted hover:text-accent hover:underline"
            >
              {defaultTz ? `${zoneLabel(defaultTz)} · Change timezone` : '+ Set timezone'}
            </button>
          )}
        </div>
        <div className={SECTION_CLS}>
          <div>
            <label className={LABEL_CLS}>Notes</label>
            <textarea rows={4} className={INPUT_CLS} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
      <div className="flex items-center justify-between border-t border-border pt-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={handleDelete} disabled={saving} className="text-xs font-medium text-danger hover:underline">
            Delete leg
          </button>
          {vm.legs.length > 1 && (
            <span className="flex items-center gap-1">
              <button
                type="button"
                disabled={saving || !canMoveUp}
                onClick={() => handleReorderLeg(-1)}
                title="Move leg up"
                className="rounded border border-border px-1.5 py-0.5 text-[11px] text-ink-muted hover:text-ink disabled:opacity-35"
              >
                ↑
              </button>
              <button
                type="button"
                disabled={saving || !canMoveDown}
                onClick={() => handleReorderLeg(1)}
                title="Move leg down"
                className="rounded border border-border px-1.5 py-0.5 text-[11px] text-ink-muted hover:text-ink disabled:opacity-35"
              >
                ↓
              </button>
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onClose?.()}
            disabled={saving}
            className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>
      </form>
      <AiSuggestionsPanel vm={vm} leg={leg} onReload={onReload} />
    </div>
  );
}

/* ============================================================================
 * Day Details
 * ============================================================================ */

function DayDetailsForm({ vm, day, canEdit, onReload, onClose, onCascadeMessage }) {
  const [title, setTitle] = useState(day.title || '');
  const [legId, setLegId] = useState(day.leg_id ? String(day.leg_id) : '');
  const [timezone, setTimezone] = useState(day.timezone || '');
  const [notes, setNotes] = useState(day.notes || '');
  const [showTimezone, setShowTimezone] = useState(() => !vm.isSingleTimezone || Boolean(day.timezone));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const inheritedTz = (legId && vm.zones.legZone.get(Number(legId))) || vm.zones.defaultTz;

  useEffect(() => {
    setTitle(day.title || '');
    setLegId(day.leg_id ? String(day.leg_id) : '');
    setTimezone(day.timezone || '');
    setShowTimezone(!vm.isSingleTimezone || Boolean(day.timezone));
    setNotes(day.notes || '');
    setError('');
    setSavedNotice(false);
  }, [day.id, day.title, day.leg_id, day.timezone, day.notes, vm.isSingleTimezone]);

  if (!canEdit) {
    const legName = day.leg_id ? vm.legById.get(day.leg_id)?.title : 'Unassigned';
    return (
      <div className="space-y-3">
        <ReadOnlyField label="Date" value={formatDayHeading(day.date)} />
        <ReadOnlyField label="Heading" value={day.title} />
        <ReadOnlyField label="Leg" value={legName} />
        <ReadOnlyField label="Timezone" value={day.timezone || inheritedTz} />
        <ReadOnlyField label="Notes" value={day.notes} />
      </div>
    );
  }

  const handleSave = async (e) => {
    e.preventDefault();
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
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveDay = async () => {
    if (!window.confirm(`Remove ${formatDayHeading(day.date)}? Subsequent days may shift.`)) return;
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
    <div className="space-y-4">
      <form onSubmit={handleSave} className="space-y-3.5">
        {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}
        <div className={SECTION_CLS}>
          <div>
            <label className={LABEL_CLS}>Day Heading</label>
            <input className={INPUT_CLS} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Arrival & Old Town" />
          </div>
          <div className="rounded-md border border-border/70 bg-surface px-3 py-2 text-xs text-ink-muted">
            Date: <span className="font-semibold text-ink">{formatDayHeading(day.date)}</span>
          </div>
        </div>
        <div className={SECTION_CLS}>
          <div>
            <label className={LABEL_CLS}>Leg</label>
            <select className={INPUT_CLS} value={legId} onChange={(e) => setLegId(e.target.value)}>
              <option value="">Unassigned</option>
              {vm.legs.map((l) => (
                <option key={l.id} value={l.id}>{l.title}</option>
              ))}
            </select>
          </div>
          {showTimezone ? (
            <div>
              <label className={LABEL_CLS}>Timezone</label>
              <TimeZoneField value={timezone} onChange={setTimezone} inheritedTz={inheritedTz} allowInherit />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowTimezone(true)}
              className="text-xs font-medium text-ink-muted hover:text-accent hover:underline"
            >
              {inheritedTz ? `${zoneLabel(inheritedTz)} · Change timezone` : '+ Set timezone'}
            </button>
          )}
        </div>
        <div className={SECTION_CLS}>
          <div>
            <label className={LABEL_CLS}>Day Notes</label>
            <textarea rows={4} className={INPUT_CLS} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
      <div className="flex items-center justify-between border-t border-border pt-3">
        <button type="button" onClick={handleRemoveDay} disabled={saving} className="text-xs font-medium text-danger hover:underline">
          Remove day
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onClose?.()}
            disabled={saving}
            className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>
      </form>
      <AiSuggestionsPanel vm={vm} day={day} onReload={onReload} />
    </div>
  );
}

/* ============================================================================
 * Travel / Stop / Activity / Event Details
 * ============================================================================ */

function resolveStopDayId(stop) {
  if (!stop) return null;
  if (stop.day_id != null && typeof stop.day_id !== 'object') return stop.day_id;
  if (stop.day != null) return typeof stop.day === 'object' ? stop.day.id ?? null : stop.day;
  return null;
}

function StopDetailsForm({
  vm,
  stop,
  canEdit,
  onReload,
  onClose,
  isNew = false,
  hideDelete = false,
  hideDay = false,
  submitLabel,
  onAfterSave,
  onBack,
  backLabel = '← Back',
}) {
  const initialExtra = stop.extra && typeof stop.extra === 'object' ? stop.extra : {};
  const initialDayId = resolveStopDayId(stop);
  const [stopType, setStopType] = useState(stop.kind || stop.stop_type || 'activity');
  const [travelMode, setTravelMode] = useState(stop.travel_mode || 'flight');
  const splitDuration = (total) => {
    const n = Number(total);
    if (!total || Number.isNaN(n) || n <= 0) return { hrs: '', mins: '' };
    const hrs = Math.floor(n / 60);
    const mins = n % 60;
    return {
      hrs: hrs > 0 ? String(hrs) : '',
      mins: mins > 0 ? String(mins) : '',
    };
  };
  const initialDur = splitDuration(stop.duration_minutes);
  const [title, setTitle] = useState(stop.text || stop.title || '');
  const [dayId, setDayId] = useState(initialDayId != null ? String(initialDayId) : '');
  const [startTime, setStartTime] = useState(stop.start_time ? String(stop.start_time).slice(0, 5) : '');
  const [durationHours, setDurationHours] = useState(initialDur.hrs);
  const [durationMins, setDurationMins] = useState(initialDur.mins);
  const [timezone, setTimezone] = useState(stop.timezone || '');
  const [arrivalTimezone, setArrivalTimezone] = useState(stop.arrive_timezone || stop.arrival_timezone || '');
  const [arrivalTime, setArrivalTime] = useState('');
  const [arrivalDayOffset, setArrivalDayOffset] = useState('0');
  const [location, setLocation] = useState(stop.loc || stop.location || '');
  const [arrivalLocation, setArrivalLocation] = useState(stop.arrive_loc || stop.arrival_location || '');
  const [carrier, setCarrier] = useState(initialExtra.carrier || stop.carrier || '');
  const [flightNumber, setFlightNumber] = useState(initialExtra.flight_number || stop.flight_number || '');
  const [confirmationCode, setConfirmationCode] = useState(stop.confirmation || stop.confirmation_code || '');
  const [bookingUrl, setBookingUrl] = useState(initialExtra.booking_url || stop.booking_url || '');
  const [cost, setCost] = useState((stop.price ?? stop.cost) != null ? String(stop.price ?? stop.cost) : '');
  const [currency, setCurrency] = useState(stop.currency || 'USD');
  const [notes, setNotes] = useState(stop.description || stop.notes || '');
  const [showTimezone, setShowTimezone] = useState(
    () => !vm.isSingleTimezone || Boolean(stop.timezone) || Boolean(stop.arrive_timezone || stop.arrival_timezone),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const selectedDay = dayId ? vm.dayById.get(Number(dayId)) : null;
  const inheritedTz = (selectedDay && vm.zones.dayZone.get(selectedDay.id)) || vm.zones.defaultTz;
  const effectiveDepTz = timezone || inheritedTz;
  const effectiveArrTz = arrivalTimezone || effectiveDepTz;

  useEffect(() => {
    const extra = stop.extra && typeof stop.extra === 'object' ? stop.extra : {};
    const resolvedDayId = resolveStopDayId(stop);
    const resolvedKind = stop.kind || stop.stop_type || 'activity';
    setStopType(resolvedKind);
    setTravelMode(stop.travel_mode || 'flight');
    setTitle(stop.text || stop.title || '');
    setDayId(resolvedDayId != null ? String(resolvedDayId) : '');
    const st = stop.start_time ? String(stop.start_time).slice(0, 5) : '';
    setStartTime(st);
    const dur = splitDuration(stop.duration_minutes);
    setDurationHours(dur.hrs);
    setDurationMins(dur.mins);
    setTimezone(stop.timezone || '');
    setArrivalTimezone(stop.arrive_timezone || stop.arrival_timezone || '');
    setShowTimezone(
      !vm.isSingleTimezone || Boolean(stop.timezone) || Boolean(stop.arrive_timezone || stop.arrival_timezone),
    );
    setLocation(stop.loc || stop.location || '');
    setArrivalLocation(stop.arrive_loc || stop.arrival_location || '');
    setCarrier(extra.carrier || stop.carrier || '');
    setFlightNumber(extra.flight_number || stop.flight_number || '');
    setConfirmationCode(stop.confirmation || stop.confirmation_code || '');
    setBookingUrl(extra.booking_url || stop.booking_url || '');
    const rawPrice = stop.price ?? stop.cost;
    setCost(rawPrice != null ? String(rawPrice) : '');
    setCurrency(stop.currency || 'USD');
    setNotes(stop.description || stop.notes || '');
    setError('');
    setSavedNotice(false);

    const dayDate = (resolvedDayId && vm.dayById.get(resolvedDayId)?.date) || '2026-01-01';
    const depTz = stop.timezone || (resolvedDayId && vm.zones.dayZone.get(resolvedDayId)) || vm.zones.defaultTz;
    const arrTz = stop.arrive_timezone || stop.arrival_timezone || depTz;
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
  }, [stop.id, stop.modified_on]);

  const totalDurationMinutes = useMemo(() => {
    if (durationHours === '' && durationMins === '') return null;
    const h = Math.max(0, Math.floor(Number(durationHours) || 0));
    const m = Math.max(0, Math.floor(Number(durationMins) || 0));
    const total = h * 60 + m;
    return total > 0 ? total : null;
  }, [durationHours, durationMins]);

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
    if (totalDurationMinutes && totalDurationMinutes > 0) {
      const endInfo = zonedEnd(dayDate, startTime, effectiveDepTz, totalDurationMinutes, effectiveArrTz);
      if (endInfo) {
        return {
          durationMins: totalDurationMinutes,
          text: `${formatTime12h(startTime)} ${endInfo.startAbbr} → ${formatTime12h(endInfo.endTime)} ${endInfo.endAbbr}${
            endInfo.dayDiff > 0 ? ` (+${endInfo.dayDiff}d)` : ''
          } · ${formatDuration(totalDurationMinutes)}`,
        };
      }
    }
    return null;
  }, [stopType, startTime, arrivalTime, arrivalDayOffset, totalDurationMinutes, selectedDay?.date, effectiveDepTz, effectiveArrTz]);

  if (!canEdit) {
    return (
      <div className="space-y-3">
        <ReadOnlyField label="Title" value={stop.title} />
        <ReadOnlyField label="Day" value={selectedDay ? formatDayHeading(selectedDay.date) : 'Ideas'} />
        {computedTravelSummary && (
          <div className="rounded-md border border-border bg-accent-soft px-3 py-2 text-xs text-accent">
            <div className="font-medium">Cross-TZ Schedule</div>
            <div className="mt-0.5 text-ink">{computedTravelSummary.text}</div>
          </div>
        )}
        {stopType !== 'travel' && <ReadOnlyField label="Start Time" value={formatTime12h(startTime)} />}
        <ReadOnlyField label="Carrier / Flight" value={[carrier, flightNumber].filter(Boolean).join(' ')} />
        <ReadOnlyField label="Location" value={location} />
        <ReadOnlyField label="Confirmation #" value={confirmationCode} />
        <ReadOnlyField label="Cost" value={cost ? `${cost} ${currency}` : ''} />
        {bookingUrl && (
          <div>
            <div className={LABEL_CLS}>Booking URL</div>
            <a href={bookingUrl} target="_blank" rel="noreferrer" className="break-all text-xs text-accent hover:underline">
              {bookingUrl}
            </a>
          </div>
        )}
        <ReadOnlyField label="Notes" value={notes} />
      </div>
    );
  }

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedNotice(false);
    try {
      const finalDuration =
        stopType === 'travel' && computedTravelSummary?.durationMins
          ? computedTravelSummary.durationMins
          : totalDurationMinutes;

      const existingExtra = stop.extra && typeof stop.extra === 'object' ? { ...stop.extra } : {};
      if (stopType === 'travel') {
        if (carrier.trim()) existingExtra.carrier = carrier.trim();
        else delete existingExtra.carrier;
        if (flightNumber.trim()) existingExtra.flight_number = flightNumber.trim();
        else delete existingExtra.flight_number;
      } else {
        delete existingExtra.carrier;
        delete existingExtra.flight_number;
      }
      if (bookingUrl.trim()) existingExtra.booking_url = bookingUrl.trim();
      else delete existingExtra.booking_url;

      const payload = {
        ...(isNew ? { trip_id: vm.raw.id } : {}),
        ...(isNew && stop.leg_id ? { leg_id: stop.leg_id } : {}),
        kind: stopType,
        travel_mode: stopType === 'travel' ? (travelMode || 'flight') : '',
        text: title.trim() || stop.text || stop.title || 'Untitled',
        day_id: hideDay ? null : (dayId ? Number(dayId) : null),
        start_time: startTime || null,
        duration_minutes: finalDuration,
        timezone: timezone.trim(),
        arrive_timezone: stopType === 'travel' ? arrivalTimezone.trim() : '',
        loc: location.trim(),
        arrive_loc: stopType === 'travel' ? arrivalLocation.trim() : '',
        ...(isNew && stop.lat != null && stop.lng != null && location.trim() === (stop.loc || '').trim()
          ? { lat: stop.lat, lng: stop.lng }
          : {}),
        ...(stop.cat ? { cat: stop.cat } : {}),
        confirmation: confirmationCode.trim(),
        price: cost === '' ? null : Number(cost),
        currency: currency.trim().toUpperCase(),
        description: notes,
        extra: existingExtra,
      };

      const saved = await api.json(isNew ? '/api/trips/stops/' : `/api/trips/stops/${stop.id}/`, {
        method: isNew ? 'POST' : 'PATCH',
        body: JSON.stringify(payload),
      });
      if (onAfterSave) {
        await onAfterSave(saved);
      }
      await onReload();
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${stop.title}"?`)) return;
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
    <form onSubmit={handleSave} className="space-y-3.5">
      {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}

      {/* Group 1: Core — Title first, then Type (& Day unless hidden for Ideas) */}
      <div className={SECTION_CLS}>
        <div>
          <label className={LABEL_CLS}>Title</label>
          <input className={INPUT_CLS} value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className={hideDay ? '' : 'grid grid-cols-2 gap-2'}>
          <div>
            <label className={LABEL_CLS}>Type</label>
            <select className={INPUT_CLS} value={stopType} onChange={(e) => setStopType(e.target.value)}>
              <option value="activity">Activity</option>
              <option value="food">Food</option>
              <option value="travel">Travel</option>
              <option value="event">Event</option>
            </select>
          </div>
          {!hideDay && (
            <div>
              <label className={LABEL_CLS}>Day</label>
              <select className={INPUT_CLS} value={dayId} onChange={(e) => setDayId(e.target.value)}>
                <option value="">Ideas (Unscheduled)</option>
                {vm.days.map((d) => (
                  <option key={d.id} value={d.id}>
                    {formatShortDate(d.date)}{d.title ? ` — ${d.title}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Group 2: Schedule & Location (or Route & Times for Travel) */}
      {stopType === 'travel' ? (
        <>
          <div className={SECTION_CLS}>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className={LABEL_CLS}>Mode</label>
                <select className={INPUT_CLS} value={travelMode} onChange={(e) => setTravelMode(e.target.value)}>
                  <option value="flight">Flight</option>
                  <option value="train">Train</option>
                  <option value="drive">Drive</option>
                  <option value="walk">Walk</option>
                  <option value="boat">Boat</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>Carrier / Airline</label>
                <input className={INPUT_CLS} value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="e.g. ANA" />
              </div>
              <div>
                <label className={LABEL_CLS}>Flight / Train #</label>
                <input className={INPUT_CLS} value={flightNumber} onChange={(e) => setFlightNumber(e.target.value)} placeholder="e.g. NH 105" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={LABEL_CLS}>From (Airport / Station)</label>
                <input className={INPUT_CLS} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. SFO" />
              </div>
              <div>
                <label className={LABEL_CLS}>To (Airport / Station)</label>
                <input className={INPUT_CLS} value={arrivalLocation} onChange={(e) => setArrivalLocation(e.target.value)} placeholder="e.g. BKK" />
              </div>
            </div>
          </div>

          <div className={SECTION_CLS}>
            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-0 space-y-2.5">
                <div>
                  <label className={LABEL_CLS}>Departure Time</label>
                  <input type="time" className={INPUT_CLS} value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                </div>
                {showTimezone && (
                  <div>
                    <label className={LABEL_CLS}>Departure Timezone</label>
                    <TimeZoneField value={timezone} onChange={setTimezone} inheritedTz={inheritedTz} allowInherit placeholder="City or TZ…" />
                  </div>
                )}
              </div>
              <div className="min-w-0 space-y-2.5">
                <div>
                  <label className={LABEL_CLS}>Arrival Time (local)</label>
                  <div className="flex gap-1">
                    <input type="time" className={INPUT_CLS} value={arrivalTime} onChange={(e) => setArrivalTime(e.target.value)} />
                    <select
                      className="rounded-md border border-border bg-surface px-1.5 py-1 text-xs text-ink"
                      value={arrivalDayOffset}
                      onChange={(e) => setArrivalDayOffset(e.target.value)}
                      title="Arrival day offset"
                    >
                      <option value="0">+0d</option>
                      <option value="1">+1d</option>
                      <option value="2">+2d</option>
                    </select>
                  </div>
                </div>
                {showTimezone && (
                  <div>
                    <label className={LABEL_CLS}>Arrival Timezone</label>
                    <TimeZoneField value={arrivalTimezone} onChange={setArrivalTimezone} inheritedTz={effectiveDepTz} allowInherit placeholder="City or TZ…" />
                  </div>
                )}
              </div>
            </div>
            {!showTimezone && (
              <button
                type="button"
                onClick={() => setShowTimezone(true)}
                className="text-xs font-medium text-ink-muted hover:text-accent hover:underline"
              >
                {inheritedTz ? `${zoneLabel(inheritedTz)} · Different departure/arrival timezone?` : '+ Set timezones'}
              </button>
            )}

            {computedTravelSummary && (
              <div className="rounded-md border border-border bg-accent-soft px-3 py-2 text-xs text-accent">
                <div className="font-medium">Computed Cross-TZ Duration (read-only)</div>
                <div className="mt-0.5 text-ink">{computedTravelSummary.text}</div>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className={SECTION_CLS}>
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0 space-y-2.5">
              <div>
                <label className={LABEL_CLS}>Start Time</label>
                <input type="time" className={INPUT_CLS} value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              </div>
              {showTimezone ? (
                <div>
                  <label className={LABEL_CLS}>Timezone</label>
                  <TimeZoneField value={timezone} onChange={setTimezone} inheritedTz={inheritedTz} allowInherit placeholder="City or TZ…" />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowTimezone(true)}
                  className="text-xs font-medium text-ink-muted hover:text-accent hover:underline"
                >
                  {inheritedTz ? `${zoneLabel(inheritedTz)} · Change timezone` : '+ Set timezone'}
                </button>
              )}
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Duration</label>
              <div className="grid grid-cols-2 gap-1.5">
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    aria-label="Duration hours"
                    className={`${INPUT_CLS} pr-7`}
                    value={durationHours}
                    onChange={(e) => setDurationHours(e.target.value)}
                    placeholder="0"
                  />
                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-ink-muted">
                    hr
                  </span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="59"
                    aria-label="Duration minutes"
                    className={`${INPUT_CLS} pr-8`}
                    value={durationMins}
                    onChange={(e) => setDurationMins(e.target.value)}
                    placeholder="0"
                  />
                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-ink-muted">
                    min
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div>
            <label className={LABEL_CLS}>Location / Address</label>
            <input className={INPUT_CLS} value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
        </div>
      )}

      {/* Group 3: Booking & Cost */}
      <div className={SECTION_CLS}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="min-w-0">
            <label className={LABEL_CLS}>Confirmation #</label>
            <input className={INPUT_CLS} value={confirmationCode} onChange={(e) => setConfirmationCode(e.target.value)} />
          </div>
          <div className="min-w-0">
            <label className={LABEL_CLS}>Cost</label>
            <div className="flex min-w-0 gap-1">
              <input type="number" step="0.01" className={`${INPUT_CLS} flex-1`} value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0.00" />
              <input className="w-16 shrink-0 rounded-md border border-border bg-surface px-2 py-1.5 text-base sm:text-xs text-ink" value={currency} onChange={(e) => setCurrency(e.target.value)} />
            </div>
          </div>
        </div>
        <div>
          <label className={LABEL_CLS}>Booking / Reference URL</label>
          <input type="url" className={INPUT_CLS} value={bookingUrl} onChange={(e) => setBookingUrl(e.target.value)} placeholder="https://…" />
        </div>
      </div>

      {/* Group 4: Notes */}
      <div className={SECTION_CLS}>
        <div>
          <label className={LABEL_CLS}>Notes</label>
          <textarea rows={3} className={INPUT_CLS} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-border pt-3">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            disabled={saving}
            className="text-xs font-medium text-ink-muted hover:text-ink hover:underline disabled:opacity-50"
          >
            {backLabel}
          </button>
        ) : !isNew && !hideDelete ? (
          <button type="button" onClick={handleDelete} disabled={saving} className="text-xs font-medium text-danger hover:underline">
            Delete item
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onClose?.()}
            disabled={saving}
            className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Saving…' : submitLabel || (isNew ? 'Add item' : 'Save changes')}
          </button>
        </div>
      </div>
    </form>
  );
}

/* ============================================================================
 * Lodging Details
 * ============================================================================ */

function addDaysIsoStr(iso, delta) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function LodgingDetailsForm({ vm, lodging, canEdit, onReload, onClose, isNew = false }) {
  const isCreate = isNew || !lodging?.id;
  const [name, setName] = useState(lodging.name || '');
  const [address, setAddress] = useState(lodging.address || '');
  const [phone, setPhone] = useState(lodging.phone || '');
  const [checkInTime, setCheckInTime] = useState(lodging.check_in_time ? String(lodging.check_in_time).slice(0, 5) : '');
  const [checkOutTime, setCheckOutTime] = useState(lodging.check_out_time ? String(lodging.check_out_time).slice(0, 5) : '');
  const [extraDates, setExtraDates] = useState([]);

  const dayByDate = useMemo(() => {
    const m = new Map();
    for (const d of vm?.days || []) {
      if (d.date) m.set(d.date, d);
    }
    return m;
  }, [vm?.days]);

  const nightDateOptions = useMemo(() => {
    const dates = new Set();
    for (const d of vm?.days || []) {
      if (d.date) dates.add(d.date);
    }
    const start = vm?.raw?.start_date || vm?.days?.[0]?.date || '';
    const end = vm?.raw?.end_date || '';
    if (start && end && end >= start) {
      let cur = start;
      for (let i = 0; i < 120 && cur <= end; i += 1) {
        dates.add(cur);
        cur = addDaysIsoStr(cur, 1);
      }
    }
    for (const iso of extraDates) {
      if (iso) dates.add(iso);
    }
    return [...dates].sort((a, b) => a.localeCompare(b));
  }, [vm?.days, vm?.raw?.start_date, vm?.raw?.end_date, extraDates]);

  const initialDatesFromLodging = useMemo(() => {
    const set = new Set();
    for (const dId of lodging.assigned_day_ids || []) {
      const d = vm?.dayById?.get(dId);
      if (d?.date) set.add(d.date);
    }
    return set;
  }, [lodging.assigned_day_ids, vm?.dayById]);

  const [selectedDates, setSelectedDates] = useState(() => new Set(initialDatesFromLodging));
  const [confirmationCode, setConfirmationCode] = useState(lodging.confirmation || lodging.confirmation_code || '');
  const [bookingUrl, setBookingUrl] = useState(lodging.url || lodging.booking_url || '');
  const [cost, setCost] = useState((lodging.price ?? lodging.cost) != null ? String(lodging.price ?? lodging.cost) : '');
  const [currency, setCurrency] = useState(lodging.currency || 'USD');
  const [notes, setNotes] = useState(lodging.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setName(lodging.name || '');
    setAddress(lodging.address || '');
    setPhone(lodging.phone || '');
    setCheckInTime(lodging.check_in_time ? String(lodging.check_in_time).slice(0, 5) : '');
    setCheckOutTime(lodging.check_out_time ? String(lodging.check_out_time).slice(0, 5) : '');
    setSelectedDates(new Set(initialDatesFromLodging));
    setExtraDates([]);
    setConfirmationCode(lodging.confirmation || lodging.confirmation_code || '');
    setBookingUrl(lodging.url || lodging.booking_url || '');
    const rawPrice = lodging.price ?? lodging.cost;
    setCost(rawPrice != null ? String(rawPrice) : '');
    setCurrency(lodging.currency || 'USD');
    setNotes(lodging.notes || '');
    setError('');
    setSavedNotice(false);
  }, [lodging.id, lodging.modified_on, initialDatesFromLodging]);

  const toggleDate = (iso) => {
    setSelectedDates((prev) => {
      const next = new Set(prev);
      if (next.has(iso)) next.delete(iso);
      else next.add(iso);
      return next;
    });
  };

  const handleAddNextNightOption = () => {
    const last = nightDateOptions[nightDateOptions.length - 1] || new Date().toISOString().slice(0, 10);
    const nextIso = nightDateOptions.length > 0 ? addDaysIsoStr(last, 1) : last;
    setExtraDates((prev) => (prev.includes(nextIso) ? prev : [...prev, nextIso]));
    setSelectedDates((prev) => {
      const next = new Set(prev);
      next.add(nextIso);
      return next;
    });
  };

  if (!canEdit) {
    return (
      <div className="space-y-3">
        <ReadOnlyField label="Stay Name" value={lodging.name} />
        <ReadOnlyField label="Check-in / Check-out" value={[formatTime12h(checkInTime), formatTime12h(checkOutTime)].filter(Boolean).join(' – ')} />
        <ReadOnlyField label="Address" value={lodging.address} />
        <ReadOnlyField label="Phone" value={lodging.phone} />
        <ReadOnlyField label="Confirmation #" value={confirmationCode} />
        <ReadOnlyField label="Total Cost" value={cost ? `${cost} ${currency}` : ''} />
        {bookingUrl && (
          <div>
            <div className={LABEL_CLS}>Booking URL</div>
            <a href={bookingUrl} target="_blank" rel="noreferrer" className="break-all text-xs text-accent hover:underline">
              {bookingUrl}
            </a>
          </div>
        )}
        <ReadOnlyField label="Notes" value={lodging.notes} />
      </div>
    );
  }

  const handleSave = async (e) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (isCreate && !trimmedName) {
      setError('Enter a hotel or stay name.');
      return;
    }
    setSaving(true);
    setError('');
    setSavedNotice(false);
    try {
      // Ensure every selected date has a TripDay record before assigning day_ids
      const resolvedDayIds = [];
      for (const iso of [...selectedDates].sort()) {
        const existing = dayByDate.get(iso);
        if (existing) {
          resolvedDayIds.push(existing.id);
        } else {
          const created = await api.json('/api/trips/days/', {
            method: 'POST',
            body: JSON.stringify({ trip_id: vm.raw.id, date: iso }),
          });
          if (created?.id) resolvedDayIds.push(created.id);
        }
      }

      const payload = {
        ...(isCreate ? { trip_id: vm.raw.id } : {}),
        name: trimmedName || lodging.name,
        address: address.trim(),
        phone: phone.trim(),
        check_in_time: checkInTime || null,
        check_out_time: checkOutTime || null,
        day_ids: resolvedDayIds,
        confirmation: confirmationCode.trim(),
        url: bookingUrl.trim(),
        price: cost === '' ? null : Number(cost),
        currency: currency.trim().toUpperCase(),
        notes,
      };
      await api.json(
        isCreate ? '/api/trips/lodgings/' : `/api/trips/lodgings/${lodging.id}/`,
        {
          method: isCreate ? 'POST' : 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      await onReload();
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete stay "${lodging.name}"?`)) return;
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
    <form onSubmit={handleSave} className="space-y-3.5">
      {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}
      <div className={SECTION_CLS}>
        <div>
          <label className={LABEL_CLS}>Hotel / Stay Name</label>
          <input className={INPUT_CLS} value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={LABEL_CLS}>Check-in Time</label>
            <input type="time" className={INPUT_CLS} value={checkInTime} onChange={(e) => setCheckInTime(e.target.value)} />
          </div>
          <div>
            <label className={LABEL_CLS}>Check-out Time</label>
            <input type="time" className={INPUT_CLS} value={checkOutTime} onChange={(e) => setCheckOutTime(e.target.value)} />
          </div>
        </div>
        <div>
          <label className={LABEL_CLS}>Nights Assigned</label>
          <div className="flex flex-wrap gap-1.5">
            {nightDateOptions.map((iso) => {
              const active = selectedDates.has(iso);
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => toggleDate(iso)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-ink bg-ink text-surface'
                      : 'border-border bg-surface text-ink-muted hover:bg-surface-subtle hover:text-ink'
                  }`}
                >
                  {formatShortDate(iso)}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleAddNextNightOption}
              className="rounded-full border border-dashed border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-muted hover:border-accent hover:text-accent"
            >
              + Next day
            </button>
          </div>
        </div>
      </div>

      <div className={SECTION_CLS}>
        <div>
          <label className={LABEL_CLS}>Address</label>
          <input className={INPUT_CLS} value={address} onChange={(e) => setAddress(e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLS}>Phone</label>
          <input className={INPUT_CLS} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
      </div>

      <div className={SECTION_CLS}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="min-w-0">
            <label className={LABEL_CLS}>Confirmation #</label>
            <input className={INPUT_CLS} value={confirmationCode} onChange={(e) => setConfirmationCode(e.target.value)} />
          </div>
          <div className="min-w-0">
            <label className={LABEL_CLS}>Total Cost</label>
            <div className="flex min-w-0 gap-1">
              <input type="number" step="0.01" className={`${INPUT_CLS} flex-1`} value={cost} onChange={(e) => setCost(e.target.value)} />
              <input className="w-16 shrink-0 rounded-md border border-border bg-surface px-2 py-1.5 text-base sm:text-xs text-ink" value={currency} onChange={(e) => setCurrency(e.target.value)} />
            </div>
          </div>
        </div>
        <div>
          <label className={LABEL_CLS}>Booking URL</label>
          <input type="url" className={INPUT_CLS} value={bookingUrl} onChange={(e) => setBookingUrl(e.target.value)} />
        </div>
      </div>

      <div className={SECTION_CLS}>
        <div>
          <label className={LABEL_CLS}>Notes</label>
          <textarea rows={3} className={INPUT_CLS} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-border pt-3">
        {!isCreate ? (
          <button type="button" onClick={handleDelete} disabled={saving} className="text-xs font-medium text-danger hover:underline">
            Delete stay
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onClose?.()}
            disabled={saving}
            className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Saving…' : isCreate ? 'Add stay' : 'Save changes'}
          </button>
        </div>
      </div>
    </form>
  );
}

/* ============================================================================
 * Add Item Panel (Custom | From Ideas | Search Places)
 * ============================================================================ */

function buildPlaceNotes(place) {
  if (!place) return '';
  const parts = [];
  const seen = new Set();
  const push = (label, text) => {
    const t = (text || '').trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    parts.push(label ? `${label}: ${t}` : t);
  };
  push('Editorial', place.editorial_summary);
  push('Overview', place.generative_summary);
  push('Reviews', place.review_summary);
  if (!parts.length && place.summary) {
    push('', place.summary);
  }
  return parts.join('\n\n');
}

function hasPlaceSummaries(place) {
  return Boolean(
    place &&
      (place.editorial_summary || place.generative_summary || place.review_summary || place.summary),
  );
}

function toLargePhotoUrl(url) {
  if (!url) return '';
  return url.includes('maxWidthPx=400') ? url.replace('maxWidthPx=400', 'maxWidthPx=800') : url;
}

const placesSearchCache = new Map();
const placeReviewsCache = new Map();

export function PlaceLightboxModal({
  enlarged,
  onClose,
  onSelect,
  selectLabel = 'Select place',
  onAddToIdea,
  addingToIdea = false,
  addedToIdea = false,
  onPrev,
  onNext,
  resultIndex,
  resultCount,
}) {
  const place = enlarged?.place;
  const photos = useMemo(() => {
    if (!place) return [];
    if (Array.isArray(place.photo_urls) && place.photo_urls.length > 0) return place.photo_urls;
    return place.photo_url ? [place.photo_url] : [];
  }, [place]);

  const [photoIdx, setPhotoIdx] = useState(enlarged?.photoIdx || 0);
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState('');
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    setPhotoIdx(enlarged?.photoIdx || 0);
    setReviewsOpen(false);
    setReviewsLoading(false);
    setReviewsError('');
    const cached = enlarged?.place?.place_id ? placeReviewsCache.get(enlarged.place.place_id) : null;
    setReviews(cached || []);
  }, [enlarged?.place, enlarged?.photoIdx]);

  const hasResultNav = Boolean((onPrev || onNext) && (resultCount == null || resultCount > 1));
  const canPrev = Boolean(onPrev && (resultIndex == null || resultIndex > 0));
  const canNext = Boolean(onNext && (resultIndex == null || resultCount == null || resultIndex < resultCount - 1));

  useEffect(() => {
    if (!place) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && canPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === 'ArrowRight' && canNext) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [place, onClose, canPrev, canNext, onPrev, onNext]);

  if (!place) return null;

  const activePhotoUrl = photos[photoIdx] || '';
  const largePhoto = toLargePhotoUrl(activePhotoUrl);
  const hasMultiple = photos.length > 1;
  const anySummary = hasPlaceSummaries(place);

  const stepPhoto = (delta) => {
    if (!photos.length) return;
    setPhotoIdx((prev) => (prev + delta + photos.length) % photos.length);
  };

  const handleToggleReviews = async () => {
    if (reviewsOpen) {
      setReviewsOpen(false);
      return;
    }
    setReviewsOpen(true);
    if (!place.place_id) return;
    if (placeReviewsCache.has(place.place_id)) {
      setReviews(placeReviewsCache.get(place.place_id));
      return;
    }
    setReviewsLoading(true);
    setReviewsError('');
    try {
      const data = await api.json(
        `/api/trips/places/reviews/?place_id=${encodeURIComponent(place.place_id)}`,
      );
      const list = Array.isArray(data?.reviews) ? data.reviews : [];
      placeReviewsCache.set(place.place_id, list);
      setReviews(list);
    } catch (err) {
      setReviewsError(err.message || 'Could not load reviews.');
    } finally {
      setReviewsLoading(false);
    }
  };

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={place.name}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl"
      >
        <div className="relative h-64 w-full shrink-0 bg-surface-subtle sm:h-72">
          {largePhoto ? (
            <img
              src={largePhoto}
              alt={place.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-teal-50 to-sky-50 text-sm font-medium text-ink-muted">
              No photo
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-sm font-semibold text-white backdrop-blur-xs hover:bg-black/80"
          >
            ✕
          </button>

          {hasMultiple && (
            <>
              <button
                type="button"
                aria-label="Previous photo"
                onClick={() => stepPhoto(-1)}
                className="absolute left-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-lg font-semibold text-white backdrop-blur-xs hover:bg-black/80"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Next photo"
                onClick={() => stepPhoto(1)}
                className="absolute right-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-lg font-semibold text-white backdrop-blur-xs hover:bg-black/80"
              >
                ›
              </button>
              <div className="absolute bottom-2.5 right-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-xs font-medium text-white backdrop-blur-xs">
                {photoIdx + 1} / {photos.length}
              </div>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-gradient-to-t from-black/55 via-black/20 to-transparent pb-2.5 pt-6">
                {photos.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Photo ${idx + 1} of ${photos.length}`}
                    onClick={() => setPhotoIdx(idx)}
                    className={`pointer-events-auto rounded-full transition-all ${
                      idx === photoIdx ? 'h-2 w-2 bg-white' : 'h-1.5 w-1.5 bg-white/55 hover:bg-white/85'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          <div>
            <h3 className="text-lg font-semibold leading-snug text-ink">{place.name}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
              {place.rating != null && (
                <span className="font-semibold text-ink">
                  ★ {place.rating}
                  {place.rating_count ? ` (${place.rating_count.toLocaleString()})` : ''}
                </span>
              )}
              {place.category && <span>· {place.category}</span>}
            </div>
            {(place.full_address || place.address) && (
              <div className="mt-1 text-xs text-ink-muted">{place.full_address || place.address}</div>
            )}
          </div>

          {anySummary ? (
            <div className="space-y-2.5 border-t border-border pt-3 text-sm leading-relaxed text-ink">
              {place.editorial_summary && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Editorial</div>
                  <p className="mt-0.5">{place.editorial_summary}</p>
                </div>
              )}
              {place.generative_summary && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Overview</div>
                  <p className="mt-0.5">{place.generative_summary}</p>
                </div>
              )}
              {place.review_summary && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Review Summary</div>
                  <p className="mt-0.5">{place.review_summary}</p>
                </div>
              )}
            </div>
          ) : place.notes ? (
            <div className="border-t border-border pt-3 text-sm leading-relaxed whitespace-pre-line text-ink">
              {place.notes}
            </div>
          ) : null}

          {place.place_id && (
            <div className="border-t border-border pt-3">
              <button
                type="button"
                onClick={handleToggleReviews}
                disabled={reviewsLoading}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-subtle px-3 py-1.5 text-xs font-medium text-ink hover:bg-border/40 disabled:opacity-50"
              >
                {reviewsLoading ? 'Loading reviews…' : reviewsOpen ? 'Hide reviews' : 'Show reviews'}
              </button>

              {reviewsOpen && (
                <div className="mt-3 space-y-2.5">
                  {reviewsError && (
                    <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{reviewsError}</p>
                  )}
                  {!reviewsLoading && !reviewsError && reviews.length === 0 && (
                    <p className="text-xs text-ink-muted">No reviews returned for this place.</p>
                  )}
                  {!reviewsLoading &&
                    reviews.map((rev, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-border bg-surface-subtle/60 p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-ink">{rev.author}</span>
                          <span className="shrink-0 text-[11px] text-ink-muted">
                            {rev.rating != null ? `★ ${rev.rating}` : ''}
                            {rev.relative_time ? `${rev.rating != null ? ' · ' : ''}${rev.relative_time}` : ''}
                          </span>
                        </div>
                        {rev.text && (
                          <p className="mt-1 whitespace-pre-line leading-relaxed text-ink">{rev.text}</p>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-4 py-3">
          {hasResultNav ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!canPrev}
                onClick={onPrev}
                aria-label="Previous result"
                className="rounded-md border border-border bg-surface px-2.5 py-2 text-xs font-medium text-ink hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-40"
              >
                ‹ Prev
              </button>
              {resultIndex != null && resultCount != null && (
                <span className="px-1 text-xs tabular-nums text-ink-muted">
                  {resultIndex + 1} / {resultCount}
                </span>
              )}
              <button
                type="button"
                disabled={!canNext}
                onClick={onNext}
                aria-label="Next result"
                className="rounded-md border border-border bg-surface px-2.5 py-2 text-xs font-medium text-ink hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next ›
              </button>
            </div>
          ) : (
            <div />
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-border bg-surface px-3.5 py-2 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink"
            >
              Close
            </button>
            {onAddToIdea && (
              <button
                type="button"
                disabled={addingToIdea || addedToIdea}
                onClick={() => onAddToIdea(place, activePhotoUrl)}
                className={`rounded-md border px-3.5 py-2 text-xs font-medium transition-colors ${
                  addedToIdea
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-border bg-surface text-ink hover:border-accent hover:text-accent disabled:opacity-50'
                }`}
              >
                {addingToIdea ? 'Adding…' : addedToIdea ? '✓ Added to Ideas' : '+ Add to Idea'}
              </button>
            )}
            {onSelect && (
              <button
                type="button"
                onClick={() => onSelect(place, activePhotoUrl)}
                className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-surface hover:opacity-90"
              >
                {selectLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}

function buildPlaceExtra(place) {
  const extra = {};
  if (place.website_url) extra.booking_url = place.website_url;
  if (place.place_id) extra.place_id = place.place_id;
  if (place.maps_url) extra.maps_url = place.maps_url;
  if (place.rating != null) extra.place_rating = place.rating;
  if (place.rating_count != null) extra.place_rating_count = place.rating_count;
  if (place.category) extra.place_category = place.category;
  if (place.editorial_summary) extra.place_editorial_summary = place.editorial_summary;
  if (place.generative_summary) extra.place_generative_summary = place.generative_summary;
  if (place.review_summary) extra.place_review_summary = place.review_summary;
  return extra;
}

async function attachPlacePhotosAndLocation(stopId, place) {
  if (!stopId || !place) return;
  const seen = new Set();
  const orderedPhotos = [];
  if (place.photo_url) {
    seen.add(place.photo_url);
    orderedPhotos.push(place.photo_url);
  }
  if (Array.isArray(place.photo_urls)) {
    for (const u of place.photo_urls) {
      if (u && !seen.has(u)) {
        seen.add(u);
        orderedPhotos.push(u);
      }
    }
  }
  const attachTasks = orderedPhotos.slice(0, 8).map((url, idx) =>
    api.json('/api/trips/attachments/', {
      method: 'POST',
      body: JSON.stringify({
        stop_id: stopId,
        kind: 'picture',
        title: idx === 0 ? place.name : `${place.name} (${idx + 1})`,
        url,
        sort_order: idx,
      }),
    }).catch(() => {}),
  );
  if (place.lat != null && place.lng != null) {
    attachTasks.push(
      api.json('/api/trips/attachments/', {
        method: 'POST',
        body: JSON.stringify({
          stop_id: stopId,
          kind: 'location',
          title: place.name,
          address: place.full_address || place.address || '',
          url: place.maps_url || '',
          lat: Number(place.lat).toFixed(6),
          lng: Number(place.lng).toFixed(6),
          sort_order: Math.min(orderedPhotos.length, 8),
        }),
      }).catch(() => {}),
    );
  }
  if (attachTasks.length) {
    await Promise.all(attachTasks);
  }
}

function PlaceResultCard({
  place,
  onSelect,
  onEnlarge,
  onAddToIdea,
  addingToIdea = false,
  addedToIdea = false,
}) {
  const photos = useMemo(() => {
    if (Array.isArray(place.photo_urls) && place.photo_urls.length > 0) return place.photo_urls;
    return place.photo_url ? [place.photo_url] : [];
  }, [place.photo_urls, place.photo_url]);

  const [photoIdx, setPhotoIdx] = useState(0);
  const tapTimerRef = useRef(null);
  const activePhotoUrl = photos[photoIdx] || '';
  const hasMultiple = photos.length > 1;

  useEffect(() => () => {
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
  }, []);

  const isMobileViewport = () =>
    typeof window !== 'undefined' &&
    (window.innerWidth < 640 ||
      (window.matchMedia && !window.matchMedia('(hover: hover)').matches));

  const handleCardClick = () => {
    if (!isMobileViewport()) {
      onSelect(place, activePhotoUrl);
      return;
    }
    if (tapTimerRef.current) {
      clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
      onEnlarge?.(place, photoIdx);
      return;
    }
    tapTimerRef.current = setTimeout(() => {
      tapTimerRef.current = null;
      onSelect(place, activePhotoUrl);
    }, 240);
  };

  const selectPhotoIndex = (e, nextIdx) => {
    e.stopPropagation();
    setPhotoIdx(nextIdx);
  };

  const stepPhoto = (e, delta) => {
    const nextIdx = (photoIdx + delta + photos.length) % photos.length;
    selectPhotoIndex(e, nextIdx);
  };

  // Ellipses-style dot indicators (show up to 5 dots; if > 5, keep active centered or sliding)
  const visibleDotIndices = useMemo(() => {
    if (photos.length <= 5) return photos.map((_, i) => i);
    const start = Math.max(0, Math.min(photoIdx - 2, photos.length - 5));
    return [0, 1, 2, 3, 4].map((offset) => start + offset);
  }, [photos.length, photoIdx]);

  return (
    <div
      data-place-card
      role="button"
      tabIndex={0}
      onClick={handleCardClick}
      onDoubleClick={(e) => {
        e.preventDefault();
        if (tapTimerRef.current) {
          clearTimeout(tapTimerRef.current);
          tapTimerRef.current = null;
        }
        onEnlarge?.(place, photoIdx);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(place, activePhotoUrl);
        }
      }}
      className="group flex min-w-0 cursor-pointer touch-manipulation flex-col overflow-hidden rounded-xl border border-border bg-surface text-left transition-colors hover:border-ink/30 hover:bg-surface-subtle focus:outline-none focus:ring-2 focus:ring-accent/40"
    >
      <div className="relative h-44 w-full overflow-hidden bg-surface-subtle sm:h-28">
        {activePhotoUrl ? (
          <img
            src={activePhotoUrl}
            alt={place.name}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-teal-50 to-sky-50 text-xs font-medium text-ink-muted">
            No photo
          </div>
        )}

        {/* Detail / enlarge icon button */}
        <button
          type="button"
          aria-label={`View details for ${place.name}`}
          title="View details & photos"
          onClick={(e) => {
            e.stopPropagation();
            if (tapTimerRef.current) {
              clearTimeout(tapTimerRef.current);
              tapTimerRef.current = null;
            }
            onEnlarge?.(place, photoIdx);
          }}
          className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white shadow-sm backdrop-blur-xs transition-colors hover:bg-black/80 sm:h-6 sm:w-6"
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-3.5 w-3.5">
            <path d="M9.5 2.5h4v4M13.5 2.5L8.75 7.25M6.5 13.5h-4v-4M2.5 13.5l4.75-4.75" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {hasMultiple && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              onClick={(e) => stepPhoto(e, -1)}
              className="absolute left-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-sm font-semibold text-white opacity-90 shadow-sm backdrop-blur-xs transition-opacity hover:bg-black/75 sm:h-6 sm:w-6 sm:opacity-0 sm:group-hover:opacity-100"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={(e) => stepPhoto(e, 1)}
              className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-sm font-semibold text-white opacity-90 shadow-sm backdrop-blur-xs transition-opacity hover:bg-black/75 sm:h-6 sm:w-6 sm:opacity-0 sm:group-hover:opacity-100"
            >
              ›
            </button>
            {/* Ellipses-like dot overlay indicating multiple pictures */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-black/55 via-black/20 to-transparent pb-1.5 pt-4">
              {visibleDotIndices.map((idx) => {
                const isActive = idx === photoIdx;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Photo ${idx + 1} of ${photos.length}`}
                    onClick={(e) => selectPhotoIndex(e, idx)}
                    className={`pointer-events-auto rounded-full transition-all ${
                      isActive ? 'h-1.5 w-1.5 bg-white shadow-xs' : 'h-1 w-1 bg-white/60 hover:bg-white/90'
                    }`}
                  />
                );
              })}
            </div>
          </>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-2.5">
        <div className="line-clamp-2 text-sm font-semibold leading-snug text-ink">
          {place.name}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-ink-muted">
          {place.rating != null && (
            <span className="font-medium text-ink">
              ★ {place.rating}
              {place.rating_count ? ` (${place.rating_count.toLocaleString()})` : ''}
            </span>
          )}
          {place.category && <span>· {place.category}</span>}
        </div>
        {place.address && (
          <div className="mt-1 line-clamp-2 text-[11px] text-ink-muted">
            {place.address}
          </div>
        )}
        {/* On mobile, show available summaries inline */}
        {hasPlaceSummaries(place) && (
          <div className="mt-2 space-y-1 border-t border-border pt-2 text-xs leading-relaxed text-ink-muted sm:hidden">
            {place.editorial_summary && <p className="text-ink">{place.editorial_summary}</p>}
            {place.generative_summary && <p>{place.generative_summary}</p>}
            {place.review_summary && <p className="line-clamp-4">{place.review_summary}</p>}
          </div>
        )}
        {(onAddToIdea || onSelect) && (
          <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2.5">
            {onAddToIdea && (
              <button
                type="button"
                disabled={addingToIdea || addedToIdea}
                onClick={(e) => {
                  e.stopPropagation();
                  if (tapTimerRef.current) {
                    clearTimeout(tapTimerRef.current);
                    tapTimerRef.current = null;
                  }
                  onAddToIdea(place, activePhotoUrl);
                }}
                className={`min-w-0 flex-1 whitespace-nowrap rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                  addedToIdea
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-border bg-surface-subtle text-ink hover:border-accent hover:bg-accent-soft hover:text-accent disabled:opacity-50'
                }`}
              >
                {addingToIdea ? 'Adding…' : addedToIdea ? '✓ Added to Ideas' : '+ Add to Idea'}
              </button>
            )}
            {onSelect && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (tapTimerRef.current) {
                    clearTimeout(tapTimerRef.current);
                    tapTimerRef.current = null;
                  }
                  onSelect(place, activePhotoUrl);
                }}
                className="shrink-0 whitespace-nowrap rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-medium text-surface hover:opacity-90"
              >
                Select
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function AddItemPanel({ vm, day, defaultLegId = null, isIdeaMode = false, canEdit, onReload, onClose }) {
  const searchCacheKey = vm.raw?.id || 'default';
  const cachedSearch = placesSearchCache.get(searchCacheKey);

  const [mode, setMode] = useState('custom');
  const [ideaQuery, setIdeaQuery] = useState('');
  const [placeQuery, setPlaceQuery] = useState(cachedSearch?.query || '');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState(cachedSearch?.results || []);
  const [hasSearched, setHasSearched] = useState(Boolean(cachedSearch?.hasSearched));
  const [selectedIdea, setSelectedIdea] = useState(null);
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [enlargedPlace, setEnlargedPlace] = useState(null);
  const [addingIdeaKey, setAddingIdeaKey] = useState(null);
  const [addedIdeaKeys, setAddedIdeaKeys] = useState(() => new Set());
  const [error, setError] = useState('');

  const leg = day?.leg_id
    ? vm.legById.get(day.leg_id)
    : defaultLegId
      ? vm.legById.get(defaultLegId)
      : null;
  const locationHint = leg?.destination || leg?.title || vm.raw?.title || '';

  const blankStop = useMemo(
    () => ({
      id: null,
      day_id: isIdeaMode ? null : (day?.id ?? null),
      leg_id: isIdeaMode ? (defaultLegId ?? null) : null,
      kind: 'activity',
      stop_type: 'activity',
      travel_mode: '',
      text: '',
      title: '',
      extra: {},
    }),
    [day?.id, defaultLegId, isIdeaMode],
  );

  const ideaDraftStop = useMemo(() => {
    if (!selectedIdea) return null;
    return {
      ...selectedIdea,
      day_id: day?.id ?? null,
      day: day?.id ?? null,
    };
  }, [selectedIdea, day?.id]);

  const guessPlaceKind = (place) => {
    const cat = (place?.category || '').toLowerCase();
    if (/(restaurant|cafe|coffee|bakery|bar|pub|bistro|diner|food|pizza|sushi|ramen|steak|grill|ice cream|dessert|tea|brewery|winery|dining)/i.test(cat)) {
      return 'food';
    }
    return 'activity';
  };

  const placeDraftStop = useMemo(() => {
    if (!selectedPlace) return null;
    const guessedKind = guessPlaceKind(selectedPlace);
    return {
      id: null,
      day_id: isIdeaMode ? null : (day?.id ?? null),
      leg_id: isIdeaMode ? (defaultLegId ?? null) : null,
      kind: guessedKind,
      stop_type: guessedKind,
      travel_mode: '',
      text: selectedPlace.name || '',
      title: selectedPlace.name || '',
      loc: selectedPlace.address || selectedPlace.full_address || '',
      cat: selectedPlace.category || '',
      lat: selectedPlace.lat != null ? Number(selectedPlace.lat).toFixed(6) : null,
      lng: selectedPlace.lng != null ? Number(selectedPlace.lng).toFixed(6) : null,
      description: buildPlaceNotes(selectedPlace),
      extra: buildPlaceExtra(selectedPlace),
    };
  }, [selectedPlace, day?.id, defaultLegId, isIdeaMode]);

  const filteredIdeas = useMemo(() => {
    const q = ideaQuery.trim().toLowerCase();
    return (vm.ideas || []).filter((idea) => {
      if (!q) return true;
      return (
        (idea.title || '').toLowerCase().includes(q) ||
        (idea.location || '').toLowerCase().includes(q) ||
        (idea.notes || '').toLowerCase().includes(q)
      );
    });
  }, [vm.ideas, ideaQuery]);

  const handleSearchPlaces = async (e) => {
    e?.preventDefault?.();
    const q = placeQuery.trim();
    if (q.length < 2) return;
    setSearching(true);
    setError('');
    setHasSearched(true);
    setSelectedPlace(null);
    try {
      const data = await api.json(
        `/api/trips/places/search/?q=${encodeURIComponent(q)}&limit=8`,
      );
      const list = Array.isArray(data?.results) ? data.results : [];
      setSearchResults(list);
      placesSearchCache.set(searchCacheKey, {
        query: q,
        results: list,
        hasSearched: true,
      });
    } catch (err) {
      setError(err.message);
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const attachPlaceMetadata = async (createdStop) => {
    if (!createdStop?.id || !selectedPlace) return;
    await attachPlacePhotosAndLocation(createdStop.id, selectedPlace);
  };

  const handleQuickAddToIdea = async (place, chosenPhotoUrl) => {
    const key = place.place_id || place.name;
    if (!vm.raw?.id || addingIdeaKey === key || addedIdeaKeys.has(key)) return;
    setAddingIdeaKey(key);
    setError('');
    try {
      const placeWithPhoto = chosenPhotoUrl ? { ...place, photo_url: chosenPhotoUrl } : place;
      const targetLegId = defaultLegId ?? day?.leg_id ?? null;
      const created = await api.json('/api/trips/stops/', {
        method: 'POST',
        body: JSON.stringify({
          trip_id: vm.raw.id,
          day_id: null,
          ...(targetLegId ? { leg_id: targetLegId } : {}),
          kind: guessPlaceKind(place),
          text: place.name || 'Untitled',
          loc: place.address || place.full_address || '',
          ...(place.category ? { cat: place.category } : {}),
          ...(place.lat != null && place.lng != null
            ? {
                lat: Number(place.lat).toFixed(6),
                lng: Number(place.lng).toFixed(6),
              }
            : {}),
          description: buildPlaceNotes(place),
          extra: buildPlaceExtra(place),
        }),
      });
      if (created?.id) {
        await attachPlacePhotosAndLocation(created.id, placeWithPhoto);
      }
      setAddedIdeaKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
      await onReload?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingIdeaKey(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-menu dropdown: Custom | Ideas | Search Places */}
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-ink-muted" htmlFor="add-mode-select">
          Add from
        </label>
        <select
          id="add-mode-select"
          value={mode}
          onChange={(e) => {
            const nextMode = e.target.value;
            setMode(nextMode);
            setSelectedIdea(null);
            setSelectedPlace(null);
            setEnlargedPlace(null);
            setError('');
            if (nextMode === 'search') {
              const cached = placesSearchCache.get(searchCacheKey);
              if (cached) {
                setPlaceQuery(cached.query || '');
                setSearchResults(cached.results || []);
                setHasSearched(Boolean(cached.hasSearched));
              }
            }
          }}
          className="min-w-0 max-w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-base font-medium text-ink focus:border-accent focus:outline-none sm:text-sm"
        >
          <option value="custom">Custom</option>
          <option value="stay">Hotel / Stay</option>
          {!isIdeaMode && <option value="ideas">Ideas ({vm.ideas?.length || 0})</option>}
          <option value="search">Search Places</option>
        </select>
      </div>

      {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}

      {mode === 'stay' && (
        <LodgingDetailsForm
          key={`new-stay-${isIdeaMode ? 'idea' : (day?.id ?? 'none')}`}
          vm={vm}
          lodging={{
            id: null,
            assigned_day_ids: !isIdeaMode && day?.id ? [day.id] : [],
            currency: vm.raw?.currency || 'USD',
          }}
          canEdit={canEdit}
          onReload={onReload}
          onClose={onClose}
          isNew
        />
      )}

      {mode === 'custom' && (
        <StopDetailsForm
          key={`custom-${isIdeaMode ? 'idea' : (day?.id ?? 'none')}`}
          vm={vm}
          stop={blankStop}
          canEdit={canEdit}
          onReload={onReload}
          onClose={onClose}
          isNew
          hideDay={isIdeaMode}
          submitLabel={isIdeaMode ? 'Add to Ideas' : undefined}
        />
      )}

      {mode === 'ideas' && !selectedIdea && (
        <div className="space-y-3">
          <input
            type="search"
            value={ideaQuery}
            onChange={(e) => setIdeaQuery(e.target.value)}
            placeholder="Filter saved ideas…"
            className={INPUT_CLS}
          />
          {filteredIdeas.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-ink-muted">
              {(vm.ideas || []).length === 0
                ? 'No unscheduled ideas yet. Add ideas in the Ideas tab or switch to Search Places.'
                : 'No ideas match that filter.'}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredIdeas.map((idea) => {
                const ideaLeg = idea.leg_id ? vm.legById.get(idea.leg_id) : null;
                return (
                  <button
                    key={idea.id}
                    type="button"
                    onClick={() => setSelectedIdea(idea)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left transition-colors hover:border-ink/25 hover:bg-surface-subtle"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-ink">{idea.title}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                        {ideaLeg && (
                          <span className="rounded-full bg-surface-subtle px-2 py-0.5 font-medium text-ink">
                            {ideaLeg.title}
                          </span>
                        )}
                        {idea.location && <span className="truncate">{idea.location}</span>}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink">
                      Select
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex justify-end border-t border-border pt-3">
            <button
              type="button"
              onClick={() => onClose?.()}
              className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {mode === 'ideas' && selectedIdea && ideaDraftStop && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-subtle px-3 py-2">
            <div className="min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">From Ideas</div>
              <div className="truncate text-sm font-semibold text-ink">{selectedIdea.title}</div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedIdea(null)}
              className="shrink-0 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-muted hover:text-ink"
            >
              Change
            </button>
          </div>
          <StopDetailsForm
            key={`idea-${selectedIdea.id}-${day?.id ?? 'none'}`}
            vm={vm}
            stop={ideaDraftStop}
            canEdit={canEdit}
            onReload={onReload}
            onClose={onClose}
            hideDelete
            submitLabel="Add to day"
          />
        </div>
      )}

      {mode === 'search' && !selectedPlace && (
        <div className="min-w-0 space-y-3">
          <form onSubmit={handleSearchPlaces} className="flex w-full min-w-0 gap-2">
            <input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              value={placeQuery}
              onChange={(e) => setPlaceQuery(e.target.value)}
              placeholder={
                locationHint
                  ? `Search in ${locationHint}…`
                  : 'Search restaurants, sights, hotels…'
              }
              className={`${INPUT_CLS} appearance-none flex-1`}
            />
            <button
              type="submit"
              disabled={searching || placeQuery.trim().length < 2}
              className="shrink-0 rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-surface hover:opacity-90 disabled:opacity-50 sm:text-xs"
            >
              {searching ? 'Searching…' : 'Search'}
            </button>
          </form>

          {searching && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="overflow-hidden rounded-xl border border-border bg-surface-subtle">
                  <div className="h-40 animate-pulse bg-border/50 sm:h-28" />
                  <div className="space-y-1.5 p-2.5">
                    <div className="h-3.5 w-3/4 animate-pulse rounded bg-border/60" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-border/40" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!searching && hasSearched && searchResults.length === 0 && !error && (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-ink-muted">
              No places found for “{placeQuery}”. Try a broader query or include a city name.
            </div>
          )}

          {!searching && searchResults.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {searchResults.map((place, idx) => {
                const key = place.place_id || `${place.name}-${idx}`;
                const ideaKey = place.place_id || place.name;
                return (
                  <PlaceResultCard
                    key={key}
                    place={place}
                    onSelect={(picked, chosenPhotoUrl) => {
                      setEnlargedPlace(null);
                      setSelectedPlace(
                        chosenPhotoUrl ? { ...picked, photo_url: chosenPhotoUrl } : picked,
                      );
                    }}
                    onEnlarge={(picked, startIdx) => {
                      setEnlargedPlace({ place: picked, photoIdx: startIdx, index: idx });
                    }}
                    onAddToIdea={canEdit ? handleQuickAddToIdea : undefined}
                    addingToIdea={addingIdeaKey === ideaKey}
                    addedToIdea={addedIdeaKeys.has(ideaKey)}
                  />
                );
              })}
            </div>
          )}

          {enlargedPlace && (
            <PlaceLightboxModal
              enlarged={enlargedPlace}
              onClose={() => setEnlargedPlace(null)}
              onSelect={(picked, chosenPhotoUrl) => {
                setEnlargedPlace(null);
                setSelectedPlace(
                  chosenPhotoUrl ? { ...picked, photo_url: chosenPhotoUrl } : picked,
                );
              }}
              onAddToIdea={canEdit ? handleQuickAddToIdea : undefined}
              addingToIdea={addingIdeaKey === (enlargedPlace.place.place_id || enlargedPlace.place.name)}
              addedToIdea={addedIdeaKeys.has(enlargedPlace.place.place_id || enlargedPlace.place.name)}
              resultIndex={enlargedPlace.index}
              resultCount={searchResults.length}
              onPrev={
                enlargedPlace.index > 0
                  ? () => {
                      const prevIdx = enlargedPlace.index - 1;
                      setEnlargedPlace({ place: searchResults[prevIdx], photoIdx: 0, index: prevIdx });
                    }
                  : undefined
              }
              onNext={
                enlargedPlace.index < searchResults.length - 1
                  ? () => {
                      const nextIdx = enlargedPlace.index + 1;
                      setEnlargedPlace({ place: searchResults[nextIdx], photoIdx: 0, index: nextIdx });
                    }
                  : undefined
              }
            />
          )}

          <div className="flex justify-end border-t border-border pt-3">
            <button
              type="button"
              onClick={() => onClose?.()}
              className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {mode === 'search' && selectedPlace && placeDraftStop && (
        <div className="space-y-3">
          <div className="flex items-center gap-2.5 rounded-lg border border-border bg-surface-subtle p-2">
            {selectedPlace.photo_url && (
              <img
                src={selectedPlace.photo_url}
                alt={selectedPlace.name}
                className="h-12 w-12 shrink-0 rounded-md object-cover"
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">Selected Place</div>
              <div className="truncate text-sm font-semibold text-ink">{selectedPlace.name}</div>
              {selectedPlace.address && (
                <div className="truncate text-xs text-ink-muted">{selectedPlace.address}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedPlace(null)}
              className="shrink-0 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-muted hover:text-ink"
            >
              ← Back to search
            </button>
          </div>
          <StopDetailsForm
            key={`place-${selectedPlace.place_id || selectedPlace.name}-${isIdeaMode ? 'idea' : (day?.id ?? 'none')}`}
            vm={vm}
            stop={placeDraftStop}
            canEdit={canEdit}
            onReload={onReload}
            onClose={onClose}
            isNew
            hideDay={isIdeaMode}
            submitLabel={isIdeaMode ? 'Add to Ideas' : 'Add item'}
            onAfterSave={attachPlaceMetadata}
            onBack={() => setSelectedPlace(null)}
            backLabel="← Back to search"
          />
        </div>
      )}
    </div>
  );
}
