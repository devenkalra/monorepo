import React, { useEffect, useMemo, useRef, useState } from 'react';
import { classifyAttachment, MediaTypeIcon } from '../components/inspector/MediaAttachmentBrowser';
import InlineDocumentEmbed from './InlineDocumentEmbed';
import {
  formatDayHeading,
  formatDuration,
  formatRange,
  formatShortDate,
  formatStopTimeSummary,
  makeInspectParam,
  STOP_TYPE_LABELS,
  stopPrimaryDetail,
  zoneLabel,
  zoneShortAbbr,
} from './tripModel';

const DEFAULT_CONFIG = {
  preset: 'full', // 'summary' | 'legs' | 'full'
  showOverview: true,
  showDays: true,
  showBookings: true,
  showExpenses: true,
  showTodos: true,
  showIdeas: false,
  showDocsAppendix: false,
  // Item details
  showNotes: true,
  showConfirmations: true,
  showCosts: true,
  showStays: true,
  includeDoneTodos: false,
  // Media & Docs
  showPhotos: true,
  maxPhotos: 2, // 1 | 2 | 3 | 0 (all)
  photoSize: 'md', // 'sm' | 'md' | 'lg'
  showDocsInline: true,
  docEmbedMode: 'embed', // 'embed' | 'links'
  maxPdfPages: 0, // 0 (all) | 2 | 5
  // Layout & print
  density: 'comfortable', // 'comfortable' | 'compact'
  pageBreakLegs: false,
};

function loadConfig(tripId) {
  try {
    const raw = localStorage.getItem(`trip_report_cfg_${tripId}`);
    if (!raw) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function saveConfig(tripId, cfg) {
  try {
    localStorage.setItem(`trip_report_cfg_${tripId}`, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

function formatMoney(amount, currency = 'USD') {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '';
  const code = (currency || 'USD').toUpperCase();
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: num % 1 === 0 ? 0 : 2,
    }).format(num);
  } catch {
    return `${code} ${num.toFixed(2)}`;
  }
}

function addCurrency(map, amount, currency) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num === 0) return;
  const code = (currency || 'USD').toUpperCase();
  map.set(code, (map.get(code) || 0) + num);
}

function formatCurrencyMap(map) {
  if (!map || map.size === 0) return '—';
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, total]) => formatMoney(total, code))
    .join(' + ');
}

function splitAttachments(attachments) {
  const photos = [];
  const docs = [];
  for (const att of attachments || []) {
    const info = classifyAttachment(att);
    if (info.isImage && info.href) {
      photos.push({ att, info });
    } else {
      docs.push({ att, info });
    }
  }
  return { photos, docs };
}

const TYPE_PILL = {
  travel: 'border-sky-200 bg-sky-50 text-sky-800',
  activity: 'border-teal-200 bg-teal-50 text-teal-800',
  event: 'border-violet-200 bg-violet-50 text-violet-800',
  food: 'border-amber-200 bg-amber-50 text-amber-800',
};

const BOOKING_PILL = {
  confirmed: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  booked: 'border-amber-200 bg-amber-50 text-amber-700',
  to_book: 'border-rose-200 bg-rose-50 text-rose-700',
  tobook: 'border-rose-200 bg-rose-50 text-rose-700',
};

const BOOKING_LABEL = {
  confirmed: 'Confirmed',
  booked: 'Booked',
  to_book: 'To book',
  tobook: 'To book',
};

const DOC_PILL_TONE = {
  document: 'border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100/70',
  location: 'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100/70',
  url: 'border-sky-200 bg-sky-50/70 text-sky-900 hover:bg-sky-100/70',
};

const PHOTO_SIZE_CLASS = {
  sm: 'h-16 w-24',
  md: 'h-24 w-36',
  lg: 'h-36 w-52',
};

function PhotoStrip({ photos, maxPhotos, photoSize }) {
  if (!photos.length) return null;
  const limit = maxPhotos > 0 ? maxPhotos : photos.length;
  const visible = photos.slice(0, limit);
  const remaining = photos.length - visible.length;
  const sizeCls = PHOTO_SIZE_CLASS[photoSize] || PHOTO_SIZE_CLASS.md;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {visible.map(({ att, info }) => (
        <a
          key={att.id || info.href}
          href={info.href}
          target="_blank"
          rel="noopener noreferrer"
          className="group relative block overflow-hidden rounded-lg border border-border bg-surface-subtle"
        >
          <img
            src={info.href}
            alt={att.title || 'Photo'}
            loading="lazy"
            className={`${sizeCls} object-cover transition-transform duration-200 group-hover:scale-105`}
          />
        </a>
      ))}
      {remaining > 0 && (
        <span className="rounded-md border border-border bg-surface-subtle px-2 py-1 text-[11px] font-medium text-ink-muted">
          +{remaining} more
        </span>
      )}
    </div>
  );
}

function InlineDocsStrip({ docs, docEmbedMode = 'embed', maxPdfPages = 0 }) {
  if (!docs.length) return null;
  const embedDocs = docEmbedMode === 'embed' ? docs.filter(({ info }) => info.isDocument) : [];
  const pillDocs = docEmbedMode === 'embed' ? docs.filter(({ info }) => !info.isDocument) : docs;

  return (
    <>
      {pillDocs.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {pillDocs.map(({ att, info }) => {
            const tone = DOC_PILL_TONE[info.typeKey] || DOC_PILL_TONE.document;
            const label = att.title || att.address || info.href || info.typeLabel;
            const content = (
              <>
                <MediaTypeIcon typeKey={info.typeKey} className="h-3.5 w-3.5 shrink-0" />
                <span className="max-w-[220px] truncate">{label}</span>
              </>
            );
            if (info.href) {
              return (
                <a
                  key={att.id || `${info.typeKey}-${label}`}
                  href={info.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${tone}`}
                >
                  {content}
                </a>
              );
            }
            return (
              <span
                key={att.id || `${info.typeKey}-${label}`}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${tone}`}
              >
                {content}
              </span>
            );
          })}
        </div>
      )}
      {embedDocs.length > 0 && (
        <div className="space-y-2">
          {embedDocs.map(({ att, info }) => (
            <InlineDocumentEmbed
              key={att.id || info.href || att.title}
              att={att}
              href={info.href}
              maxPdfPages={maxPdfPages}
            />
          ))}
        </div>
      )}
    </>
  );
}

