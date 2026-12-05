import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import api from '../services/api';
import {
  formatDuration,
  formatShortDate,
  formatStopTimeSummary,
  makeInspectParam,
  stopPrimaryDetail,
} from './tripModel';

function typeIcon(stopType) {
  if (stopType === 'travel') return '✈';
  if (stopType === 'event') return '★';
  if (stopType === 'food') return '🍽';
  return '●';
}

function typeBadgeCls(stopType) {
  if (stopType === 'travel') return 'bg-sky-50 text-sky-700 border-sky-200';
  if (stopType === 'event') return 'bg-violet-50 text-violet-700 border-violet-200';
  if (stopType === 'food') return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-teal-50 text-teal-700 border-teal-200';
}

function formatMoney(amount, currency) {
  if (amount == null || amount === '' || Number.isNaN(Number(amount))) return '';
  const num = Number(amount);
  const cur = (currency || 'USD').toUpperCase();
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: cur,
      maximumFractionDigits: num % 1 === 0 ? 0 : 2,
    }).format(num);
  } catch {
    return `${cur} ${num.toLocaleString()}`;
  }
}

function csvEscape(val) {
  const s = val == null ? '' : String(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function toTimeInput(val) {
  if (!val) return '';
  const parts = String(val).split(':');
  if (parts.length < 2) return '';
  return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
}

function addDaysIso(iso, delta) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function buildDateOptions(vm) {
  const byDate = new Map();
  for (const d of vm.days || []) {
    if (d.date) {
      byDate.set(d.date, {
        key: `day:${d.id}`,
        dayId: d.id,
        date: d.date,
        title: d.title || '',
        legId: d.leg_id || null,
      });
    }
  }

  // Expand full start_date..end_date span so dates without a TripDay record yet are still selectable
  const start = vm.raw?.start_date || vm.days?.[0]?.date || '';
  const end = vm.raw?.end_date || '';
  if (start && end && end >= start) {
    let cur = start;
    for (let i = 0; i < 120 && cur <= end; i += 1) {
      if (!byDate.has(cur)) {
        byDate.set(cur, {
          key: `date:${cur}`,
          dayId: null,
          date: cur,
          title: '',
          legId: null,
        });
      }
      cur = addDaysIso(cur, 1);
    }
  }

  const list = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));

  // Always offer the next day after the last known date so users can extend the schedule right from the table
  const lastDate = list[list.length - 1]?.date || start || new Date().toISOString().slice(0, 10);
  const nextDate = list.length > 0 ? addDaysIso(lastDate, 1) : lastDate;
  if (nextDate && !byDate.has(nextDate)) {
    list.push({
      key: `date:${nextDate}`,
      dayId: null,
      date: nextDate,
      title: '',
      legId: null,
      isNext: true,
    });
  }

  return list;
}

const CELL_INPUT_CLS =
  'w-full min-w-0 rounded border border-transparent bg-transparent px-1.5 py-1 text-xs text-ink transition-colors hover:border-border focus:border-accent focus:bg-surface focus:outline-none';

const ADD_INPUT_CLS =
  'w-full min-w-0 rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none';

