import React, { useMemo, useState } from 'react';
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
  return '●';
}

function typeBadgeCls(stopType) {
  if (stopType === 'travel') return 'bg-sky-50 text-sky-700 border-sky-200';
  if (stopType === 'event') return 'bg-amber-50 text-amber-700 border-amber-200';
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

export default function TripTableView() {
  const { vm, inspectParam, setInspect, reload } = useOutletContext();

  const [search, setSearch] = useState('');
  const [legFilter, setLegFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [auditFilter, setAuditFilter] = useState('all'); // 'all' | 'no_time' | 'no_loc' | 'booked' | 'has_cost'
  const [sortCol, setSortCol] = useState('time'); // 'time' | 'title' | 'leg' | 'location' | 'confirmation' | 'cost'
  const [sortDir, setSortDir] = useState('asc'); // 'asc' | 'desc'

  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState('');

  const defaultCurrency = (vm.raw?.currency || 'USD').toUpperCase();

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

  const visibleSelectedIds = useMemo(() => {
    const rowIdSet = new Set(rows.map((r) => r.id));
    return [...selectedIds].filter((id) => rowIdSet.has(id));
  }, [rows, selectedIds]);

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

  const handleBulkMoveToDay = async (dayId) => {
    if (!vm.canEdit || !dayId || visibleSelectedIds.length === 0) return;
    setBulkBusy(true);
    setBulkError('');
    try {
      await Promise.all(
        visibleSelectedIds.map((id) =>
          api.json(`/api/trips/stops/${id}/`, {
            method: 'PATCH',
            body: JSON.stringify({ day_id: Number(dayId) }),
          }),
        ),
      );
      setSelectedIds(new Set());
      await reload?.();
    } catch (err) {
      setBulkError(err.message || 'Could not move selected items.');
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
      await reload?.();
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
      await reload?.();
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
      {/* Top Filters + CSV Export */}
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

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={rows.length === 0}
          className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-ink hover:border-accent hover:text-accent disabled:opacity-40"
        >
          <span>↓ Export CSV</span>
        </button>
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
      </div>

      {bulkError && (
        <div className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{bulkError}</div>
      )}

      {/* Bulk Action Bar when rows are selected */}
      {vm.canEdit && visibleSelectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/60 px-3 py-2 text-xs">
          <span className="font-semibold text-accent">
            {visibleSelectedIds.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {vm.days.length > 0 && (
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
                {vm.days.map((d) => (
                  <option key={d.id} value={d.id}>
                    {formatShortDate(d.date)}
                    {d.title ? ` — ${d.title}` : ''}
                  </option>
                ))}
              </select>
            )}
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
              <th className="w-32 px-3 py-2.5 font-medium sm:w-40">
                <button type="button" onClick={() => toggleSort('time')} className="hover:text-ink">
                  Date & Time{sortArrow('time')}
                </button>
              </th>
              <th className="px-3 py-2.5 font-medium">
                <button type="button" onClick={() => toggleSort('title')} className="hover:text-ink">
                  Item{sortArrow('title')}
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
              <th className="hidden w-24 px-3 py-2.5 text-right font-medium sm:table-cell">
                <button type="button" onClick={() => toggleSort('cost')} className="hover:text-ink">
                  Cost{sortArrow('cost')}
                </button>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border">
            {rows.length === 0 && (
              <tr>
                <td colSpan={vm.canEdit ? 7 : 6} className="px-4 py-10 text-center text-ink-muted">
                  No scheduled items match the current filters.
                </td>
              </tr>
            )}
            {rows.map((stop) => {
              const param = makeInspectParam('stop', stop.id, stop.stop_type);
              const isSelected = inspectParam === param;
              const isChecked = selectedIds.has(stop.id);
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