export default function TripReportView({ vm, onInspect }) {
  const [cfg, setCfg] = useState(() => loadConfig(vm.raw.id));
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const sheetRef = useRef(null);

  useEffect(() => {
    setCfg(loadConfig(vm.raw.id));
  }, [vm.raw.id]);

  const updateCfg = (patch) => {
    setCfg((prev) => {
      const next = { ...prev, ...patch };
      saveConfig(vm.raw.id, next);
      return next;
    });
  };

  const resetCfg = () => {
    setCfg(DEFAULT_CONFIG);
    saveConfig(vm.raw.id, DEFAULT_CONFIG);
  };

  // Build ordered leg sections (including unassigned days if any)
  const legSections = useMemo(() => {
    const list = vm.legs.map((leg, idx) => ({
      key: `leg-${leg.id}`,
      index: idx + 1,
      leg,
      days: vm.daysByLegId.get(leg.id) || [],
    }));
    if (vm.unassignedDays.length > 0) {
      list.push({
        key: 'leg-unassigned',
        index: null,
        leg: null,
        days: vm.unassignedDays,
      });
    }
    return list;
  }, [vm]);

  // Day number lookup (1-based across the whole trip)
  const dayNumberById = useMemo(() => {
    const map = new Map();
    vm.days.forEach((d, idx) => map.set(d.id, idx + 1));
    return map;
  }, [vm.days]);

  // Aggregated budget & expenses
  const budget = useMemo(() => {
    const total = new Map();
    const byCategory = {
      stays: new Map(),
      travel: new Map(),
      food: new Map(),
      activities: new Map(),
      events: new Map(),
    };
    const byLeg = new Map(); // legKey -> { label, totals: Map }

    const addLegCost = (legKey, label, amount, currency) => {
      const num = Number(amount);
      if (!Number.isFinite(num) || num === 0) return;
      if (!byLeg.has(legKey)) byLeg.set(legKey, { label, totals: new Map() });
      addCurrency(byLeg.get(legKey).totals, num, currency);
    };

    for (const s of vm.allScheduledStops) {
      const amt = s.cost ?? s.price;
      const cur = s.currency || 'USD';
      addCurrency(total, amt, cur);
      if (s.stop_type === 'travel') addCurrency(byCategory.travel, amt, cur);
      else if (s.stop_type === 'event') addCurrency(byCategory.events, amt, cur);
      else if (s.stop_type === 'food') addCurrency(byCategory.food, amt, cur);
      else addCurrency(byCategory.activities, amt, cur);

      const legKey = s.leg ? `leg-${s.leg.id}` : 'leg-unassigned';
      const legLabel = s.leg ? s.leg.title : 'Unassigned';
      addLegCost(legKey, legLabel, amt, cur);
    }

    for (const l of vm.lodgings) {
      const amt = l.cost ?? l.price;
      const cur = l.currency || 'USD';
      addCurrency(total, amt, cur);
      addCurrency(byCategory.stays, amt, cur);

      const firstDayId = l.assigned_day_ids?.[0];
      const day = firstDayId ? vm.dayById.get(firstDayId) : null;
      const leg = day?.leg_id ? vm.legById.get(day.leg_id) : null;
      const legKey = leg ? `leg-${leg.id}` : 'leg-unassigned';
      const legLabel = leg ? leg.title : 'Unassigned';
      addLegCost(legKey, legLabel, amt, cur);
    }

    return { total, byCategory, byLeg: [...byLeg.values()] };
  }, [vm]);

  // Key bookings & confirmations cheat sheet
  const bookings = useMemo(() => {
    const rows = [];
    for (const l of vm.lodgings) {
      const dayDates = (l.assigned_day_ids || [])
        .map((id) => vm.dayById.get(id)?.date)
        .filter(Boolean)
        .sort();
      const range =
        dayDates.length > 1
          ? `${formatShortDate(dayDates[0])} – ${formatShortDate(dayDates[dayDates.length - 1])}`
          : dayDates[0]
            ? formatShortDate(dayDates[0])
            : '—';
      rows.push({
        key: `lodging-${l.id}`,
        sortDate: dayDates[0] || '9999-99-99',
        dateLabel: range,
        kind: 'Stay',
        tone: 'border-teal-200 bg-teal-50 text-teal-800',
        title: l.name || 'Lodging',
        detail: l.address || '',
        confirmation: l.confirmation_code || '',
        status: l.booking_status || '',
        url: l.booking_url || '',
        cost: l.cost,
        currency: l.currency || 'USD',
        inspect: makeInspectParam('lodging', l.id),
      });
    }
    for (const s of vm.allScheduledStops) {
      const hasBookingInfo =
        s.confirmation_code ||
        s.booking_url ||
        s.stop_type === 'travel' ||
        (s.booking_status && s.booking_status !== 'no_booking' && s.booking_status !== 'none');
      if (!hasBookingInfo) continue;
      rows.push({
        key: `stop-${s.id}`,
        sortDate: `${s.day?.date || '9999-99-99'} ${s.start_time || '99:99'}`,
        dateLabel: s.day?.date ? formatShortDate(s.day.date) : '—',
        kind: STOP_TYPE_LABELS[s.stop_type] || 'Item',
        tone: TYPE_PILL[s.stop_type] || TYPE_PILL.activity,
        title: s.title,
        detail: stopPrimaryDetail(s),
        confirmation: s.confirmation_code || '',
        status: s.booking_status || '',
        url: s.booking_url || '',
        cost: s.cost,
        currency: s.currency || 'USD',
        inspect: makeInspectParam('stop', s.id, s.stop_type),
      });
    }
    return rows.sort((a, b) => a.sortDate.localeCompare(b.sortDate));
  }, [vm]);

  // To-dos grouped by category
  const todoGroups = useMemo(() => {
    const filtered = (vm.todos || []).filter((t) => cfg.includeDoneTodos || !t.done);
    const map = new Map();
    for (const t of filtered) {
      const cat = (t.category || '').trim() || 'General';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(t);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [vm.todos, cfg.includeDoneTodos]);

  const openTodosCount = useMemo(
    () => (vm.todos || []).filter((t) => !t.done).length,
    [vm.todos],
  );

  // Documents appendix (non-image attachments across trip)
  const appendixDocs = useMemo(() => {
    return (vm.documents || [])
      .map((att) => ({ att, info: classifyAttachment(att) }))
      .filter(({ info }) => !info.isImage);
  }, [vm.documents]);

  const handlePrint = () => {
    const prevTitle = document.title;
    const tripTitle = (vm.raw.title || 'Trip').trim();
    document.title = tripTitle;
    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      document.title = prevTitle;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore, { once: true });
    window.print();
    setTimeout(restore, 1000);
  };

  const handleExportHtml = () => {
    const node = sheetRef.current;
    if (!node) return;
    const title = (vm.raw.title || 'Trip').trim();
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${title.replace(/</g, '&lt;')}</title>
<style>
  body { font-family: "Figtree", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #18181b; background: #fff; margin: 0; padding: 24px; line-height: 1.5; }
  .report-wrap { max-width: 960px; margin: 0 auto; }
  img { max-width: 100%; border-radius: 8px; }
  a { color: #0f766e; text-decoration: none; }
  a:hover { text-decoration: underline; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border-bottom: 1px solid #e4e4e7; padding: 8px 10px; text-align: left; font-size: 13px; vertical-align: top; }
  th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #71717a; background: #f6f6f7; }
</style>
</head>
<body>
<div class="report-wrap">${node.innerHTML}</div>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[<>:"/\\|?*]+/g, '_')}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const compact = cfg.density === 'compact';
  const showDailyDetail = cfg.preset === 'full' && cfg.showDays;
  const showLegSummary = cfg.preset === 'summary' || cfg.preset === 'legs';

  return (
    <div className="space-y-4">
      {/* Toolbar (hidden on print) */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'summary', label: 'Trip Summary' },
            { id: 'legs', label: 'Leg Breakdown' },
            { id: 'full', label: 'Full Daily Dossier' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateCfg({ preset: opt.id })}
              className={`min-h-9 rounded-full px-3.5 text-xs font-medium transition-colors ${
                cfg.preset === opt.id
                  ? 'bg-accent text-surface shadow-xs'
                  : 'border border-border bg-surface text-ink hover:bg-surface-subtle'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCustomizeOpen((v) => !v)}
            aria-expanded={customizeOpen}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors ${
              customizeOpen
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border bg-surface text-ink hover:bg-surface-subtle'
            }`}
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-3.5 w-3.5">
              <path d="M4 6h12M4 10h12M4 14h12" strokeLinecap="round" />
              <circle cx="7" cy="6" r="1.5" fill="currentColor" />
              <circle cx="13" cy="10" r="1.5" fill="currentColor" />
              <circle cx="9" cy="14" r="1.5" fill="currentColor" />
            </svg>
            Customize
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className={`h-3.5 w-3.5 transition-transform ${customizeOpen ? 'rotate-180' : ''}`}
            >
              <path d="M5 7.5L10 12.5L15 7.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            onClick={handleExportHtml}
            className="min-h-9 rounded-full border border-border bg-surface px-3.5 text-xs font-medium text-ink hover:border-accent"
          >
            Export HTML
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-xs font-medium text-surface shadow-xs hover:brightness-95"
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-3.5 w-3.5">
              <path d="M6 7V3h8v4M6 14H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-2" strokeLinejoin="round" />
              <rect x="6" y="11" width="8" height="6" rx="0.5" />
            </svg>
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Customization Panel (hidden on print) */}
      {customizeOpen && (
        <div className="print:hidden rounded-xl border border-border bg-surface-subtle/60 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Report Customization
            </h3>
            <button
              type="button"
              onClick={resetCfg}
              className="text-xs font-medium text-ink-muted hover:text-accent"
            >
              Reset defaults
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Group 1: Sections */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Sections</p>
              {[
                ['showOverview', 'Overview & KPI stats'],
                ...(cfg.preset === 'full' ? [['showDays', 'Day-by-day itinerary']] : []),
                ['showBookings', 'Bookings & confirmations'],
                ['showExpenses', 'Budget & expenses'],
                ['showTodos', 'To-dos & packing'],
                ['showIdeas', 'Unscheduled ideas'],
                ['showDocsAppendix', 'Documents appendix'],
              ].map(([key, label]) => (
                <label key={key} className="flex cursor-pointer items-center gap-2 text-xs text-ink">
                  <input
                    type="checkbox"
                    checked={Boolean(cfg[key])}
                    onChange={(e) => updateCfg({ [key]: e.target.checked })}
                    className="h-3.5 w-3.5 rounded border-border accent-accent"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            {/* Group 2: Item Details */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Item Details</p>
              {[
                ['showNotes', 'Notes & descriptions'],
                ['showConfirmations', 'Confirmation codes & links'],
                ['showCosts', 'Item & stay costs'],
                ['showStays', 'Overnight stays per day'],
                ['includeDoneTodos', 'Include completed to-dos'],
              ].map(([key, label]) => (
                <label key={key} className="flex cursor-pointer items-center gap-2 text-xs text-ink">
                  <input
                    type="checkbox"
                    checked={Boolean(cfg[key])}
                    onChange={(e) => updateCfg({ [key]: e.target.checked })}
                    className="h-3.5 w-3.5 rounded border-border accent-accent"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            {/* Group 3: Photos & Inline Docs */}
            <div className="space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Media &amp; Docs</p>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={cfg.showPhotos}
                  onChange={(e) => updateCfg({ showPhotos: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-border accent-accent"
                />
                <span>Include photos inline</span>
              </label>

              {cfg.showPhotos && (
                <div className="space-y-2 pl-5">
                  <div>
                    <span className="mb-1 block text-[11px] text-ink-muted">Max photos per item</span>
                    <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
                      {[
                        { val: 1, label: '1' },
                        { val: 2, label: '2' },
                        { val: 3, label: '3' },
                        { val: 0, label: 'All' },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => updateCfg({ maxPhotos: opt.val })}
                          className={`rounded-md px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                            cfg.maxPhotos === opt.val
                              ? 'bg-accent text-surface'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="mb-1 block text-[11px] text-ink-muted">Photo size</span>
                    <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
                      {[
                        { val: 'sm', label: 'Small' },
                        { val: 'md', label: 'Medium' },
                        { val: 'lg', label: 'Large' },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => updateCfg({ photoSize: opt.val })}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            cfg.photoSize === opt.val
                              ? 'bg-accent text-surface'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <label className="flex cursor-pointer items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={cfg.showDocsInline}
                  onChange={(e) => updateCfg({ showDocsInline: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-border accent-accent"
                />
                <span>Include documents &amp; links inline</span>
              </label>

              <div className="space-y-2 border-t border-border/60 pt-2">
                <div>
                  <span className="mb-1 block text-[11px] font-medium text-ink-muted">
                    Document format <span className="font-normal">(inline &amp; appendix)</span>
                  </span>
                  <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
                    {[
                      { val: 'embed', label: 'Full content' },
                      { val: 'links', label: 'Links only' },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => updateCfg({ docEmbedMode: opt.val })}
                        className={`rounded-md px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                          cfg.docEmbedMode === opt.val
                            ? 'bg-accent text-surface'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                {cfg.docEmbedMode === 'embed' && (
                  <div>
                    <span className="mb-1 block text-[11px] text-ink-muted">Max pages per PDF</span>
                    <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
                      {[
                        { val: 2, label: '2' },
                        { val: 5, label: '5' },
                        { val: 0, label: 'All' },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => updateCfg({ maxPdfPages: opt.val })}
                          className={`rounded-md px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                            cfg.maxPdfPages === opt.val
                              ? 'bg-accent text-surface'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Group 4: Layout & Print */}
            <div className="space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Layout &amp; Print</p>
              <div>
                <span className="mb-1 block text-[11px] text-ink-muted">Spacing density</span>
                <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
                  {[
                    { val: 'comfortable', label: 'Comfortable' },
                    { val: 'compact', label: 'Compact' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => updateCfg({ density: opt.val })}
                      className={`rounded-md px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                        cfg.density === opt.val
                          ? 'bg-accent text-surface'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={cfg.pageBreakLegs}
                  onChange={(e) => updateCfg({ pageBreakLegs: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-border accent-accent"
                />
                <span>Start each leg on a new print page</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Visual Report Sheet */}
      <article
        ref={sheetRef}
        className={`trip-report-sheet mx-auto max-w-5xl rounded-2xl border border-border bg-surface shadow-xs print:max-w-none print:rounded-none print:border-0 print:shadow-none ${
          compact ? 'px-5 py-6 sm:px-7' : 'px-6 py-8 sm:px-10 sm:py-10'
        }`}
      >
        {/* Editorial Cover Header */}
        <header className="border-b border-border pb-6">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
            <span>Travel Dossier</span>
            <span className="text-border">•</span>
            <span className="text-ink-muted">
              {cfg.preset === 'summary'
                ? 'Trip Summary'
                : cfg.preset === 'legs'
                  ? 'Leg Breakdown'
                  : 'Full Daily Itinerary'}
            </span>
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {vm.raw.title || 'Untitled Trip'}
          </h1>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-muted">
            <span className="font-medium text-ink">
              {formatRange(vm.raw.start_date, vm.raw.end_date)}
            </span>
            {vm.days.length > 0 && (
              <span>
                {vm.days.length} {vm.days.length === 1 ? 'day' : 'days'}
              </span>
            )}
            {vm.tripTimezones.length > 0 && (
              <span>
                {vm.tripTimezones.length === 1
                  ? zoneLabel(vm.tripTimezones[0])
                  : `${vm.tripTimezones.length} timezones (${vm.tripTimezones
                      .map((tz) => zoneShortAbbr(tz))
                      .filter(Boolean)
                      .join(' → ')})`}
              </span>
            )}
          </div>

          {cfg.showOverview && vm.raw.description && (
            <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-ink-muted">
              {vm.raw.description}
            </p>
          )}

          {/* KPI Strip */}
          {cfg.showOverview && (
            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: 'Legs', value: vm.legs.length },
                { label: 'Days', value: vm.days.length },
                { label: 'Scheduled', value: vm.allScheduledStops.length },
                { label: 'Stays', value: vm.lodgings.length },
                { label: 'Open To-Dos', value: openTodosCount },
                ...(cfg.showCosts
                  ? [{ label: 'Est. Total', value: formatCurrencyMap(budget.total), accent: true }]
                  : []),
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-border bg-surface-subtle/50 px-3.5 py-2.5"
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    {stat.label}
                  </div>
                  <div
                    className={`mt-0.5 truncate text-base font-bold ${
                      stat.accent ? 'text-accent' : 'text-ink'
                    }`}
                  >
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          )}
        </header>

        <div className={compact ? 'mt-6 space-y-6' : 'mt-8 space-y-9'}>
          {/* Route / Leg Overview Table (for Summary & Leg Breakdown) */}
          {showLegSummary && legSections.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-ink-muted">
                Route Overview
              </h2>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-border bg-surface-subtle/70 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                      <th className="px-3.5 py-2.5">Leg</th>
                      <th className="px-3.5 py-2.5">Dates</th>
                      <th className="px-3.5 py-2.5 text-right">Days</th>
                      <th className="px-3.5 py-2.5 text-right">Items</th>
                      <th className="px-3.5 py-2.5 text-right">Stays</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {legSections.map(({ key, index, leg, days }) => {
                      const first = days[0]?.date;
                      const last = days[days.length - 1]?.date;
                      const range =
                        first && last
                          ? first === last
                            ? formatShortDate(first)
                            : `${formatShortDate(first)} – ${formatShortDate(last)}`
                          : '—';
                      const itemCount = days.reduce((n, d) => n + (d.stops || []).length, 0);
                      const stayIds = new Set();
                      for (const d of days) {
                        for (const s of vm.lodgingsByDayId.get(d.id) || []) stayIds.add(s.id);
                      }
                      return (
                        <tr key={key} className="bg-surface">
                          <td className="px-3.5 py-2.5">
                            <div className="font-semibold text-ink">
                              {index ? `Leg ${index}: ` : ''}
                              {leg ? leg.title : 'Unassigned'}
                            </div>
                            {leg?.destination && (
                              <div className="text-[11px] text-ink-muted">{leg.destination}</div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-ink-muted">{range}</td>
                          <td className="px-3.5 py-2.5 text-right font-medium text-ink">{days.length}</td>
                          <td className="px-3.5 py-2.5 text-right font-medium text-ink">{itemCount}</td>
                          <td className="px-3.5 py-2.5 text-right font-medium text-ink">{stayIds.size}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Per-leg compact day highlights table in Leg Breakdown preset */}
              {cfg.preset === 'legs' && (
                <div className="space-y-5 pt-2">
                  {legSections.map(({ key, index, leg, days }, sIdx) => (
                    <div
                      key={key}
                      className={`rounded-xl border border-border bg-surface overflow-hidden ${
                        cfg.pageBreakLegs && sIdx > 0 ? 'print:break-before-page' : ''
                      }`}
                    >
                      <div className="border-b border-border bg-accent-soft/60 px-4 py-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="text-sm font-bold text-ink">
                            {index ? `Leg ${index} · ` : ''}
                            {leg ? leg.title : 'Unassigned Days'}
                          </h3>
                          {leg?.destination && (
                            <span className="text-xs font-medium text-accent">{leg.destination}</span>
                          )}
                        </div>
                        {cfg.showNotes && leg?.notes && (
                          <p className="mt-1 whitespace-pre-line text-xs text-ink-muted">{leg.notes}</p>
                        )}
                      </div>
                      {days.length === 0 ? (
                        <p className="px-4 py-3 text-xs italic text-ink-muted">No days assigned.</p>
                      ) : (
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-border bg-surface-subtle/50 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                              <th className="w-40 px-4 py-2">Day</th>
                              <th className="px-4 py-2">Highlights</th>
                              {cfg.showStays && <th className="w-48 px-4 py-2">Overnight</th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {days.map((day) => {
                              const stays = vm.lodgingsByDayId.get(day.id) || [];
                              return (
                                <tr key={day.id}>
                                  <td className="px-4 py-2.5 align-top">
                                    <div className="font-semibold text-ink">
                                      Day {dayNumberById.get(day.id)} · {formatDayHeading(day.date)}
                                    </div>
                                    {day.title && (
                                      <div className="text-[11px] text-ink-muted">{day.title}</div>
                                    )}
                                  </td>
                                  <td className="px-4 py-2.5 align-top">
                                    {(day.stops || []).length === 0 ? (
                                      <span className="italic text-ink-muted">Open day</span>
                                    ) : (
                                      <ul className="space-y-1">
                                        {day.stops.map((s) => (
                                          <li key={s.id} className="flex items-baseline gap-1.5">
                                            <span
                                              className={`mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                                                s.stop_type === 'travel'
                                                  ? 'bg-sky-500'
                                                  : s.stop_type === 'event'
                                                    ? 'bg-violet-500'
                                                    : s.stop_type === 'food'
                                                      ? 'bg-amber-500'
                                                      : 'bg-teal-600'
                                              }`}
                                            />
                                            <span className="font-medium text-ink">{s.title}</span>
                                            {s.start_time && (
                                              <span className="text-[11px] text-ink-muted">
                                                ({formatStopTimeSummary(s, day.date, vm.zones.dayZone.get(day.id)).primary})
                                              </span>
                                            )}
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </td>
                                  {cfg.showStays && (
                                    <td className="px-4 py-2.5 align-top text-ink-muted">
                                      {stays.length > 0 ? stays.map((l) => l.name).join(', ') : '—'}
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Full Daily Detail Timeline */}
          {showDailyDetail && (
            <section className={compact ? 'space-y-5' : 'space-y-8'}>
              {legSections.length === 0 ? (
                <p className="text-sm italic text-ink-muted">No days scheduled yet.</p>
              ) : (
                legSections.map(({ key, index, leg, days }, sIdx) => {
                  const first = days[0]?.date;
                  const last = days[days.length - 1]?.date;
                  const range =
                    first && last
                      ? first === last
                        ? formatShortDate(first)
                        : `${formatShortDate(first)} – ${formatShortDate(last)}`
                      : '';
                  return (
                    <div
                      key={key}
                      className={`${compact ? 'space-y-3' : 'space-y-4'} ${
                        cfg.pageBreakLegs && sIdx > 0 ? 'print:break-before-page' : ''
                      }`}
                    >
                      {/* Leg Banner */}
                      <div className="flex flex-wrap items-baseline justify-between gap-2 border-l-4 border-accent bg-accent-soft/60 px-4 py-2.5 rounded-r-xl">
                        <div>
                          <h2 className="text-base font-bold text-ink">
                            {index ? `Leg ${index} · ` : ''}
                            {leg ? leg.title : 'Unassigned Days'}
                          </h2>
                          {leg?.destination && (
                            <p className="text-xs font-medium text-accent">{leg.destination}</p>
                          )}
                          {cfg.showNotes && leg?.notes && (
                            <p className="mt-1 whitespace-pre-line text-xs text-ink-muted">{leg.notes}</p>
                          )}
                        </div>
                        {range && (
                          <span className="rounded-full border border-accent/20 bg-surface px-2.5 py-0.5 text-xs font-medium text-accent">
                            {range} · {days.length}d
                          </span>
                        )}
                      </div>

                      {/* Day Cards */}
                      {days.map((day) => {
                        const dayTz = vm.zones.dayZone.get(day.id) || vm.zones.defaultTz;
                        const stays = vm.lodgingsByDayId.get(day.id) || [];
                        const stops = [...(day.stops || [])].sort((a, b) => {
                          if (a.start_time && b.start_time) return String(a.start_time).localeCompare(String(b.start_time));
                          if (a.start_time) return -1;
                          if (b.start_time) return 1;
                          return (a.position ?? 0) - (b.position ?? 0);
                        });

                        return (
                          <div
                            key={day.id}
                            className="overflow-hidden rounded-xl border border-border bg-surface"
                          >
                            {/* Day Header */}
                            <div
                              className={`flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle/60 print:break-after-avoid ${
                                compact ? 'px-3.5 py-2' : 'px-4 py-2.5'
                              }`}
                            >
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span className="rounded-md bg-ink px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-surface">
                                  Day {dayNumberById.get(day.id)}
                                </span>
                                <h3 className="text-sm font-bold text-ink">
                                  {formatDayHeading(day.date)}
                                </h3>
                                {day.title && (
                                  <span className="text-sm font-medium text-ink-muted">
                                    — {day.title}
                                  </span>
                                )}
                              </div>
                              {!vm.isSingleTimezone && dayTz && (
                                <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                                  {zoneShortAbbr(dayTz, day.date)}
                                </span>
                              )}
                            </div>

                            {cfg.showNotes && day.notes && (
                              <div className="border-b border-border/60 bg-surface-subtle/20 px-4 py-2 text-xs whitespace-pre-line text-ink-muted">
                                {day.notes}
                              </div>
                            )}

                            {/* Stops Timeline */}
                            {stops.length === 0 ? (
                              <div className="px-4 py-3 text-xs italic text-ink-muted">
                                Open day — no scheduled items.
                              </div>
                            ) : (
                              <div className="divide-y divide-border/70">
                                {stops.map((stop) => {
                                  const timeInfo = formatStopTimeSummary(stop, day.date, dayTz);
                                  const dur = formatDuration(stop.duration_minutes);
                                  const detail = stopPrimaryDetail(stop);
                                  const { photos, docs } = splitAttachments(stop.attachments);
                                  const bookingStatus = (stop.booking_status || '').toLowerCase();
                                  const bookingLabel = BOOKING_LABEL[bookingStatus];

                                  const hasEmbeddedDocs =
                                    cfg.showDocsInline &&
                                    cfg.docEmbedMode === 'embed' &&
                                    docs.some(({ info }) => info.isDocument);

                                  return (
                                    <div
                                      key={stop.id}
                                      className={`flex flex-col gap-1.5 sm:flex-row sm:gap-4 ${
                                        hasEmbeddedDocs ? '' : 'print:break-inside-avoid'
                                      } ${compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5'}`}
                                    >
                                      {/* Left Time Column */}
                                      <div className="shrink-0 sm:w-32">
                                        <div className="text-xs font-semibold text-ink">
                                          {timeInfo.primary}
                                        </div>
                                        {timeInfo.crossBadge && (
                                          <div className="text-[11px] font-medium text-accent">
                                            {timeInfo.crossBadge}
                                          </div>
                                        )}
                                        {dur && (
                                          <div className="text-[11px] text-ink-muted">{dur}</div>
                                        )}
                                      </div>

                                      {/* Right Content Column */}
                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span
                                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                              TYPE_PILL[stop.stop_type] || TYPE_PILL.activity
                                            }`}
                                          >
                                            {STOP_TYPE_LABELS[stop.stop_type] || stop.stop_type}
                                          </span>
                                          {stop.is_option && (
                                            <span className="rounded-full border border-dashed border-violet-300 bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                                              Option
                                            </span>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onInspect?.(makeInspectParam('stop', stop.id, stop.stop_type))
                                            }
                                            className="text-left text-sm font-semibold text-ink hover:text-accent print:pointer-events-none"
                                          >
                                            {stop.title}
                                          </button>
                                          {bookingLabel && (
                                            <span
                                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                                BOOKING_PILL[bookingStatus] || ''
                                              }`}
                                            >
                                              {bookingLabel}
                                            </span>
                                          )}
                                          {cfg.showCosts && stop.cost != null && Number(stop.cost) > 0 && (
                                            <span className="ml-auto text-xs font-semibold text-accent">
                                              {formatMoney(stop.cost, stop.currency)}
                                            </span>
                                          )}
                                        </div>

                                        {/* Location / Route / Confirmation / Link */}
                                        {(detail ||
                                          (cfg.showConfirmations && (stop.confirmation_code || stop.booking_url))) && (
                                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                                            {detail && <span>{detail}</span>}
                                            {cfg.showConfirmations && stop.confirmation_code && (
                                              <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink">
                                                Ref: {stop.confirmation_code}
                                              </span>
                                            )}
                                            {cfg.showConfirmations && stop.booking_url && (
                                              <a
                                                href={stop.booking_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="font-medium text-accent hover:underline"
                                              >
                                                Booking link ↗
                                              </a>
                                            )}
                                          </div>
                                        )}

                                        {/* Notes */}
                                        {cfg.showNotes && stop.notes && (
                                          <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-ink-muted">
                                            {stop.notes}
                                          </p>
                                        )}

                                        {/* Inline Photos */}
                                        {cfg.showPhotos && (
                                          <PhotoStrip
                                            photos={photos}
                                            maxPhotos={cfg.maxPhotos}
                                            photoSize={cfg.photoSize}
                                          />
                                        )}

                                        {/* Inline Documents & Links */}
                                        {cfg.showDocsInline && (
                                          <InlineDocsStrip
                                            docs={docs}
                                            docEmbedMode={cfg.docEmbedMode}
                                            maxPdfPages={cfg.maxPdfPages}
                                          />
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Overnight Stay Footer */}
                            {cfg.showStays && stays.length > 0 && (
                              <div className="border-t border-border bg-teal-50/40 px-4 py-2.5">
                                {stays.map((stay) => {
                                  const { photos, docs } = splitAttachments(stay.attachments);
                                  const hasEmbeddedDocs =
                                    cfg.showDocsInline &&
                                    cfg.docEmbedMode === 'embed' &&
                                    docs.some(({ info }) => info.isDocument);
                                  return (
                                    <div key={stay.id} className={hasEmbeddedDocs ? '' : 'print:break-inside-avoid'}>
                                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                                        <span className="font-semibold uppercase tracking-wide text-[10px] text-teal-800">
                                          Overnight
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => onInspect?.(makeInspectParam('lodging', stay.id))}
                                          className="font-semibold text-ink hover:text-accent print:pointer-events-none"
                                        >
                                          {stay.name}
                                        </button>
                                        {stay.address && (
                                          <span className="text-ink-muted">{stay.address}</span>
                                        )}
                                        {cfg.showConfirmations && stay.confirmation_code && (
                                          <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink border border-border">
                                            Ref: {stay.confirmation_code}
                                          </span>
                                        )}
                                        {cfg.showConfirmations && stay.booking_url && (
                                          <a
                                            href={stay.booking_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="font-medium text-accent hover:underline"
                                          >
                                            Booking ↗
                                          </a>
                                        )}
                                        {cfg.showCosts && stay.cost != null && Number(stay.cost) > 0 && (
                                          <span className="ml-auto font-semibold text-accent">
                                            {formatMoney(stay.cost, stay.currency)}
                                          </span>
                                        )}
                                      </div>
                                      {cfg.showNotes && stay.notes && (
                                        <p className="mt-1 whitespace-pre-line text-xs text-ink-muted">
                                          {stay.notes}
                                        </p>
                                      )}
                                      {cfg.showPhotos && (
                                        <PhotoStrip
                                          photos={photos}
                                          maxPhotos={cfg.maxPhotos}
                                          photoSize={cfg.photoSize}
                                        />
                                      )}
                                      {cfg.showDocsInline && (
                                        <InlineDocsStrip
                                          docs={docs}
                                          docEmbedMode={cfg.docEmbedMode}
                                          maxPdfPages={cfg.maxPdfPages}
                                        />
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </section>
          )}

          {/* Bookings & Confirmations Cheat Sheet */}
          {cfg.showBookings && bookings.length > 0 && (
            <section className="space-y-3 print:break-inside-avoid">
              <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-ink-muted">
                Bookings &amp; Confirmations
              </h2>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-border bg-surface-subtle/70 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                      <th className="px-3.5 py-2.5">Dates</th>
                      <th className="px-3.5 py-2.5">Type</th>
                      <th className="px-3.5 py-2.5">Booking</th>
                      {cfg.showConfirmations && <th className="px-3.5 py-2.5">Confirmation</th>}
                      {cfg.showCosts && <th className="px-3.5 py-2.5 text-right">Cost</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {bookings.map((b) => (
                      <tr key={b.key} className="bg-surface">
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-ink-muted">{b.dateLabel}</td>
                        <td className="whitespace-nowrap px-3.5 py-2.5">
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${b.tone}`}>
                            {b.kind}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <button
                            type="button"
                            onClick={() => onInspect?.(b.inspect)}
                            className="text-left font-semibold text-ink hover:text-accent print:pointer-events-none"
                          >
                            {b.title}
                          </button>
                          {b.detail && <div className="text-[11px] text-ink-muted">{b.detail}</div>}
                        </td>
                        {cfg.showConfirmations && (
                          <td className="px-3.5 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {b.confirmation ? (
                                <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink">
                                  {b.confirmation}
                                </span>
                              ) : (
                                <span className="text-ink-muted">—</span>
                              )}
                              {b.url && (
                                <a
                                  href={b.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-medium text-accent hover:underline"
                                >
                                  Link ↗
                                </a>
                              )}
                            </div>
                          </td>
                        )}
                        {cfg.showCosts && (
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-semibold text-ink">
                            {b.cost != null && Number(b.cost) > 0 ? formatMoney(b.cost, b.currency) : '—'}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Budget & Expenses */}
          {cfg.showExpenses && budget.total.size > 0 && (
            <section className="space-y-3 print:break-inside-avoid">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-ink-muted">
                  Budget &amp; Expenses
                </h2>
                <span className="text-sm font-bold text-accent">
                  Total: {formatCurrencyMap(budget.total)}
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-surface-subtle/30 p-4">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    By Category
                  </h3>
                  <dl className="mt-2.5 space-y-2 text-xs">
                    {[
                      ['Stays & Lodging', budget.byCategory.stays],
                      ['Travel & Transit', budget.byCategory.travel],
                      ['Food & Dining', budget.byCategory.food],
                      ['Activities', budget.byCategory.activities],
                      ['Events', budget.byCategory.events],
                    ]
                      .filter(([, map]) => map.size > 0)
                      .map(([label, map]) => (
                        <div key={label} className="flex items-center justify-between gap-2">
                          <dt className="text-ink-muted">{label}</dt>
                          <dd className="font-semibold text-ink">{formatCurrencyMap(map)}</dd>
                        </div>
                      ))}
                  </dl>
                </div>

                {budget.byLeg.length > 0 && (
                  <div className="rounded-xl border border-border bg-surface-subtle/30 p-4">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      By Leg
                    </h3>
                    <dl className="mt-2.5 space-y-2 text-xs">
                      {budget.byLeg.map((entry) => (
                        <div key={entry.label} className="flex items-center justify-between gap-2">
                          <dt className="truncate text-ink-muted">{entry.label}</dt>
                          <dd className="shrink-0 font-semibold text-ink">
                            {formatCurrencyMap(entry.totals)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* To-Dos & Packing */}
          {cfg.showTodos && todoGroups.length > 0 && (
            <section className="space-y-3 print:break-inside-avoid">
              <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-ink-muted">
                To-Dos &amp; Packing
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {todoGroups.map(([cat, items]) => (
                  <div key={cat} className="rounded-xl border border-border bg-surface p-3.5">
                    <h3 className="text-xs font-semibold text-ink">{cat}</h3>
                    <ul className="mt-2 space-y-1.5 text-xs">
                      {items.map((t) => (
                        <li
                          key={t.id}
                          className={`flex items-start gap-2 ${
                            t.done ? 'text-ink-muted line-through' : 'text-ink'
                          }`}
                        >
                          <span className="mt-0.5 text-sm leading-none text-ink-muted">
                            {t.done ? '☑' : '☐'}
                          </span>
                          <span>{t.text || t.title}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Unscheduled Ideas */}
          {cfg.showIdeas && vm.ideas.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-ink-muted">
                Ideas &amp; Unscheduled ({vm.ideas.length})
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {vm.ideas.map((idea) => {
                  const { photos, docs } = splitAttachments(idea.attachments);
                  const leg = idea.leg_id ? vm.legById.get(idea.leg_id) : null;
                  return (
                    <div
                      key={idea.id}
                      className="rounded-xl border border-border bg-surface p-3.5 print:break-inside-avoid"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onInspect?.(makeInspectParam('stop', idea.id, idea.stop_type))
                          }
                          className="text-left text-sm font-semibold text-ink hover:text-accent print:pointer-events-none"
                        >
                          {idea.title}
                        </button>
                        {leg && (
                          <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-ink-muted">
                            {leg.title}
                          </span>
                        )}
                      </div>
                      {idea.location && (
                        <p className="mt-0.5 text-xs text-ink-muted">{idea.location}</p>
                      )}
                      {cfg.showNotes && idea.notes && (
                        <p className="mt-1 whitespace-pre-line text-xs text-ink-muted">
                          {idea.notes}
                        </p>
                      )}
                      {cfg.showPhotos && (
                        <PhotoStrip
                          photos={photos}
                          maxPhotos={cfg.maxPhotos}
                          photoSize="sm"
                        />
                      )}
                      {cfg.showDocsInline && (
                        <InlineDocsStrip
                          docs={docs}
                          docEmbedMode={cfg.docEmbedMode}
                          maxPdfPages={cfg.maxPdfPages}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Documents & Links Appendix */}
          {cfg.showDocsAppendix && appendixDocs.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-ink-muted">
                Documents &amp; Links Appendix ({appendixDocs.length})
              </h2>
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                {appendixDocs.map(({ att, info }) => (
                  <div
                    key={att.id || `${att.entityId}-${att.title}`}
                    className="bg-surface px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <MediaTypeIcon typeKey={info.typeKey} className="h-4 w-4 shrink-0 text-ink-muted" />
                        <div className="min-w-0">
                          {info.href ? (
                            <a
                              href={info.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block truncate font-semibold text-accent hover:underline"
                            >
                              {att.title || info.href}
                            </a>
                          ) : (
                            <span className="block truncate font-semibold text-ink">
                              {att.title || att.address || info.typeLabel}
                            </span>
                          )}
                          <span className="text-[11px] text-ink-muted">
                            {att.entityTitle}
                            {att.dayDate ? ` · ${formatShortDate(att.dayDate)}` : ''}
                          </span>
                        </div>
                      </div>
                      <span className="rounded-full border border-border bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-ink-muted">
                        {info.typeLabel}
                      </span>
                    </div>
                    {cfg.docEmbedMode === 'embed' && info.isDocument && (
                      <InlineDocumentEmbed
                        att={att}
                        href={info.href}
                        maxPdfPages={cfg.maxPdfPages}
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </article>
    </div>
  );
}