function EditableRow({
  stop,
  dateOptions,
  isSelected,
  isChecked,
  onToggleCheck,
  onInspect,
  onPatchStop,
  onChangeRowDate,
  savingId,
}) {
  const [title, setTitle] = useState(stop.title || '');
  const [startTime, setStartTime] = useState(toTimeInput(stop.start_time));
  const [location, setLocation] = useState(stop.location || '');
  const [confirmation, setConfirmation] = useState(stop.confirmation_code || '');
  const [cost, setCost] = useState(stop.cost != null ? String(stop.cost) : '');

  useEffect(() => {
    setTitle(stop.title || '');
    setStartTime(toTimeInput(stop.start_time));
    setLocation(stop.location || '');
    setConfirmation(stop.confirmation_code || '');
    setCost(stop.cost != null ? String(stop.cost) : '');
  }, [stop.id, stop.title, stop.start_time, stop.location, stop.confirmation_code, stop.cost]);

  const commitField = (field, value, currentVal) => {
    if (value === currentVal) return;
    onPatchStop(stop.id, { [field]: value });
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  const isSaving = savingId === stop.id;

  return (
    <tr
      className={`transition-colors ${
        isSelected
          ? 'bg-accent-soft/70'
          : isChecked
            ? 'bg-accent-soft/35'
            : 'hover:bg-surface-subtle/60'
      } ${isSaving ? 'opacity-70' : ''}`}
    >
      <td className="px-2.5 py-1.5 text-center align-middle">
        <input
          type="checkbox"
          aria-label={`Select ${stop.title}`}
          checked={isChecked}
          onChange={() => onToggleCheck(stop.id)}
          className="h-3.5 w-3.5 rounded border-border accent-accent"
        />
      </td>

      {/* Date & Time */}
      <td className="px-2 py-1.5 align-middle">
        <div className="flex items-center gap-1">
          <select
            aria-label="Day"
            value={stop.day?.id ? `day:${stop.day.id}` : ''}
            onChange={(e) => onChangeRowDate(stop.id, e.target.value)}
            className="w-28 rounded border border-transparent bg-transparent px-1 py-1 text-xs font-medium text-ink hover:border-border focus:border-accent focus:bg-surface focus:outline-none"
          >
            {dateOptions.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.isNext ? `+ ${formatShortDate(opt.date)}` : formatShortDate(opt.date)}
              </option>
            ))}
            <option value="">Ideas</option>
          </select>
          <input
            type="time"
            aria-label="Start time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            onBlur={() => {
              const next = startTime || null;
              const orig = toTimeInput(stop.start_time) || null;
              if (next !== orig) onPatchStop(stop.id, { start_time: next });
            }}
            onKeyDown={handleKeyDown}
            className="w-24 rounded border border-transparent bg-transparent px-1 py-1 text-xs text-ink hover:border-border focus:border-accent focus:bg-surface focus:outline-none"
          />
        </div>
      </td>

      {/* Type + Title */}
      <td className="px-2 py-1.5 align-middle">
        <div className="flex items-center gap-1.5">
          <select
            aria-label="Type"
            value={stop.stop_type || 'activity'}
            onChange={(e) => {
              const nextKind = e.target.value;
              const patch = { kind: nextKind };
              if (nextKind === 'travel') {
                patch.travel_mode = stop.travel_mode || 'flight';
              }
              onPatchStop(stop.id, patch);
            }}
            className={`w-22 shrink-0 rounded border px-1.5 py-1 text-[11px] font-medium focus:border-accent focus:outline-none ${typeBadgeCls(
              stop.stop_type,
            )}`}
          >
            <option value="activity">Activity</option>
            <option value="food">Food</option>
            <option value="travel">Travel</option>
            <option value="event">Event</option>
          </select>
          <input
            type="text"
            aria-label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => {
              const trimmed = title.trim();
              if (!trimmed) {
                setTitle(stop.title || '');
                return;
              }
              commitField('text', trimmed, stop.title || '');
            }}
            onKeyDown={handleKeyDown}
            className={`${CELL_INPUT_CLS} font-medium`}
          />
        </div>
      </td>

      {/* Leg (read-only badge, bulk assignable) */}
      <td className="hidden max-w-[130px] px-2.5 py-1.5 align-middle text-ink-muted lg:table-cell">
        <span className="block truncate text-[11px]">{stop.leg?.title || '—'}</span>
      </td>

      {/* Location */}
      <td className="hidden px-2 py-1.5 align-middle md:table-cell">
        <input
          type="text"
          aria-label="Location"
          value={location}
          placeholder="Add location…"
          onChange={(e) => setLocation(e.target.value)}
          onBlur={() => commitField('loc', location.trim(), (stop.location || '').trim())}
          onKeyDown={handleKeyDown}
          className={CELL_INPUT_CLS}
        />
      </td>

      {/* Confirmation */}
      <td className="hidden px-2 py-1.5 align-middle lg:table-cell">
        <input
          type="text"
          aria-label="Confirmation code"
          value={confirmation}
          placeholder="Conf #"
          onChange={(e) => setConfirmation(e.target.value)}
          onBlur={() =>
            commitField('confirmation', confirmation.trim(), (stop.confirmation_code || '').trim())
          }
          onKeyDown={handleKeyDown}
          className={`${CELL_INPUT_CLS} font-mono text-[11px]`}
        />
      </td>

      {/* Cost + Inspect button */}
      <td className="px-2 py-1.5 text-right align-middle">
        <div className="flex items-center justify-end gap-1">
          <input
            type="number"
            step="0.01"
            min="0"
            aria-label="Cost"
            value={cost}
            placeholder="0"
            onChange={(e) => setCost(e.target.value)}
            onBlur={() => {
              const orig = stop.cost != null ? String(stop.cost) : '';
              if (cost.trim() === orig) return;
              const num = cost.trim() === '' ? null : Number(cost);
              if (num !== null && Number.isNaN(num)) {
                setCost(orig);
                return;
              }
              onPatchStop(stop.id, { price: num });
            }}
            onKeyDown={handleKeyDown}
            className="w-20 rounded border border-transparent bg-transparent px-1.5 py-1 text-right text-xs font-medium tabular-nums text-ink hover:border-border focus:border-accent focus:bg-surface focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onInspect(makeInspectParam('stop', stop.id, stop.stop_type))}
            title="Open full details"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-subtle hover:text-accent"
          >
            ↗
          </button>
        </div>
      </td>
    </tr>
  );
}

