import React, { useMemo, useState } from 'react';
import api from '../services/api';
import { addDaysIso, makeInspectParam } from './tripModel';

function computeDefaultStartDate(vm) {
  // Prefer day after last day of last leg, else day after last trip day, else trip.start_date
  const legs = vm.legs || [];
  if (legs.length > 0) {
    const lastLeg = legs[legs.length - 1];
    const lastLegDays = vm.daysByLegId.get(lastLeg.id) || [];
    const lastDated = [...lastLegDays].reverse().find((d) => d.date);
    if (lastDated?.date) return addDaysIso(lastDated.date, 1);
  }
  const lastDay = [...(vm.days || [])].reverse().find((d) => d.date);
  if (lastDay?.date) return addDaysIso(lastDay.date, 1);
  return vm.raw?.start_date || '';
}

function enumerateDates(startIso, endIso) {
  if (!startIso) return [];
  const end = endIso && endIso >= startIso ? endIso : startIso;
  const out = [];
  let cur = startIso;
  let guard = 0;
  while (cur && cur <= end && guard < 60) {
    out.push(cur);
    cur = addDaysIso(cur, 1);
    guard += 1;
  }
  return out;
}

/**
 * Minimal inline form for adding a new Leg (used in Left Outline Rail & end of Itinerary canvas).
 * Calls POST /api/trips/legs/ (and creates any missing TripDay rows for the chosen date range),
 * refreshes the trip, opens ?inspect=leg:<id>, and emits a cascade notice if dates shifted.
 */
export default function AddLegInlineForm({
  vm,
  compact = false,
  onReload,
  onInspect,
  onCascadeMessage,
  onCancel,
}) {
  const defaultStart = useMemo(() => computeDefaultStartDate(vm), [vm]);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    setError('');

    try {
      const targetDates = enumerateDates(startDate, endDate);
      const dayByDate = new Map((vm.days || []).filter((d) => d.date).map((d) => [d.date, d]));
      const existingDayIds = targetDates
        .map((dt) => dayByDate.get(dt)?.id)
        .filter((id) => id != null);
      const missingDates = targetDates.filter((dt) => !dayByDate.has(dt));

      const prevStart = vm.raw?.start_date || '';
      const prevEnd = vm.raw?.end_date || '';

      // 1. Create the Leg via DRF /api/trips/legs/ (assigning any existing contiguous days)
      const payload = {
        trip_id: vm.raw.id,
        name: trimmed,
        ...(existingDayIds.length > 0 ? { day_ids: existingDayIds } : {}),
      };
      const createdLeg = await api.json('/api/trips/legs/', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      // 2. Create any missing TripDay rows in the selected start..end range
      let createdDaysCount = 0;
      for (const dt of missingDates) {
        await api.json('/api/trips/days/', {
          method: 'POST',
          body: JSON.stringify({
            trip_id: vm.raw.id,
            date: dt,
            leg_id: createdLeg.id,
          }),
        });
        createdDaysCount += 1;
      }

      // 3. Refresh trip hierarchy
      await onReload();

      // 4. Open ?inspect=leg:<id> in <EntityInspector />
      if (createdLeg?.id) {
        onInspect(makeInspectParam('leg', createdLeg.id));
      }

      // 5. Show dismissible cascade notice if days were added or trip dates shifted
      if (createdDaysCount > 0 || (targetDates.length > 0 && (
        (prevStart && targetDates[0] < prevStart) ||
        (prevEnd && targetDates[targetDates.length - 1] > prevEnd)
      ))) {
        const rangeLabel =
          targetDates.length > 1
            ? `${targetDates[0]} – ${targetDates[targetDates.length - 1]}`
            : targetDates[0];
        onCascadeMessage?.(
          `Added leg "${trimmed}" (${rangeLabel}): ${createdDaysCount} new ${
            createdDaysCount === 1 ? 'day' : 'days'
          } created and trip dates synced.`,
        );
      }

      onCancel?.();
    } catch (err) {
      setError(err.message || 'Could not create leg');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={
        compact
          ? 'space-y-2 rounded-md border border-border bg-surface-subtle p-2.5'
          : 'space-y-2.5 border-y border-border bg-surface px-4 py-3'
      }
    >
      {error && (
        <p className="rounded bg-danger-soft px-2 py-1 text-xs text-danger">{error}</p>
      )}
      <input
        autoFocus
        type="text"
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Leg title (e.g. Kyoto, Amalfi Coast)"
        disabled={saving}
        className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
      />
      <div className="grid grid-cols-2 gap-1.5">
        <div>
          <label className="mb-0.5 block text-[10px] font-medium text-ink-muted">
            Start (optional)
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            disabled={saving}
            className="w-full rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-ink focus:border-accent focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-0.5 block text-[10px] font-medium text-ink-muted">
            End (optional)
          </label>
          <input
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => setEndDate(e.target.value)}
            disabled={saving}
            className="w-full rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-ink focus:border-accent focus:outline-none"
          />
        </div>
      </div>
      <div className="flex items-center justify-end gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded px-2 py-1 text-xs text-ink-muted hover:text-ink"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving || !name.trim()}
          className="rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50"
        >
          {saving ? 'Adding…' : 'Add leg'}
        </button>
      </div>
    </form>
  );
}