export default function TripTableView() {
  const { vm, inspectParam, setInspect, reloadTrip } = useOutletContext();

  const [search, setSearch] = useState('');
  const [legFilter, setLegFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [auditFilter, setAuditFilter] = useState('all'); // 'all' | 'no_time' | 'no_loc' | 'booked' | 'has_cost'
  const [sortCol, setSortCol] = useState('time'); // 'time' | 'title' | 'leg' | 'location' | 'confirmation' | 'cost'
  const [sortDir, setSortDir] = useState('asc'); // 'asc' | 'desc'

  const [editMode, setEditMode] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [saveNotice, setSaveNotice] = useState('');

  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState('');
  const [bulkCostInput, setBulkCostInput] = useState('');

  const dateOptions = useMemo(() => buildDateOptions(vm), [vm]);

  // Quick-add spreadsheet row state
  const defaultAddDayKey = useMemo(() => {
    if (legFilter !== 'all') {
      const legDays = vm.daysByLegId.get(Number(legFilter)) || [];
      if (legDays[0]) return `day:${legDays[0].id}`;
    }
    return dateOptions[0]?.key || '';
  }, [dateOptions, vm.daysByLegId, legFilter]);

  const [addDayKey, setAddDayKey] = useState(defaultAddDayKey);
  const [addTime, setAddTime] = useState('');
  const [addType, setAddType] = useState('activity');
  const [addTitle, setAddTitle] = useState('');
  const [addLoc, setAddLoc] = useState('');
  const [addConf, setAddConf] = useState('');
  const [addCost, setAddCost] = useState('');
  const [adding, setAdding] = useState(false);
  const addDayRef = useRef(null);

  useEffect(() => {
    if (!addDayKey && defaultAddDayKey) {
      setAddDayKey(defaultAddDayKey);
      return;
    }
    // If addDayKey pointed to a virtual `date:YYYY-MM-DD` that now has a real TripDay, upgrade it seamlessly
    if (addDayKey.startsWith('date:')) {
      const iso = addDayKey.slice(5);
      const existing = (vm.days || []).find((d) => d.date === iso);
      if (existing) setAddDayKey(`day:${existing.id}`);
    }
  }, [addDayKey, defaultAddDayKey, vm.days]);

  const ensureDayId = async (key) => {
    if (!key) return null;
    if (key.startsWith('day:')) return Number(key.slice(4));
    if (key.startsWith('date:')) {
      const iso = key.slice(5);
      const existing = (vm.days || []).find((d) => d.date === iso);
      if (existing) return existing.id;
      const created = await api.json('/api/trips/days/', {
        method: 'POST',
        body: JSON.stringify({ trip_id: vm.raw.id, date: iso }),
      });
      return created.id;
    }
    return Number(key);
  };

  const defaultCurrency = (vm.raw?.currency || 'USD').toUpperCase();

  const flashNotice = (msg) => {
    setSaveNotice(msg);
    window.clearTimeout(flashNotice._t);
    flashNotice._t = window.setTimeout(() => setSaveNotice(''), 2000);
  };

  const toggleSort = (col) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  const sortArrow = (col) => {
    if (sortCol !== col) return '';
    return sortDir === 'asc' ? ' ↑' : ' ↓';
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = vm.allScheduledStops.filter((s) => {
      if (legFilter !== 'all' && String(s.leg?.id || '') !== legFilter) return false;
      if (typeFilter !== 'all' && s.stop_type !== typeFilter) return false;
      if (auditFilter === 'no_time' && s.start_time) return false;
      if (auditFilter === 'no_loc' && (s.location || '').trim()) return false;
      if (auditFilter === 'booked' && !((s.confirmation_code || '').trim() || (s.booking_url || '').trim())) {
        return false;
      }
      if (auditFilter === 'has_cost' && !(s.cost != null && Number(s.cost) > 0)) return false;

      if (!q) return true;
      return (
        (s.title || '').toLowerCase().includes(q) ||
        stopPrimaryDetail(s).toLowerCase().includes(q) ||
        (s.location || '').toLowerCase().includes(q) ||
        (s.confirmation_code || '').toLowerCase().includes(q) ||
        (s.leg?.title || '').toLowerCase().includes(q) ||
        (s.day?.date || '').includes(q)
      );
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortCol === 'title') {
        return dir * (a.title || '').localeCompare(b.title || '');
      }
      if (sortCol === 'leg') {
        return dir * (a.leg?.title || '').localeCompare(b.leg?.title || '');
      }
      if (sortCol === 'location') {
        return dir * (a.location || '').localeCompare(b.location || '');
      }
      if (sortCol === 'confirmation') {
        return dir * (a.confirmation_code || '').localeCompare(b.confirmation_code || '');
      }
      if (sortCol === 'cost') {
        const ca = a.cost != null ? Number(a.cost) : -1;
        const cb = b.cost != null ? Number(b.cost) : -1;
        return dir * (ca - cb);
      }
      // default: chronological by date + start_time + position
      const da = a.day?.date || '';
      const db = b.day?.date || '';
      if (da !== db) return dir * da.localeCompare(db);
      const ta = a.start_time || '99:99';
      const tb = b.start_time || '99:99';
      if (ta !== tb) return dir * ta.localeCompare(tb);
      return dir * ((a.position ?? 0) - (b.position ?? 0));
    });
  }, [vm.allScheduledStops, search, legFilter, typeFilter, auditFilter, sortCol, sortDir]);

  // Audit counts across all scheduled stops
  const auditCounts = useMemo(() => {
    let noTime = 0;
    let noLoc = 0;
    let booked = 0;
    let hasCost = 0;
    for (const s of vm.allScheduledStops) {
      if (!s.start_time) noTime += 1;
      if (!(s.location || '').trim()) noLoc += 1;
      if ((s.confirmation_code || '').trim() || (s.booking_url || '').trim()) booked += 1;
      if (s.cost != null && Number(s.cost) > 0) hasCost += 1;
    }
    return { noTime, noLoc, booked, hasCost };
  }, [vm.allScheduledStops]);

  // Cost rollup by currency for currently filtered rows
  const costTotals = useMemo(() => {
    const totals = new Map();
    for (const s of rows) {
      if (s.cost != null && s.cost !== '' && !Number.isNaN(Number(s.cost)) && Number(s.cost) > 0) {
        const cur = (s.currency || defaultCurrency).toUpperCase();
        totals.set(cur, (totals.get(cur) || 0) + Number(s.cost));
      }
    }
    return [...totals.entries()];
  }, [rows, defaultCurrency]);

  const visibleSelectedRows = useMemo(() => {
    return rows.filter((r) => selectedIds.has(r.id));
  }, [rows, selectedIds]);

  const visibleSelectedIds = useMemo(
    () => visibleSelectedRows.map((r) => r.id),
    [visibleSelectedRows],
  );

  const allVisibleSelected = rows.length > 0 && visibleSelectedIds.length === rows.length;

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(rows.map((r) => r.id)));
    }
  };

  const toggleRow = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Inline single-row patch
  const handlePatchStop = async (stopId, payload) => {
    if (!vm.canEdit) return;
    setSavingId(stopId);
    setBulkError('');
    try {
      await api.json(`/api/trips/stops/${stopId}/`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      await reloadTrip?.();
      flashNotice('Saved');
    } catch (err) {
      setBulkError(err.message || 'Could not save change.');
    } finally {
      setSavingId(null);
    }
  };

  const handleChangeRowDate = async (stopId, optionKey) => {
    if (!vm.canEdit) return;
    setSavingId(stopId);
    setBulkError('');
    try {
      const resolvedDayId = await ensureDayId(optionKey);
      await api.json(`/api/trips/stops/${stopId}/`, {
        method: 'PATCH',
        body: JSON.stringify({ day_id: resolvedDayId }),
      });
      await reloadTrip?.();
      flashNotice('Saved');
    } catch (err) {
      setBulkError(err.message || 'Could not change date.');
    } finally {
      setSavingId(null);
    }
  };

  // Inline spreadsheet quick-add row
  const handleQuickAdd = async (e) => {
    e?.preventDefault?.();
    if (!vm.canEdit || adding) return;
    const titleTrim = addTitle.trim();
    if (!titleTrim) return;
    setAdding(true);
    setBulkError('');
    try {
      const resolvedDayId = await ensureDayId(addDayKey);
      const payload = {
        trip_id: vm.raw.id,
        day_id: resolvedDayId,
        kind: addType || 'activity',
        text: titleTrim,
        ...(addType === 'travel' ? { travel_mode: 'flight' } : {}),
        ...(addTime ? { start_time: addTime } : {}),
        ...(addLoc.trim() ? { loc: addLoc.trim() } : {}),
        ...(addConf.trim() ? { confirmation: addConf.trim() } : {}),
        ...(addCost.trim() !== '' && !Number.isNaN(Number(addCost))
          ? { price: Number(addCost) }
          : {}),
      };
      await api.json('/api/trips/stops/', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAddTitle('');
      setAddTime('');
      setAddLoc('');
      setAddConf('');
      setAddCost('');
      await reloadTrip?.();
      flashNotice('Added item');
      requestAnimationFrame(() => addDayRef.current?.focus());
    } catch (err) {
      setBulkError(err.message || 'Could not add item.');
    } finally {
      setAdding(false);
    }
  };

  // Bulk: Move selected stops to a Day
  const handleBulkMoveToDay = async (dayKey) => {
    if (!vm.canEdit || !dayKey || visibleSelectedIds.length === 0) return;
    setBulkBusy(true);
    setBulkError('');
    try {
      const resolvedDayId = await ensureDayId(dayKey);
      await Promise.all(
        visibleSelectedIds.map((id) =>
          api.json(`/api/trips/stops/${id}/`, {
            method: 'PATCH',
            body: JSON.stringify({ day_id: resolvedDayId }),
          }),
        ),
      );
      setSelectedIds(new Set());
      await reloadTrip?.();
      flashNotice(`Moved ${visibleSelectedIds.length} item(s)`);
    } catch (err) {
      setBulkError(err.message || 'Could not move selected items.');
    } finally {
      setBulkBusy(false);
    }
  };

  // Bulk: Assign selected items' days (or leg_id if unscheduled) to a Leg
  const handleBulkAssignLeg = async (legValue) => {
    if (!vm.canEdit || !legValue || visibleSelectedRows.length === 0) return;
    const targetLegId = legValue === 'none' ? null : Number(legValue);
    setBulkBusy(true);
    setBulkError('');
    try {
      const dayIds = new Set();
      const unscheduledStopIds = [];
      for (const s of visibleSelectedRows) {
        if (s.day?.id) dayIds.add(s.day.id);
        else unscheduledStopIds.push(s.id);
      }
      await Promise.all([
        ...[...dayIds].map((dayId) =>
          api.json(`/api/trips/days/${dayId}/`, {
            method: 'PATCH',
            body: JSON.stringify({ leg_id: targetLegId }),
          }),
        ),
        ...unscheduledStopIds.map((id) =>
          api.json(`/api/trips/stops/${id}/`, {
            method: 'PATCH',
            body: JSON.stringify({ leg_id: targetLegId }),
          }),
        ),
      ]);
      setSelectedIds(new Set());
      await reloadTrip?.();
      flashNotice(`Updated leg for ${dayIds.size || unscheduledStopIds.length} day(s)`);
    } catch (err) {
      setBulkError(err.message || 'Could not assign leg.');
    } finally {
      setBulkBusy(false);
    }
  };

  // Bulk: Set Type (Activity / Food / Travel / Event)
  const handleBulkSetType = async (nextKind) => {
    if (!vm.canEdit || !nextKind || visibleSelectedRows.length === 0) return;
    setBulkBusy(true);
    setBulkError('');
    try {
      await Promise.all(
        visibleSelectedRows.map((s) =>
          api.json(`/api/trips/stops/${s.id}/`, {
            method: 'PATCH',
            body: JSON.stringify({
              kind: nextKind,
              ...(nextKind === 'travel' ? { travel_mode: s.travel_mode || 'flight' } : {}),
            }),
          }),
        ),
      );
      setSelectedIds(new Set());
      await reloadTrip?.();
      flashNotice(`Updated type on ${visibleSelectedRows.length} item(s)`);
    } catch (err) {
      setBulkError(err.message || 'Could not update type.');
    } finally {
      setBulkBusy(false);
    }
  };

  // Bulk: Set Cost
  const handleBulkSetCost = async (e) => {
    e?.preventDefault?.();
    if (!vm.canEdit || visibleSelectedIds.length === 0) return;
    const trimmed = bulkCostInput.trim();
    const num = trimmed === '' ? null : Number(trimmed);
    if (num !== null && Number.isNaN(num)) {
      setBulkError('Enter a valid number for cost.');
      return;
    }
    setBulkBusy(true);
    setBulkError('');
    try {
      await Promise.all(
        visibleSelectedIds.map((id) =>
          api.json(`/api/trips/stops/${id}/`, {
            method: 'PATCH',
            body: JSON.stringify({ price: num }),
          }),
        ),
      );
      setBulkCostInput('');
      setSelectedIds(new Set());
      await reloadTrip?.();
      flashNotice(`Updated cost on ${visibleSelectedIds.length} item(s)`);
    } catch (err) {
      setBulkError(err.message || 'Could not update cost.');
    } finally {
      setBulkBusy(false);
    }
  };

  // Bulk: Clear Time
  const handleBulkClearTime = async () => {
    if (!vm.canEdit || visibleSelectedIds.length === 0) return;
    setBulkBusy(true);
    setBulkError('');
    try {
      await Promise.all(
        visibleSelectedIds.map((id) =>
          api.json(`/api/trips/stops/${id}/`, {
            method: 'PATCH',
            body: JSON.stringify({ start_time: null }),
          }),
        ),
      );
      setSelectedIds(new Set());
      await reloadTrip?.();
      flashNotice(`Cleared time on ${visibleSelectedIds.length} item(s)`);
    } catch (err) {
      setBulkError(err.message || 'Could not clear times.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkMoveToIdeas = async () => {
    if (!vm.canEdit || visibleSelectedIds.length === 0) return;
    if (!window.confirm(`Move ${visibleSelectedIds.length} item(s) to Ideas?`)) return;
    setBulkBusy(true);
    setBulkError('');
    try {
      await Promise.all(
        visibleSelectedIds.map((id) =>
          api.json(`/api/trips/stops/${id}/`, {
            method: 'PATCH',
            body: JSON.stringify({ day_id: null }),
          }),
        ),
      );
      setSelectedIds(new Set());
      await reloadTrip?.();
    } catch (err) {
      setBulkError(err.message || 'Could not move selected items to Ideas.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!vm.canEdit || visibleSelectedIds.length === 0) return;
    if (!window.confirm(`Delete ${visibleSelectedIds.length} selected item(s)? This cannot be undone.`)) return;
    setBulkBusy(true);
    setBulkError('');
    try {
      await Promise.all(
        visibleSelectedIds.map((id) =>
          api.json(`/api/trips/stops/${id}/`, { method: 'DELETE' }),
        ),
      );
      setSelectedIds(new Set());
      await reloadTrip?.();
    } catch (err) {
      setBulkError(err.message || 'Could not delete selected items.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Date',
      'Time',
      'Duration',
      'Type',
      'Leg',
      'Title',
      'Location',
      'Confirmation',
      'Booking URL',
      'Cost',
      'Currency',
      'Notes',
    ];
    const lines = [header.map(csvEscape).join(',')];
    for (const s of rows) {
      const timeSummary = formatStopTimeSummary(s, s.day?.date, s.effectiveTz);
      const timeText = [timeSummary.primary, timeSummary.crossBadge].filter(Boolean).join(' ');
      lines.push(
        [
          s.day?.date || '',
          timeText,
          s.duration_minutes ? formatDuration(s.duration_minutes) : '',
          s.stop_type || 'activity',
          s.leg?.title || '',
          s.title || '',
          s.location || stopPrimaryDetail(s) || '',
          s.confirmation_code || '',
          s.booking_url || '',
          s.cost != null ? s.cost : '',
          s.cost != null ? (s.currency || defaultCurrency) : '',
          (s.notes || '').replace(/\s+/g, ' ').trim(),
        ]
          .map(csvEscape)
          .join(','),
      );
    }
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = (vm.raw?.title || 'trip').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip';
    a.href = url;
    a.download = `${slug}-schedule.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      {/* Top Filters + Edit Sheet Toggle + CSV Export */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search title, location, ref…"
          className="min-h-9 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none sm:w-56 sm:flex-none"
        />
        <select
          aria-label="Filter by leg"
          value={legFilter}
          onChange={(e) => setLegFilter(e.target.value)}
          className="min-h-9 rounded-lg border border-border bg-surface px-2.5 text-xs text-ink"
        >
          <option value="all">All legs</option>
          {vm.legs.map((l) => (
            <option key={l.id} value={String(l.id)}>
              {l.title}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="min-h-9 rounded-lg border border-border bg-surface px-2.5 text-xs text-ink"
        >
          <option value="all">All types</option>
          <option value="activity">Activity</option>
          <option value="food">Food</option>
          <option value="travel">Travel</option>
          <option value="event">Event</option>
        </select>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {saveNotice && (
            <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent">
              {saveNotice}
            </span>
          )}
          {vm.canEdit && (
            <>
              <button
                type="button"
                onClick={() => setInspect(`add-stay:${vm.days[0]?.id || 0}`)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-ink hover:border-accent hover:text-accent"
              >
                + Stay
              </button>
              <button
                type="button"
                onClick={() => setEditMode((v) => !v)}
                aria-pressed={editMode}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  editMode
                    ? 'border-accent bg-accent text-surface'
                    : 'border-border bg-surface text-ink hover:border-accent hover:text-accent'
                }`}
              >
                {editMode ? '✓ Done editing' : '✎ Edit sheet'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={rows.length === 0}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-ink hover:border-accent hover:text-accent disabled:opacity-40"
          >
            <span>↓ Export CSV</span>
          </button>
        </div>
      </div>

      {/* Audit Quick-Filter Chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          { id: 'all', label: `All (${vm.allScheduledStops.length})` },
          { id: 'no_time', label: `Missing time (${auditCounts.noTime})` },
          { id: 'no_loc', label: `Missing location (${auditCounts.noLoc})` },
          { id: 'booked', label: `Booked / Ref (${auditCounts.booked})` },
          { id: 'has_cost', label: `Has cost (${auditCounts.hasCost})` },
        ].map((chip) => {
          const active = auditFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setAuditFilter(chip.id)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-border bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
        {editMode && (
          <span className="ml-auto text-[11px] text-ink-muted">
            Click any cell to edit · changes save on blur or Enter
          </span>
        )}
      </div>

      {bulkError && (
        <div className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{bulkError}</div>
      )}

      {/* Bulk Update Bar when rows are selected */}
      {vm.canEdit && visibleSelectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/60 px-3 py-2 text-xs">
          <span className="font-semibold text-accent">
            {visibleSelectedIds.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {dateOptions.length > 0 && (
              <select
                aria-label="Move selected items to day"
                defaultValue=""
                disabled={bulkBusy}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) handleBulkMoveToDay(val);
                  e.target.value = '';
                }}
                className="h-8 rounded-md border border-border bg-surface px-2 text-xs font-medium text-ink"
              >
                <option value="">Move to Day…</option>
                {dateOptions.map((opt) => {
                  const leg = opt.legId ? vm.legById.get(opt.legId) : null;
                  return (
                    <option key={opt.key} value={opt.key}>
                      {opt.isNext ? `+ ${formatShortDate(opt.date)}` : formatShortDate(opt.date)}
                      {opt.title ? ` — ${opt.title}` : ''}
                      {leg ? ` (${leg.title})` : ''}
                    </option>
                  );
                })}
              </select>
            )}

            {vm.legs.length > 0 && (
              <select
                aria-label="Assign selected items to leg"
                defaultValue=""
                disabled={bulkBusy}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) handleBulkAssignLeg(val);
                  e.target.value = '';
                }}
                className="h-8 rounded-md border border-border bg-surface px-2 text-xs font-medium text-ink"
              >
                <option value="">Assign to Leg…</option>
                {vm.legs.map((l) => (
                  <option key={l.id} value={String(l.id)}>
                    {l.title}
                  </option>
                ))}
                <option value="none">Unassigned</option>
              </select>
            )}

            <select
              aria-label="Set type for selected items"
              defaultValue=""
              disabled={bulkBusy}
              onChange={(e) => {
                const val = e.target.value;
                if (val) handleBulkSetType(val);
                e.target.value = '';
              }}
              className="h-8 rounded-md border border-border bg-surface px-2 text-xs font-medium text-ink"
            >
              <option value="">Set Type…</option>
              <option value="activity">Activity</option>
              <option value="food">Food</option>
              <option value="travel">Travel</option>
              <option value="event">Event</option>
            </select>

            <form onSubmit={handleBulkSetCost} className="inline-flex items-center gap-1">
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={bulkBusy}
                value={bulkCostInput}
                onChange={(e) => setBulkCostInput(e.target.value)}
                placeholder="Set cost…"
                aria-label="Set cost for selected items"
                className="h-8 w-24 rounded-md border border-border bg-surface px-2 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={bulkBusy || bulkCostInput.trim() === ''}
                className="h-8 rounded-md border border-border bg-surface px-2 text-xs font-medium text-ink hover:border-accent hover:text-accent disabled:opacity-40"
              >
                Apply
              </button>
            </form>

            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleBulkClearTime}
              className="h-8 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:border-accent hover:text-accent disabled:opacity-50"
            >
              Clear time
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleBulkMoveToIdeas}
              className="h-8 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:border-accent hover:text-accent disabled:opacity-50"
            >
              Move to Ideas
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleBulkDelete}
              className="h-8 rounded-md border border-danger/30 bg-surface px-2.5 text-xs font-medium text-danger hover:bg-danger-soft disabled:opacity-50"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-1.5 text-xs text-ink-muted hover:text-ink"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Master Schedule Table */}
      <div className="min-w-0 max-w-full overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-surface-subtle text-[11px] uppercase tracking-wide text-ink-muted">
              {vm.canEdit && (
                <th className="w-9 px-2.5 py-2.5 text-center">
                  <input
                    type="checkbox"
                    aria-label="Select all visible rows"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    className="h-3.5 w-3.5 rounded border-border accent-accent"
                  />
                </th>
              )}
              <th className={editMode ? 'w-56 px-3 py-2.5 font-medium' : 'w-32 px-3 py-2.5 font-medium sm:w-40'}>
                <button type="button" onClick={() => toggleSort('time')} className="hover:text-ink">
                  Date &amp; Time{sortArrow('time')}
                </button>
              </th>
              <th className="px-3 py-2.5 font-medium">
                <button type="button" onClick={() => toggleSort('title')} className="hover:text-ink">
                  {editMode ? 'Type & Title' : 'Item'}
                  {sortArrow('title')}
                </button>
              </th>
              <th className="hidden w-32 px-3 py-2.5 font-medium lg:table-cell">
                <button type="button" onClick={() => toggleSort('leg')} className="hover:text-ink">
                  Leg{sortArrow('leg')}
                </button>
              </th>
              <th className="hidden w-48 px-3 py-2.5 font-medium md:table-cell">
                <button type="button" onClick={() => toggleSort('location')} className="hover:text-ink">
                  Location / Detail{sortArrow('location')}
                </button>
              </th>
              <th className="hidden w-32 px-3 py-2.5 font-medium lg:table-cell">
                <button type="button" onClick={() => toggleSort('confirmation')} className="hover:text-ink">
                  Ref / Link{sortArrow('confirmation')}
                </button>
              </th>
              <th className={editMode ? 'w-32 px-3 py-2.5 text-right font-medium' : 'hidden w-24 px-3 py-2.5 text-right font-medium sm:table-cell'}>
                <button type="button" onClick={() => toggleSort('cost')} className="hover:text-ink">
                  Cost{sortArrow('cost')}
                </button>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border">
            {rows.length === 0 && (
              <tr>
                <td colSpan={vm.canEdit ? 7 : 6} className="px-4 py-8 text-center text-ink-muted">
                  No scheduled items match the current filters.
                </td>
              </tr>
            )}
            {rows.map((stop) => {
              const param = makeInspectParam('stop', stop.id, stop.stop_type);
              const isSelected = inspectParam === param;
              const isChecked = selectedIds.has(stop.id);

              if (editMode && vm.canEdit) {
                return (
                  <EditableRow
                    key={stop.id}
                    stop={stop}
                    dateOptions={dateOptions}
                    isSelected={isSelected}
                    isChecked={isChecked}
                    onToggleCheck={toggleRow}
                    onInspect={setInspect}
                    onPatchStop={handlePatchStop}
                    onChangeRowDate={handleChangeRowDate}
                    savingId={savingId}
                  />
                );
              }

              const timeSummary = formatStopTimeSummary(stop, stop.day?.date, stop.effectiveTz);
              const detail = stopPrimaryDetail(stop);
              const commentCount = vm.commentIndex?.countsByTarget?.get(`stop:${stop.id}`) || 0;
              const attCount = (stop.attachments || []).length;
              const costLabel = formatMoney(stop.cost, stop.currency || defaultCurrency);

              return (
                <tr
                  key={stop.id}
                  onClick={() => setInspect(param)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-accent-soft'
                      : isChecked
                        ? 'bg-accent-soft/40'
                        : 'hover:bg-surface-subtle'
                  }`}
                >
                  {vm.canEdit && (
                    <td
                      className="px-2.5 py-2.5 text-center align-middle"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Select ${stop.title}`}
                        checked={isChecked}
                        onChange={() => toggleRow(stop.id)}
                        className="h-3.5 w-3.5 rounded border-border accent-accent"
                      />
                    </td>
                  )}

                  {/* Date & Time */}
                  <td className="px-3 py-2.5 align-middle">
                    <div className="whitespace-nowrap font-medium text-ink">
                      {formatShortDate(stop.day?.date)} ·{' '}
                      <span className={stop.start_time ? '' : 'text-ink-muted'}>
                        {timeSummary.primary}
                      </span>
                    </div>
                    {timeSummary.crossBadge && (
                      <div className="truncate text-[11px] font-medium text-accent">
                        {timeSummary.crossBadge}
                      </div>
                    )}
                    {stop.duration_minutes > 0 && !timeSummary.crossBadge && (
                      <div className="text-[11px] text-ink-muted">
                        {formatDuration(stop.duration_minutes)}
                      </div>
                    )}
                  </td>

                  {/* Item Title + Type Badge + Counts */}
                  <td className="max-w-[220px] px-3 py-2.5 align-middle sm:max-w-[280px]">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border text-[10px] ${typeBadgeCls(
                          stop.stop_type,
                        )}`}
                        title={stop.stop_type}
                      >
                        {typeIcon(stop.stop_type)}
                      </span>
                      <span className="truncate font-medium text-ink">{stop.title}</span>
                      {(commentCount > 0 || attCount > 0) && (
                        <span className="ml-1 hidden shrink-0 items-center gap-1 text-[11px] text-ink-muted sm:inline-flex">
                          {commentCount > 0 && <span>💬{commentCount}</span>}
                          {attCount > 0 && <span>📎{attCount}</span>}
                        </span>
                      )}
                    </div>
                    {/* Mobile-only compact metadata */}
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted md:hidden">
                      {detail && <span className="truncate">{detail}</span>}
                      {costLabel && <span className="font-medium text-ink sm:hidden">{costLabel}</span>}
                    </div>
                  </td>

                  {/* Leg */}
                  <td className="hidden max-w-[140px] px-3 py-2.5 align-middle text-ink-muted lg:table-cell">
                    <span className="block truncate">{stop.leg?.title || '—'}</span>
                  </td>

                  {/* Location / Detail */}
                  <td className="hidden max-w-[220px] px-3 py-2.5 align-middle text-ink-muted md:table-cell">
                    <span className="block truncate">{detail || '—'}</span>
                  </td>

                  {/* Confirmation / Booking Link */}
                  <td className="hidden max-w-[140px] px-3 py-2.5 align-middle lg:table-cell">
                    <div className="flex items-center gap-1.5">
                      {stop.confirmation_code ? (
                        <span className="truncate rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px] text-ink">
                          {stop.confirmation_code}
                        </span>
                      ) : !stop.booking_url ? (
                        <span className="text-ink-muted">—</span>
                      ) : null}
                      {stop.booking_url && (
                        <a
                          href={stop.booking_url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="shrink-0 text-[11px] font-medium text-accent hover:underline"
                          title={stop.booking_url}
                        >
                          Link ↗
                        </a>
                      )}
                    </div>
                  </td>

                  {/* Cost */}
                  <td className="hidden whitespace-nowrap px-3 py-2.5 text-right align-middle font-medium tabular-nums text-ink sm:table-cell">
                    {costLabel || <span className="font-normal text-ink-muted">—</span>}
                  </td>
                </tr>
              );
            })}

            {/* Spreadsheet Quick-Add Row */}
            {vm.canEdit && (
              <tr className="bg-surface-subtle/40">
                <td className="px-2.5 py-2 text-center align-middle text-ink-muted">+</td>
                <td className="px-2 py-2 align-middle">
                  <div className="flex items-center gap-1">
                    <select
                      ref={addDayRef}
                      aria-label="New item day"
                      value={addDayKey}
                      onChange={(e) => setAddDayKey(e.target.value)}
                      className="w-28 rounded-md border border-border bg-surface px-1.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                    >
                      {dateOptions.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.isNext ? `+ ${formatShortDate(opt.date)}` : formatShortDate(opt.date)}
                        </option>
                      ))}
                      <option value="">Ideas</option>
                    </select>
                    <input
                      type="time"
                      aria-label="New item start time"
                      value={addTime}
                      onChange={(e) => setAddTime(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleQuickAdd(e)}
                      className="w-24 rounded-md border border-border bg-surface px-1.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                </td>
                <td className="px-2 py-2 align-middle">
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="New item type"
                      value={addType}
                      onChange={(e) => setAddType(e.target.value)}
                      className="w-22 shrink-0 rounded-md border border-border bg-surface px-1.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                    >
                      <option value="activity">Activity</option>
                      <option value="food">Food</option>
                      <option value="travel">Travel</option>
                      <option value="event">Event</option>
                    </select>
                    <input
                      type="text"
                      aria-label="New item title"
                      value={addTitle}
                      onChange={(e) => setAddTitle(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleQuickAdd(e)}
                      placeholder="Quick add item… (press Enter)"
                      className={ADD_INPUT_CLS}
                    />
                  </div>
                </td>
                <td className="hidden px-2.5 py-2 align-middle text-[11px] text-ink-muted lg:table-cell">
                  {(() => {
                    const opt = dateOptions.find((o) => o.key === addDayKey);
                    const leg = opt?.legId ? vm.legById.get(opt.legId) : null;
                    return leg ? leg.title : '—';
                  })()}
                </td>
                <td className="hidden px-2 py-2 align-middle md:table-cell">
                  <input
                    type="text"
                    aria-label="New item location"
                    value={addLoc}
                    onChange={(e) => setAddLoc(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleQuickAdd(e)}
                    placeholder="Location"
                    className={ADD_INPUT_CLS}
                  />
                </td>
                <td className="hidden px-2 py-2 align-middle lg:table-cell">
                  <input
                    type="text"
                    aria-label="New item confirmation"
                    value={addConf}
                    onChange={(e) => setAddConf(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleQuickAdd(e)}
                    placeholder="Conf #"
                    className={`${ADD_INPUT_CLS} font-mono`}
                  />
                </td>
                <td className="px-2 py-2 text-right align-middle">
                  <div className="flex items-center justify-end gap-1.5">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      aria-label="New item cost"
                      value={addCost}
                      onChange={(e) => setAddCost(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleQuickAdd(e)}
                      placeholder="Cost"
                      className="w-18 rounded-md border border-border bg-surface px-1.5 py-1.5 text-right text-xs tabular-nums text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleQuickAdd}
                      disabled={adding || !addTitle.trim()}
                      className="h-7 shrink-0 rounded-md bg-accent px-2.5 text-xs font-medium text-surface hover:opacity-95 disabled:opacity-40"
                    >
                      {adding ? '…' : '+ Add'}
                    </button>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Summary Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-subtle/60 px-3.5 py-2 text-xs text-ink-muted">
          <span>
            Showing <strong className="font-semibold text-ink">{rows.length}</strong> of{' '}
            {vm.allScheduledStops.length} scheduled items
          </span>
          {costTotals.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 font-medium text-ink">
              <span className="text-ink-muted">Filtered total:</span>
              {costTotals.map(([cur, sum]) => (
                <span key={cur} className="tabular-nums">
                  {formatMoney(sum, cur)}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
