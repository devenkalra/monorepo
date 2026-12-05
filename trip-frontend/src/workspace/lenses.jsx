import React, { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import api from '../services/api';
import AddLegInlineForm from './AddLegInlineForm';
import AiSuggestionsPanel from './AiSuggestionsPanel';
import TripCalendarView from './TripCalendarView';
import TripTableView from './TripTableView';
import TripReportView from './TripReportView';
import { PlaceLightboxModal } from '../components/inspector/DetailsTab';
import {
  AttachmentCarousel,
  AttachmentListRow,
  AttachmentTileCard,
  MediaViewModeToggle,
  classifyAttachment,
} from '../components/inspector/MediaAttachmentBrowser';
import {
  STOP_TYPE_LABELS,
  formatDayHeading,
  formatDuration,
  formatRange,
  formatShortDate,
  formatStopTimeSummary,
  makeInspectParam,
  stopPrimaryDetail,
  zoneLabel,
  zoneShortAbbr,
} from './tripModel';

function ChevronIcon({ open }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-4 w-4 shrink-0 text-ink transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
    >
      <path d="m8 4 8 8-8 8" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 text-ink-muted"
    >
      <path d="M12 8.5V12l3 3.5M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0Z" />
    </svg>
  );
}

function EntityIcon({ kind, travelMode, className = 'h-5 w-5 shrink-0' }) {
  if (kind === 'travel') {
    if (travelMode === 'train') {
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <rect x="6" y="4" width="12" height="13" rx="2.5" />
          <path d="M6 11h12M9 14h.01M15 14h.01M8 17l-2 3M16 17l2 3M9 7.5h6" />
        </svg>
      );
    }
    if (travelMode === 'drive') {
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="M5 17h14M6 17l-1-5 2.2-4.2A2 2 0 0 1 9 6.7h6a2 2 0 0 1 1.8 1.1L19 12l-1 5M7.5 17v1.5a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V17M18.5 17v1.5a.5.5 0 0 1-.5.5h-1a.5.5 0 0 1-.5-.5V17M7.5 13.5h.01M16.5 13.5h.01" />
        </svg>
      );
    }
    if (travelMode === 'walk') {
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <circle cx="13" cy="5" r="1.75" />
          <path d="M10.5 20.5 12 15l-2-2.5 1.5-3.5 3.5 2 2.5-.5M14.5 15.5l2 5M9.5 12.5 7 15" />
        </svg>
      );
    }
    if (travelMode === 'boat') {
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="M3 18c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0M5 15l-1-4 8-3 8 3-1 4M12 8V4m0 0h4l-1.5 2.5" />
        </svg>
      );
    }
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M3.8 5.9h2.3a.7.7 0 0 1 .7.5l.7 2.9 7.1-1.4a5.3 5.3 0 0 1 6.3 5.1 1.4 1.4 0 0 1-1.4 1.4h-6.3l-1.4 2.3a2.9 2.9 0 0 1-2.4 1.3H7.8a.7.7 0 0 1-.6-1l1.2-2.5H4.5A1.4 1.4 0 0 1 3 13.1V6.6a.7.7 0 0 1 .8-.7Z" />
      </svg>
    );
  }
  if (kind === 'lodging') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M4 18.5v-5.8a1.5 1.5 0 0 1 1.5-1.5h13.9a1.5 1.5 0 0 1 1.5 1.5v5.8M4 16.3h16.9M5.7 11.2V6.1A1.1 1.1 0 0 1 6.8 5h11.3a1.1 1.1 0 0 1 1.1 1.1v5.1" />
      </svg>
    );
  }
  if (kind === 'event') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="m12 3.5 2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9L12 3.5Z" />
      </svg>
    );
  }
  if (kind === 'food') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M7 3.5v7a2.5 2.5 0 0 0 5 0v-7M9.5 3.5v17M16.5 3.5v17M16.5 3.5c2.2 0 3.5 2 3.5 5s-1.3 4.5-3.5 4.5" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M12 20.5s6.5-5.6 6.5-10.8a6.5 6.5 0 1 0-13 0c0 5.2 6.5 10.8 6.5 10.8Z" />
      <circle cx="12" cy="9.7" r="2.2" />
    </svg>
  );
}

function ItemPlaceholderArt({ kind, travelMode }) {
  if (kind === 'travel') {
    if (travelMode === 'train') {
      return (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-indigo-100 via-sky-50 to-indigo-50">
          <svg aria-hidden="true" viewBox="0 0 48 48" className="h-9 w-9">
            <rect x="13" y="9" width="22" height="23" rx="5" fill="#4f46e5" />
            <rect x="16.5" y="13" width="15" height="8" rx="2" fill="#e0e7ff" />
            <circle cx="18.5" cy="26.5" r="2" fill="#fde68a" />
            <circle cx="29.5" cy="26.5" r="2" fill="#fde68a" />
            <path d="M17 32l-4 7M31 32l4 7M15 36.5h18" stroke="#312e81" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </div>
      );
    }
    if (travelMode === 'drive') {
      return (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-amber-100 via-orange-50 to-amber-50">
          <svg aria-hidden="true" viewBox="0 0 48 48" className="h-9 w-9">
            <path d="M6 36h36" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="4 4" />
            <path d="M10 29l2.5-7.5A4 4 0 0 1 16.3 19h15.4a4 4 0 0 1 3.8 2.5L38 29v4a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2v-4Z" fill="#f97316" />
            <path d="M15.5 22.5h17l1.8 4.5H13.7l1.8-4.5Z" fill="#ffedd5" />
            <circle cx="16" cy="34" r="3.2" fill="#7c2d12" />
            <circle cx="16" cy="34" r="1.2" fill="#fed7aa" />
            <circle cx="32" cy="34" r="3.2" fill="#7c2d12" />
            <circle cx="32" cy="34" r="1.2" fill="#fed7aa" />
          </svg>
        </div>
      );
    }
    if (travelMode === 'walk') {
      return (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-emerald-100 via-green-50 to-teal-50">
          <svg aria-hidden="true" viewBox="0 0 48 48" className="h-9 w-9">
            <path d="M6 36c6-7 13-11 19-6s11 2 17-6" fill="none" stroke="#34d399" strokeWidth="3" strokeLinecap="round" />
            <circle cx="23" cy="13" r="3.5" fill="#059669" />
            <path d="M19 34l3-9-3-3 2.5-5.5 5.5 3 4-1" fill="none" stroke="#047857" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M25.5 26l3.5 8" stroke="#10b981" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </div>
      );
    }
    if (travelMode === 'boat') {
      return (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-cyan-100 via-sky-50 to-blue-50">
          <svg aria-hidden="true" viewBox="0 0 48 48" className="h-9 w-9">
            <path d="M24 10v17h12L24 10Z" fill="#0284c7" />
            <path d="M22 14v13H13l9-13Z" fill="#38bdf8" />
            <path d="M10 29h28l-3 6H13l-3-6Z" fill="#0369a1" />
            <path d="M7 38c3 2 6 2 9 0s6-2 9 0 6 2 9 0 5-1.5 7 0" fill="none" stroke="#0ea5e9" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </div>
      );
    }
    // Flight
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-50">
        <svg aria-hidden="true" viewBox="0 0 48 48" className="h-9 w-9">
          <circle cx="35" cy="13" r="5" fill="#bae6fd" />
          <path d="M9 35c5-2 10-5 14-9" stroke="#7dd3fc" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="3 4" />
          <path d="M36.5 13.5c1.2 1.2.6 3.5-1.2 5.3l-5.6 5.6 2.6 10.2-2.6 2.6-4.7-7.8-4.5 4.5.7 3.8-2.1 2.1-2.8-5.1-5.1-2.8 2.1-2.1 3.8.7 4.5-4.5-7.8-4.7 2.6-2.6 10.2 2.6 5.6-5.6c1.8-1.8 4.1-2.4 5.3-1.2Z" fill="#0284c7" />
        </svg>
      </div>
    );
  }

  if (kind === 'lodging') {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-violet-100 via-purple-50 to-indigo-50">
        <svg aria-hidden="true" viewBox="0 0 48 48" className="h-9 w-9">
          <rect x="11" y="13" width="26" height="22" rx="3" fill="#c4b5fd" />
          <rect x="15" y="17" width="8" height="6" rx="1.5" fill="#ede9fe" />
          <rect x="25" y="17" width="8" height="6" rx="1.5" fill="#ede9fe" />
          <path d="M8 27a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v9H8v-9Z" fill="#7c3aed" />
          <rect x="8" y="32" width="32" height="4" rx="1" fill="#5b21b6" />
          <circle cx="35" cy="11" r="3" fill="#f59e0b" />
        </svg>
      </div>
    );
  }

  if (kind === 'event') {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-rose-100 via-pink-50 to-amber-50">
        <svg aria-hidden="true" viewBox="0 0 48 48" className="h-9 w-9">
          <path d="m24 9 4.3 9.2 10.1 1.3-7.4 7 1.9 10L24 31.6 15.1 36.5l1.9-10-7.4-7 10.1-1.3L24 9Z" fill="#f43f5e" />
          <circle cx="38" cy="12" r="2.2" fill="#f59e0b" />
          <circle cx="11" cy="36" r="1.8" fill="#fb7185" />
        </svg>
      </div>
    );
  }

  if (kind === 'food') {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-amber-100 via-orange-50 to-yellow-50">
        <svg aria-hidden="true" viewBox="0 0 48 48" className="h-9 w-9">
          <circle cx="24" cy="25" r="11" fill="#fed7aa" stroke="#ea580c" strokeWidth="2.2" />
          <circle cx="24" cy="25" r="6.5" fill="#fff7ed" />
          <path d="M10 13v8a2.5 2.5 0 0 0 5 0v-8M12.5 13v22" stroke="#c2410c" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M36 13v22M36 13c2.5 0 4 2.5 4 6s-1.5 5.5-4 5.5" stroke="#c2410c" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </svg>
      </div>
    );
  }

  // Activity (default)
  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-teal-100 via-emerald-50 to-cyan-50">
      <svg aria-hidden="true" viewBox="0 0 48 48" className="h-9 w-9">
        <path d="M6 36l9-10 7 6 8-9 12 13H6Z" fill="#99f6e4" />
        <path d="M24 9a10 10 0 0 0-10 10c0 7.2 10 17.5 10 17.5S34 26.2 34 19a10 10 0 0 0-10-10Z" fill="#0d9488" />
        <circle cx="24" cy="19" r="3.8" fill="#f0fdfa" />
      </svg>
    </div>
  );
}

function getFirstImageUrl(item, dayMedia = []) {
  for (const att of item?.attachments || []) {
    // Only use actual picture/image attachments, never documents (even if a PDF has a thumbnail_url)
    if (att.kind && att.kind !== 'picture' && att.kind !== 'image') continue;
    const href = att.thumbnail_url || att.file_url || att.resolved_url || att.url || '';
    if (
      href &&
      (att.kind === 'picture' ||
        att.kind === 'image' ||
        /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(href))
    ) {
      return href;
    }
  }
  if (item?.id && Array.isArray(dayMedia)) {
    const linked = dayMedia.find((m) => {
      if (m.stop !== item.id) return false;
      const src = m.url || m.filename || '';
      if (/\.pdf(\?.*)?$/i.test(src)) return false;
      return Boolean(m.thumbnail_url || m.url);
    });
    if (linked) return linked.thumbnail_url || linked.url;
  }
  return '';
}

function typeIcon(stopType) {
  if (stopType === 'travel') return '✈';
  if (stopType === 'event') return '★';
  return '●';
}

function getCommentCount(vm, key) {
  return (vm.commentIndex?.threads || []).filter((t) => t.targetKey === key && !t.resolved).length;
}

/* ============================================================================
 * 1. ItineraryView (/trips/:tripId/itinerary)
 *    - Hero Trip Header + Contextual Leg Scrubber + Vertical Day-by-Day Stream
 *    - Single-column centered stream, no nested cards, min-h-12 item rows
 * ============================================================================ */

export function ItineraryView() {
  const {
    vm,
    inspectParam,
    setInspect,
    mapScope,
    openMap,
    reloadTrip,
    onCascadeMessage,
    onInsertDay,
  } = useOutletContext();

  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [activeLegFilter, setActiveLegFilter] = useState(null);
  const [collapsedDays, setCollapsedDays] = useState({});
  const [addingDayId, setAddingDayId] = useState(null);
  const [showAddLeg, setShowAddLeg] = useState(false);

  const showSetupBanner = !bannerDismissed && vm.canEdit && (vm.legs.length === 0 || vm.travelCount === 0);

  const createStopAndInspect = async (dayId, stopType = 'activity') => {
    if (!vm.canEdit || !dayId) return;
    setAddingDayId(dayId);
    try {
      const defaultTitle =
        stopType === 'travel' ? 'New Travel' : stopType === 'event' ? 'New Event' : 'New Activity';
      const created = await api.json('/api/trips/stops/', {
        method: 'POST',
        body: JSON.stringify({
          trip_id: vm.raw.id,
          day_id: dayId,
          kind: stopType,
          travel_mode: stopType === 'travel' ? 'flight' : '',
          text: defaultTitle,
        }),
      });
      await reloadTrip();
      if (created?.id) {
        setInspect(makeInspectParam('stop', created.id, created.kind || stopType));
      }
    } finally {
      setAddingDayId(null);
    }
  };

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
      onClick: () => setShowAddLeg(true),
    },
    {
      num: 3,
      label: 'Flights & Stays',
      done: vm.travelCount > 0 || vm.lodgings.length > 0,
      onClick: () => {
        if (vm.days[0]) createStopAndInspect(vm.days[0].id, 'travel');
        else onInsertDay(null);
      },
    },
    {
      num: 4,
      label: 'Daily Activities',
      done: vm.allScheduledStops.some((s) => s.stop_type === 'activity'),
      onClick: () => {
        if (vm.days[0]) createStopAndInspect(vm.days[0].id, 'activity');
        else onInsertDay(null);
      },
    },
  ];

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
    <div className="space-y-6">
      {/* Editorial Hero Trip Header */}
      <section className="space-y-2 pb-2">
        <button
          type="button"
          onClick={() => setInspect(makeInspectParam('trip', vm.raw.id))}
          className="group block w-full text-left"
        >
          <h1 className="text-2xl font-bold tracking-tight text-ink group-hover:text-accent sm:text-3xl">
            {vm.raw.title}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
            <span className="font-medium text-ink">
              {formatRange(vm.raw.start_date, vm.raw.end_date)}
            </span>
            {vm.days.length > 0 && (
              <span>
                · {vm.days.length} {vm.days.length === 1 ? 'day' : 'days'}
              </span>
            )}
            {vm.zones.defaultTz && <span>· {zoneLabel(vm.zones.defaultTz)}</span>}
          </div>
        </button>
      </section>

      {/* Progressive Setup Banner */}
      {showSetupBanner && (
        <div className="border-y border-border bg-surface px-4 py-3">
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
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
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

      {/* Contextual Leg / Day Scrubber (replaces Left Outline Rail) */}
      {(vm.legs.length > 0 || vm.canEdit) && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveLegFilter(null)}
            className={`inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium transition-colors ${
              activeLegFilter === null
                ? 'border-ink bg-ink text-surface'
                : 'border-border bg-surface text-ink-muted hover:bg-surface-subtle hover:text-ink'
            }`}
          >
            All Legs
          </button>
          {vm.legs.map((leg, idx) => (
            <button
              key={leg.id}
              type="button"
              onClick={() => {
                setActiveLegFilter((cur) => (cur === leg.id ? null : leg.id));
                requestAnimationFrame(() => {
                  document.getElementById(`leg-${leg.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                });
              }}
              className={`inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium transition-colors ${
                activeLegFilter === leg.id
                  ? 'border-ink bg-ink text-surface'
                  : 'border-border bg-surface text-ink-muted hover:bg-surface-subtle hover:text-ink'
              }`}
            >
              {idx + 1}. {leg.title}
            </button>
          ))}
          {vm.canEdit && (
            <button
              type="button"
              onClick={() => setShowAddLeg(true)}
              className="inline-flex min-h-9 shrink-0 items-center rounded-full border border-dashed border-border bg-surface px-3.5 text-sm font-medium text-ink-muted transition-colors hover:border-ink hover:bg-surface-subtle hover:text-ink"
            >
              + Leg
            </button>
          )}
        </div>
      )}

      {/* Inline Add Leg Form when triggered from scrubber */}
      {vm.canEdit && showAddLeg && (
        <AddLegInlineForm
          vm={vm}
          onReload={reloadTrip}
          onInspect={setInspect}
          onCascadeMessage={onCascadeMessage}
          onCancel={() => setShowAddLeg(false)}
        />
      )}

      {/* Empty Trip State */}
      {vm.days.length === 0 && (
        <div className="border-y border-border bg-surface px-5 py-10 text-center">
          <p className="text-sm font-medium text-ink">No days scheduled yet.</p>
          <p className="mt-1 text-xs text-ink-muted">
            Set trip dates or add your first day to start building the itinerary.
          </p>
          {vm.canEdit && (
            <div className="mt-4 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setInspect(makeInspectParam('trip', vm.raw.id))}
                className="min-h-10 rounded-full border border-border bg-surface px-4 text-xs font-medium text-ink hover:border-accent"
              >
                Set Trip Dates
              </button>
              <button
                type="button"
                onClick={() => onInsertDay(null)}
                className="min-h-10 rounded-full bg-accent px-4 text-xs font-medium text-surface hover:opacity-90"
              >
                + Add First Day
              </button>
            </div>
          )}
        </div>
      )}

      {/* Vertical Leg → Day → Item Stream (All-white, full-width, Mindtrip typography) */}
      <div className="space-y-7">
        {visibleSections.map(({ key, leg, days }) => {
          const legParam = leg ? makeInspectParam('leg', leg.id) : '';
          const isLegSelected = leg && inspectParam === legParam;
          const legComments = leg ? getCommentCount(vm, `leg:${leg.id}`) : 0;
          const firstDate = days[0]?.date;
          const lastDate = days[days.length - 1]?.date;

          return (
            <section
              key={key}
              id={leg ? `leg-${leg.id}` : 'leg-unassigned'}
              className="scroll-mt-28 space-y-1.5 border-t border-border pt-4 first:border-t-0 first:pt-0"
            >
              {/* Leg Header (single line: title + dates inline) */}
              {leg && (
                <div
                  onClick={() => setInspect(legParam)}
                  className={`flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 transition-colors ${
                    isLegSelected ? 'bg-surface-subtle' : 'hover:bg-surface-subtle'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-baseline gap-2.5 overflow-hidden">
                    <h2 className="shrink-0 truncate text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                      {leg.title}
                    </h2>
                    {firstDate && (
                      <span className="shrink-0 text-sm text-ink-muted">
                        {formatRange(firstDate, lastDate)}
                      </span>
                    )}
                    {leg.destination && (
                      <span className="truncate text-sm text-ink-muted">· {leg.destination}</span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-sm text-ink-muted">
                    {legComments > 0 && <span>💬 {legComments}</span>}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openMap?.(`leg:${leg.id}`);
                      }}
                      aria-label={`Show map for ${leg.title}`}
                      title={`Show map for ${leg.title}`}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                        mapScope === `leg:${leg.id}`
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-border bg-surface text-ink-muted hover:text-ink'
                      }`}
                    >
                      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4">
                        <path d="M7.5 3.5l5 2 4.5-2v11l-4.5 2-5-2-4.5 2v-11l4.5-2z" strokeLinejoin="round" />
                        <path d="M7.5 3.5v11M12.5 5.5v11" />
                      </svg>
                    </button>
                    <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink-muted hover:text-ink">
                      {vm.canEdit ? 'Edit' : 'Details'}
                    </span>
                  </div>
                </div>
              )}

              {/* Day Sections */}
              <div className="space-y-3.5">
                {days.map((day, dayIdx) => {
                  const isDayCollapsed = Boolean(collapsedDays[day.id]);
                  const dayParam = makeInspectParam('day', day.id);
                  const isDaySelected = inspectParam === dayParam;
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
                  const globalDayNum = vm.days.findIndex((d) => d.id === day.id) + 1 || dayIdx + 1;

                  return (
                    <div key={day.id} id={`day-${day.id}`} className="group/day scroll-mt-28">
                      {/* Mindtrip-style Sticky White Day Header */}
                      <div
                        onClick={() => setCollapsedDays((prev) => ({ ...prev, [day.id]: !prev[day.id] }))}
                        className={`flex min-h-10 cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 transition-colors ${
                          isDaySelected ? 'bg-surface-subtle' : 'bg-surface hover:bg-surface-subtle'
                        }`}
                      >
                        <ChevronIcon open={!isDayCollapsed} />
                        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                          <span className="shrink-0 text-lg font-semibold text-ink sm:text-[19px]">
                            Day {globalDayNum}
                          </span>
                          {day.title && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspect(dayParam);
                              }}
                              className="truncate rounded-full px-1.5 text-left text-lg font-semibold text-ink hover:bg-border/40 sm:text-[19px]"
                            >
                              {day.title}
                            </button>
                          )}
                          <span className="truncate text-sm font-normal text-ink-muted sm:text-base">
                            {formatDayHeading(day.date)}
                          </span>
                          {dayAbbr && (
                            <span className="text-xs text-ink-muted/80">{dayAbbr}</span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {dayComments > 0 && (
                            <span className="text-xs text-ink-muted">💬 {dayComments}</span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openMap?.(`day:${day.id}`);
                            }}
                            aria-label={`Show map for Day ${globalDayNum}`}
                            title={`Show map for Day ${globalDayNum}`}
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                              mapScope === `day:${day.id}`
                                ? 'bg-accent-soft text-accent'
                                : 'text-ink-muted hover:bg-border/50 hover:text-ink'
                            }`}
                          >
                            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4">
                              <path d="M7.5 3.5l5 2 4.5-2v11l-4.5 2-5-2-4.5 2v-11l4.5-2z" strokeLinejoin="round" />
                              <path d="M7.5 3.5v11M12.5 5.5v11" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            aria-label="Day options"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspect(dayParam);
                            }}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-base text-ink-muted transition-opacity hover:bg-border/40 hover:text-ink sm:opacity-0 sm:group-hover/day:opacity-100"
                          >
                            ⋯
                          </button>
                        </div>
                      </div>

                      {/* Indented Full-Width Airy Item Rows */}
                      {!isDayCollapsed && (
                        <div className="ml-4 space-y-2 pt-1.5 sm:ml-10">
                          {stops.map((stop) => {
                            const param = makeInspectParam('stop', stop.id, stop.stop_type);
                            const isSelected = inspectParam === param;
                            const timeSummary = formatStopTimeSummary(stop, day.date, dayTz);
                            const durStr = formatDuration(stop.duration_minutes);
                            const isFlight = stop.stop_type === 'travel' && (stop.travel_mode === 'flight' || !stop.travel_mode);
                            const detail = isFlight ? '' : stopPrimaryDetail(stop);
                            const commentCount = getCommentCount(vm, `stop:${stop.id}`);
                            const attCount = (stop.attachments || []).length;
                            const thumbUrl = getFirstImageUrl(stop, day.media);

                            return (
                              <button
                                key={stop.id}
                                type="button"
                                onClick={() => setInspect(param)}
                                className={`group/item flex min-h-[60px] w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left transition-colors ${
                                  isSelected
                                    ? 'border-ink/30 bg-surface-subtle'
                                    : 'border-border bg-surface hover:border-ink/20 hover:bg-surface-subtle'
                                }`}
                              >
                                {thumbUrl ? (
                                  <img
                                    src={thumbUrl}
                                    alt=""
                                    loading="lazy"
                                    className="h-12 w-12 shrink-0 rounded-xl object-cover"
                                  />
                                ) : (
                                  <ItemPlaceholderArt kind={stop.stop_type} travelMode={stop.travel_mode} />
                                )}

                                <div className="min-w-0 flex-1">
                                  {/* Line 1: Crisp Title (smaller than Day heading) */}
                                  <div className="flex items-center gap-1.5">
                                    <EntityIcon kind={stop.stop_type} travelMode={stop.travel_mode} className="h-4 w-4 shrink-0 text-ink" />
                                    <h3 className="truncate text-sm font-semibold text-ink sm:text-[15px]">
                                      {stop.title}
                                    </h3>
                                  </div>

                                  {/* Line 2: Lighter summary (for flights: times & duration only) */}
                                  <div className="mt-0.5 flex items-center gap-x-2 overflow-hidden text-xs text-ink-muted sm:text-[13px]">
                                    <span className="inline-flex shrink-0 items-center gap-1.5">
                                      <ClockIcon />
                                      <span>{timeSummary.primary}</span>
                                      {timeSummary.crossBadge && (
                                        <span className="font-medium text-ink-muted">
                                          {timeSummary.crossBadge}
                                        </span>
                                      )}
                                    </span>
                                    {durStr && <span className="shrink-0">· {durStr}</span>}
                                    {detail && <span className="truncate">· {detail}</span>}
                                  </div>
                                </div>

                                {/* Subtle trailing counters + hover menu */}
                                <div className="flex shrink-0 items-center gap-2.5 text-xs text-ink-muted">
                                  {commentCount > 0 && <span>💬 {commentCount}</span>}
                                  {attCount > 0 && <span>📎 {attCount}</span>}
                                  <span className="text-base text-ink-muted/70 opacity-0 transition-opacity group-hover/item:opacity-100">
                                    ⋯
                                  </span>
                                </div>
                              </button>
                            );
                          })}

                          {/* Overnight Stays */}
                          {stays.map((stay) => {
                            const param = makeInspectParam('lodging', stay.id);
                            const isSelected = inspectParam === param;
                            const commentCount = getCommentCount(vm, `lodging:${stay.id}`);
                            const attCount = (stay.attachments || []).length;
                            const thumbUrl = getFirstImageUrl(stay);

                            return (
                              <button
                                key={`stay-${stay.id}`}
                                type="button"
                                onClick={() => setInspect(param)}
                                className={`group/item flex min-h-[60px] w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left transition-colors ${
                                  isSelected
                                    ? 'border-ink/30 bg-surface-subtle'
                                    : 'border-border bg-surface hover:border-ink/20 hover:bg-surface-subtle'
                                }`}
                              >
                                {thumbUrl ? (
                                  <img
                                    src={thumbUrl}
                                    alt=""
                                    loading="lazy"
                                    className="h-12 w-12 shrink-0 rounded-xl object-cover"
                                  />
                                ) : (
                                  <ItemPlaceholderArt kind="lodging" />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <EntityIcon kind="lodging" className="h-4 w-4 shrink-0 text-ink" />
                                    <h3 className="truncate text-sm font-semibold text-ink sm:text-[15px]">
                                      {stay.name}
                                    </h3>
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-x-2 overflow-hidden text-xs text-ink-muted sm:text-[13px]">
                                    <span className="inline-flex shrink-0 items-center gap-1.5">
                                      <ClockIcon />
                                      <span>Overnight stay</span>
                                    </span>
                                    {stay.address && <span className="truncate">· {stay.address}</span>}
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-2.5 text-xs text-ink-muted">
                                  {commentCount > 0 && <span>💬 {commentCount}</span>}
                                  {attCount > 0 && <span>📎 {attCount}</span>}
                                  <span className="text-base text-ink-muted/70 opacity-0 transition-opacity group-hover/item:opacity-100">
                                    ⋯
                                  </span>
                                </div>
                              </button>
                            );
                          })}

                          {/* Mindtrip-style outline "+ Add" & "+ Stay" pills below each day's items */}
                          {vm.canEdit && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() => setInspect(`add:${day.id}`)}
                                className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-sm font-medium text-ink transition-colors hover:border-ink hover:bg-surface-subtle"
                              >
                                <span className="text-base leading-none">+</span>
                                <span>Add</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setInspect(`add-stay:${day.id}`)}
                                className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-sm font-medium text-ink-muted transition-colors hover:border-ink hover:bg-surface-subtle hover:text-ink"
                              >
                                <span className="text-base leading-none">+</span>
                                <span>Stay</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* End-of-Itinerary Actions (hidden in view / read-only mode) */}
      {vm.canEdit && !showAddLeg && (
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setShowAddLeg(true)}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-dashed border-border bg-surface px-4 text-xs font-medium text-accent transition-colors hover:border-accent hover:bg-accent-soft"
          >
            + Add leg
          </button>
          <button
            type="button"
            onClick={() => onInsertDay(activeLegFilter)}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-border bg-surface px-4 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent"
          >
            + Add day
          </button>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. IdeasView (/trips/:tripId/ideas) — Dedicated Single-Column Ideas Board
 * ============================================================================ */

function ideaToPlacePreview(idea) {
  const extra = idea.extra && typeof idea.extra === 'object' ? idea.extra : {};
  const photoUrls = (idea.attachments || [])
    .filter((att) => att.kind === 'picture' && (att.url || att.file_url))
    .map((att) => att.url || att.file_url);
  return {
    id: idea.id,
    place_id: extra.place_id || '',
    name: idea.title || 'Untitled idea',
    address: idea.location || '',
    full_address: idea.location || '',
    rating: extra.place_rating ?? null,
    rating_count: extra.place_rating_count ?? null,
    category: extra.place_category || idea.cat || '',
    editorial_summary: extra.place_editorial_summary || '',
    generative_summary: extra.place_generative_summary || '',
    review_summary: extra.place_review_summary || '',
    notes: idea.notes || '',
    photo_url: photoUrls[0] || '',
    photo_urls: photoUrls,
  };
}

function IdeaGridCard({
  idea,
  leg,
  isSelected,
  vm,
  busyId,
  onOpenPreview,
  onEdit,
  onAssignToDay,
}) {
  const preview = useMemo(() => ideaToPlacePreview(idea), [idea]);
  const photos = preview.photo_urls;
  const [photoIdx, setPhotoIdx] = useState(0);
  const activePhotoUrl = photos[photoIdx] || '';
  const hasMultiple = photos.length > 1;

  const stepPhoto = (e, delta) => {
    e.stopPropagation();
    if (!hasMultiple) return;
    setPhotoIdx((prev) => (prev + delta + photos.length) % photos.length);
  };

  const maxDots = 5;
  let dotStart = 0;
  if (photos.length > maxDots) {
    dotStart = Math.max(0, Math.min(photoIdx - 2, photos.length - maxDots));
  }
  const visibleDotIndices = Array.from(
    { length: Math.min(maxDots, photos.length) },
    (_, i) => dotStart + i,
  );

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpenPreview(idea, preview, photoIdx)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenPreview(idea, preview, photoIdx);
        }
      }}
      className={`group flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl border bg-surface text-left transition-colors focus:outline-none focus:ring-2 focus:ring-accent/40 ${
        isSelected
          ? 'border-accent ring-1 ring-accent/30'
          : 'border-border hover:border-ink/30 hover:bg-surface-subtle/40'
      }`}
    >
      {/* Photo carousel header */}
      <div className="relative h-44 w-full overflow-hidden bg-surface-subtle sm:h-40">
        {activePhotoUrl ? (
          <img
            src={activePhotoUrl}
            alt={idea.title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-teal-50 to-sky-50 text-xs font-medium text-ink-muted">
            No photo
          </div>
        )}

        {/* Expand / details icon */}
        <button
          type="button"
          aria-label={`View details for ${idea.title}`}
          title="View details & photos"
          onClick={(e) => {
            e.stopPropagation();
            onOpenPreview(idea, preview, photoIdx);
          }}
          className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white shadow-sm backdrop-blur-xs transition-colors hover:bg-black/80"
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
              className="absolute left-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-sm font-semibold text-white opacity-90 shadow-sm backdrop-blur-xs transition-opacity hover:bg-black/75 sm:opacity-0 sm:group-hover:opacity-100"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={(e) => stepPhoto(e, 1)}
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-sm font-semibold text-white opacity-90 shadow-sm backdrop-blur-xs transition-opacity hover:bg-black/75 sm:opacity-0 sm:group-hover:opacity-100"
            >
              ›
            </button>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-black/55 via-black/20 to-transparent pb-1.5 pt-4">
              {visibleDotIndices.map((idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Photo ${idx + 1} of ${photos.length}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPhotoIdx(idx);
                  }}
                  className={`pointer-events-auto rounded-full transition-all ${
                    idx === photoIdx ? 'h-1.5 w-1.5 bg-white shadow-xs' : 'h-1 w-1 bg-white/60 hover:bg-white/90'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Card Body */}
      <div className="flex min-w-0 flex-1 flex-col p-3">
        <div className="line-clamp-2 text-sm font-semibold leading-snug text-ink">
          {idea.title}
        </div>
        {(preview.rating != null || preview.category || leg) && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
            {preview.rating != null && (
              <span className="font-medium text-ink">
                ★ {preview.rating}
                {preview.rating_count ? ` (${preview.rating_count.toLocaleString()})` : ''}
              </span>
            )}
            {preview.category && <span>· {preview.category}</span>}
            {leg && (
              <span className="rounded-full bg-surface-subtle px-2 py-0.5 font-medium text-ink">
                {leg.title}
              </span>
            )}
          </div>
        )}
        {idea.location && (
          <div className="mt-1 line-clamp-2 text-[11px] text-ink-muted">{idea.location}</div>
        )}

        {/* Footer actions */}
        <div
          className="mt-auto flex items-center gap-2 pt-3"
          onClick={(e) => e.stopPropagation()}
        >
          {vm.canEdit && vm.days.length > 0 && (
            <select
              aria-label={`Assign ${idea.title} to day`}
              defaultValue=""
              disabled={busyId === idea.id}
              onChange={(e) => {
                const val = e.target.value;
                if (val) onAssignToDay(idea.id, val);
                e.target.value = '';
              }}
              className="min-h-8 min-w-0 flex-1 rounded-lg border border-border bg-surface-subtle px-2 text-xs font-medium text-ink hover:border-accent"
            >
              <option value="">{busyId === idea.id ? 'Assigning…' : 'Assign to Day…'}</option>
              {vm.legs.length > 0 ? (
                <>
                  {vm.legs.map((l) => {
                    const lDays = vm.daysByLegId.get(l.id) || [];
                    if (lDays.length === 0) return null;
                    return (
                      <optgroup key={l.id} label={l.title}>
                        {lDays.map((d) => (
                          <option key={d.id} value={d.id}>
                            {formatShortDate(d.date)}{d.title ? ` — ${d.title}` : ''}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                  {vm.unassignedDays.length > 0 && (
                    <optgroup label="Unassigned">
                      {vm.unassignedDays.map((d) => (
                        <option key={d.id} value={d.id}>
                          {formatShortDate(d.date)}{d.title ? ` — ${d.title}` : ''}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </>
              ) : (
                vm.days.map((d) => (
                  <option key={d.id} value={d.id}>
                    {formatShortDate(d.date)}{d.title ? ` — ${d.title}` : ''}
                  </option>
                ))
              )}
            </select>
          )}
          <button
            type="button"
            onClick={() => onEdit(idea)}
            className="min-h-8 shrink-0 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink-muted hover:border-ink/30 hover:text-ink"
          >
            Edit
          </button>
        </div>
      </div>
    </div>
  );
}

export function IdeasView() {
  const { vm, inspectParam, setInspect, reloadTrip } = useOutletContext();
  const [query, setQuery] = useState('');
  const [legFilter, setLegFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [showAi, setShowAi] = useState(false);
  const [previewedIdea, setPreviewedIdea] = useState(null);
  const [error, setError] = useState('');

  const filteredIdeas = useMemo(() => {
    if (typeFilter === 'stay') return [];
    const q = query.trim().toLowerCase();
    return vm.ideas.filter((idea) => {
      if (legFilter !== 'all') {
        if (legFilter === 'none' && idea.leg_id) return false;
        if (legFilter !== 'none' && String(idea.leg_id) !== legFilter) return false;
      }
      if (typeFilter !== 'all' && (idea.stop_type || idea.kind || 'activity') !== typeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (idea.title || '').toLowerCase().includes(q) ||
        (idea.location || '').toLowerCase().includes(q) ||
        (idea.notes || '').toLowerCase().includes(q)
      );
    });
  }, [vm.ideas, query, legFilter, typeFilter]);

  const unassignedStays = useMemo(
    () => (vm.lodgings || []).filter((l) => (l.assigned_day_ids || []).length === 0),
    [vm.lodgings],
  );

  const filteredIdeaStays = useMemo(() => {
    if (typeFilter !== 'all' && typeFilter !== 'stay') return [];
    if (legFilter !== 'all' && legFilter !== 'none') return [];
    const q = query.trim().toLowerCase();
    return unassignedStays.filter((stay) => {
      if (!q) return true;
      return (
        (stay.name || '').toLowerCase().includes(q) ||
        (stay.address || '').toLowerCase().includes(q) ||
        (stay.notes || '').toLowerCase().includes(q)
      );
    });
  }, [unassignedStays, query, legFilter, typeFilter]);

  const handleAssignStayToDay = async (stayId, targetDayId) => {
    if (!targetDayId || !vm.canEdit) return;
    setBusyId(`stay-${stayId}`);
    setError('');
    try {
      await api.json(`/api/trips/lodgings/${stayId}/`, {
        method: 'PATCH',
        body: JSON.stringify({ day_ids: [Number(targetDayId)] }),
      });
      await reloadTrip();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignToDay = async (ideaId, targetDayId) => {
    if (!targetDayId || !vm.canEdit) return;
    setBusyId(ideaId);
    setError('');
    try {
      await api.json(`/api/trips/stops/${ideaId}/`, {
        method: 'PATCH',
        body: JSON.stringify({ day_id: Number(targetDayId) }),
      });
      await reloadTrip();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-ink">Ideas & Saved Places</h2>
          <p className="text-xs text-ink-muted">
            Collect places here and assign them to any day when you’re ready.
          </p>
        </div>
        {vm.canEdit && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setInspect(
                  legFilter !== 'all' && legFilter !== 'none'
                    ? `add-idea:${legFilter}`
                    : 'add-idea:0',
                )
              }
              className="min-h-10 rounded-full bg-accent px-4 text-xs font-medium text-surface transition-opacity hover:opacity-90"
            >
              + Add idea
            </button>
            <button
              type="button"
              onClick={() => setInspect('add-stay:0')}
              className="min-h-10 rounded-full border border-border bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent"
            >
              + Stay
            </button>
            <button
              type="button"
              onClick={() => setShowAi((v) => !v)}
              className={`min-h-10 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                showAi
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-border bg-surface text-ink hover:border-accent hover:text-accent'
              }`}
            >
              ✨ AI Suggestions
            </button>
          </div>
        )}
      </div>

      {error && <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p>}

      {showAi && vm.canEdit && (
        <div className="border-y border-border bg-surface p-4">
          <AiSuggestionsPanel
            vm={vm}
            leg={legFilter !== 'all' && legFilter !== 'none' ? vm.legById.get(Number(legFilter)) : null}
            compact
            onReload={reloadTrip}
          />
        </div>
      )}

      {/* Filters */}
      <div className="border-y border-border bg-surface p-3.5">
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter saved ideas…"
            className="min-h-9 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
          {vm.legs.length > 0 && (
            <select
              aria-label="Filter by leg"
              value={legFilter}
              onChange={(e) => setLegFilter(e.target.value)}
              className="min-h-9 rounded-lg border border-border bg-surface px-2.5 text-xs text-ink"
            >
              <option value="all">All legs</option>
              <option value="none">General</option>
              {vm.legs.map((l) => (
                <option key={l.id} value={String(l.id)}>{l.title}</option>
              ))}
            </select>
          )}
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
            <option value="stay">Stay</option>
          </select>
        </div>
      </div>

      {/* Ideas Photo Grid (Stops + Unassigned Stays) */}
      {filteredIdeas.length === 0 && filteredIdeaStays.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-sm text-ink-muted">
          {vm.ideas.length === 0 && unassignedStays.length === 0
            ? 'No ideas yet. Click "+ Add idea" or "+ Stay" to collect places, travel, and hotels.'
            : 'No ideas match your filter.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredIdeaStays.map((stay) => {
            const param = makeInspectParam('lodging', stay.id);
            const isSelected = inspectParam === param;
            const thumbUrl = getFirstImageUrl(stay);
            return (
              <div
                key={`stay-idea-${stay.id}`}
                onClick={() => setInspect(param)}
                className={`group flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-surface transition-all ${
                  isSelected
                    ? 'border-accent ring-1 ring-accent'
                    : 'border-border hover:border-ink/25 hover:shadow-sm'
                }`}
              >
                <div className="relative h-36 w-full overflow-hidden bg-surface-subtle">
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt={stay.name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <ItemPlaceholderArt kind="lodging" />
                    </div>
                  )}
                  <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-surface/90 px-2 py-0.5 text-[11px] font-medium text-ink shadow-xs backdrop-blur-xs">
                    <EntityIcon kind="lodging" className="h-3 w-3" />
                    Stay
                  </span>
                </div>
                <div className="flex min-w-0 flex-1 flex-col p-3">
                  <div className="line-clamp-2 text-sm font-semibold leading-snug text-ink">
                    {stay.name}
                  </div>
                  {stay.address && (
                    <div className="mt-1 line-clamp-2 text-[11px] text-ink-muted">{stay.address}</div>
                  )}
                  <div
                    className="mt-auto flex items-center gap-2 pt-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {vm.canEdit && vm.days.length > 0 && (
                      <select
                        aria-label={`Assign ${stay.name} to night`}
                        defaultValue=""
                        disabled={busyId === `stay-${stay.id}`}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val) handleAssignStayToDay(stay.id, val);
                          e.target.value = '';
                        }}
                        className="min-h-8 min-w-0 flex-1 rounded-lg border border-border bg-surface-subtle px-2 text-xs font-medium text-ink hover:border-accent"
                      >
                        <option value="">
                          {busyId === `stay-${stay.id}` ? 'Assigning…' : 'Assign Night…'}
                        </option>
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
                      onClick={() => setInspect(param)}
                      className="min-h-8 shrink-0 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink-muted hover:border-ink/30 hover:text-ink"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {filteredIdeas.map((idea, idx) => {
            const param = makeInspectParam('stop', idea.id, idea.stop_type);
            const isSelected = inspectParam === param;
            const leg = idea.leg_id ? vm.legById.get(idea.leg_id) : null;
            return (
              <IdeaGridCard
                key={idea.id}
                idea={idea}
                leg={leg}
                isSelected={isSelected}
                vm={vm}
                busyId={busyId}
                onOpenPreview={(item, preview, startIdx) =>
                  setPreviewedIdea({ idea: item, place: preview, photoIdx: startIdx, index: idx })
                }
                onEdit={(item) => setInspect(makeInspectParam('stop', item.id, item.stop_type))}
                onAssignToDay={handleAssignToDay}
              />
            );
          })}
        </div>
      )}

      {previewedIdea && (
        <PlaceLightboxModal
          enlarged={{ place: previewedIdea.place, photoIdx: previewedIdea.photoIdx }}
          onClose={() => setPreviewedIdea(null)}
          onSelect={() => {
            const item = previewedIdea.idea;
            setPreviewedIdea(null);
            setInspect(makeInspectParam('stop', item.id, item.stop_type));
          }}
          selectLabel="Edit details"
          resultIndex={previewedIdea.index}
          resultCount={filteredIdeas.length}
          onPrev={
            previewedIdea.index > 0
              ? () => {
                  const prevIdx = previewedIdea.index - 1;
                  const prevIdea = filteredIdeas[prevIdx];
                  const prevLeg = prevIdea.leg_id ? vm.legById.get(prevIdea.leg_id) : null;
                  setPreviewedIdea({
                    idea: prevIdea,
                    place: ideaToPlacePreview(prevIdea, prevLeg),
                    photoIdx: 0,
                    index: prevIdx,
                  });
                }
              : undefined
          }
          onNext={
            previewedIdea.index < filteredIdeas.length - 1
              ? () => {
                  const nextIdx = previewedIdea.index + 1;
                  const nextIdea = filteredIdeas[nextIdx];
                  const nextLeg = nextIdea.leg_id ? vm.legById.get(nextIdea.leg_id) : null;
                  setPreviewedIdea({
                    idea: nextIdea,
                    place: ideaToPlacePreview(nextIdea, nextLeg),
                    photoIdx: 0,
                    index: nextIdx,
                  });
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

/* ============================================================================
 * 3. CalendarView (/trips/:tripId/calendar) — Day / Week / Month Time-Grid Calendar
 * ============================================================================ */

export const CalendarView = TripCalendarView;

/* ============================================================================
 * 4. TableView (/trips/:tripId/table) — Upgraded Master Schedule & Audit Table
 * ============================================================================ */

export const TableView = TripTableView;

/* ============================================================================
 * 5. MediaDocsView (/trips/:tripId/media) — Grouped by Leg → Day
 * ============================================================================ */

export function MediaDocsView() {
  const { vm, inspectParam, setInspect, reloadTrip } = useOutletContext();
  const [kindFilter, setKindFilter] = useState('all');
  const [viewMode, setViewMode] = useState('tile');
  const [busyDocId, setBusyDocId] = useState(null);
  const [docError, setDocError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadPanelOpen, setUploadPanelOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [uploadMode, setUploadMode] = useState('file'); // 'file' | 'url'

  const handleUploadFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!vm.canEdit || files.length === 0 || uploading) return;
    setUploading(true);
    setDocError('');
    try {
      for (const file of files) {
        const form = new FormData();
        form.append('file', file);
        form.append('add_to_gallery', 'false');
        const uploaded = await api.json('/api/gallery/upload/', { method: 'POST', body: form });
        const isImage = (file.type || '').startsWith('image/');
        const rawTitle = (files.length === 1 && uploadTitle.trim()) || uploaded.filename || file.name || 'Document';
        const cappedTitle = rawTitle.length > 255 ? `${rawTitle.slice(0, 252)}…` : rawTitle;
        await api.json('/api/trips/attachments/', {
          method: 'POST',
          body: JSON.stringify({
            trip_id: vm.raw.id,
            kind: isImage ? 'picture' : 'document',
            title: cappedTitle,
            asset_id: uploaded.user_media_id,
            url: uploaded.url,
          }),
        });
      }
      setUploadTitle('');
      setUploadPanelOpen(false);
      await reloadTrip?.();
    } catch (err) {
      setDocError(err.message || 'Could not upload file.');
    } finally {
      setUploading(false);
    }
  };

  const handleAddUnlinkedUrl = async (e) => {
    e.preventDefault();
    const trimmedUrl = linkUrl.trim();
    if (!vm.canEdit || !trimmedUrl || uploading) return;
    setUploading(true);
    setDocError('');
    try {
      const rawTitle = uploadTitle.trim() || trimmedUrl;
      const cappedTitle = rawTitle.length > 255 ? `${rawTitle.slice(0, 252)}…` : rawTitle;
      await api.json('/api/trips/attachments/', {
        method: 'POST',
        body: JSON.stringify({
          trip_id: vm.raw.id,
          kind: 'url',
          title: cappedTitle,
          url: trimmedUrl,
        }),
      });
      setUploadTitle('');
      setLinkUrl('');
      setUploadPanelOpen(false);
      await reloadTrip?.();
    } catch (err) {
      setDocError(err.message || 'Could not add link.');
    } finally {
      setUploading(false);
    }
  };

  const handleUnlinkDoc = async (doc) => {
    if (!vm.canEdit || busyDocId || doc.entityType === 'trip') return;
    setBusyDocId(doc.id);
    setDocError('');
    try {
      await api.json(`/api/trips/attachments/${doc.id}/unlink/`, { method: 'POST' });
      await reloadTrip?.();
    } catch (err) {
      setDocError(err.message || 'Could not unlink document.');
    } finally {
      setBusyDocId(null);
    }
  };

  const handleLinkDocToTarget = async (doc, targetValue) => {
    if (!vm.canEdit || !targetValue || busyDocId) return;
    const [targetKind, rawId] = String(targetValue).split(':');
    const id = Number(rawId);
    if (!id) return;
    setBusyDocId(doc.id);
    setDocError('');
    try {
      const payload =
        targetKind === 'lodging'
          ? { lodging_id: id, stop_id: null }
          : { stop_id: id, lodging_id: null };
      await api.json(`/api/trips/attachments/${doc.id}/`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      await reloadTrip?.();
    } catch (err) {
      setDocError(err.message || 'Could not link document.');
    } finally {
      setBusyDocId(null);
    }
  };

  const linkTargets = useMemo(() => {
    const items = [];
    for (const s of vm.allScheduledStops || []) {
      items.push({
        value: `stop:${s.id}`,
        label: `${s.day?.date ? `${formatShortDate(s.day.date)} · ` : ''}${s.title || 'Untitled'}`,
      });
    }
    for (const l of vm.lodgings || []) {
      items.push({
        value: `lodging:${l.id}`,
        label: `Stay · ${l.name || 'Lodging'}`,
      });
    }
    for (const idea of vm.ideas || []) {
      items.push({
        value: `stop:${idea.id}`,
        label: `Idea · ${idea.title || 'Untitled'}`,
      });
    }
    return items;
  }, [vm.allScheduledStops, vm.lodgings, vm.ideas]);

  const handleDeleteDoc = async (doc) => {
    if (!vm.canEdit || busyDocId) return;
    const label = doc.title || doc.address || doc.url || 'this document';
    if (
      !window.confirm(
        `Delete "${label}" from all items in this trip and remove the uploaded file? This cannot be undone.`,
      )
    ) {
      return;
    }
    setBusyDocId(doc.id);
    setDocError('');
    try {
      await api.json(`/api/trips/attachments/${doc.id}/?delete_all=1`, { method: 'DELETE' });
      await reloadTrip?.();
    } catch (err) {
      setDocError(err.message || 'Could not delete document.');
    } finally {
      setBusyDocId(null);
    }
  }; // 'tile' | 'list' | 'carousel'

  const filteredDocs = useMemo(() => {
    return vm.documents.filter((d) => {
      if (kindFilter === 'all') return true;
      const { typeKey } = classifyAttachment(d);
      return typeKey === kindFilter;
    });
  }, [vm.documents, kindFilter]);

  const grouped = useMemo(() => {
    const legOrder = new Map(vm.legs.map((l, idx) => [l.id, idx]));
    const dayOrder = new Map(vm.days.map((d, idx) => [d.id, idx]));
    const legMap = new Map();

    for (const doc of filteredDocs) {
      const legKey = doc.legId ? `leg:${doc.legId}` : 'leg:unassigned';
      if (!legMap.has(legKey)) {
        legMap.set(legKey, {
          key: legKey,
          legId: doc.legId,
          legTitle: doc.legTitle || 'Unassigned / General',
          order: doc.legId != null ? (legOrder.get(doc.legId) ?? 999) : 1000,
          dayMap: new Map(),
        });
      }
      const legBucket = legMap.get(legKey);
      const dayKey = doc.dayId ? `day:${doc.dayId}` : 'day:unscheduled';
      if (!legBucket.dayMap.has(dayKey)) {
        legBucket.dayMap.set(dayKey, {
          key: dayKey,
          dayId: doc.dayId,
          dayDate: doc.dayDate,
          dayTitle: doc.dayTitle,
          order: doc.dayId != null ? (dayOrder.get(doc.dayId) ?? 999) : 1000,
          items: [],
        });
      }
      legBucket.dayMap.get(dayKey).items.push(doc);
    }

    return [...legMap.values()]
      .sort((a, b) => a.order - b.order)
      .map((l) => ({
        ...l,
        days: [...l.dayMap.values()].sort((a, b) => a.order - b.order),
      }));
  }, [filteredDocs, vm.legs, vm.days]);

  const flatOrderedDocs = useMemo(
    () => grouped.flatMap((legGroup) => legGroup.days.flatMap((dayGroup) => dayGroup.items)),
    [grouped],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-ink">Media & Docs</h2>
          <p className="text-xs text-ink-muted">
            Tickets, reservations, links, and photos grouped by Leg → Day.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {vm.canEdit && (
            <button
              type="button"
              onClick={() => setUploadPanelOpen((v) => !v)}
              className={`min-h-9 rounded-full px-3.5 text-xs font-medium transition-colors ${
                uploadPanelOpen
                  ? 'border border-accent bg-accent-soft text-accent'
                  : 'bg-accent text-surface hover:opacity-90'
              }`}
            >
              {uploadPanelOpen ? 'Close upload' : '+ Upload / Add link'}
            </button>
          )}
          <MediaViewModeToggle value={viewMode} onChange={setViewMode} />
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value)}
            className="min-h-9 rounded-lg border border-border bg-surface px-2.5 text-xs text-ink"
          >
            <option value="all">All ({filteredDocs.length})</option>
            <option value="document">Documents</option>
            <option value="image">Images</option>
            <option value="url">Links</option>
            <option value="location">Locations</option>
          </select>
        </div>
      </div>

      {vm.canEdit && uploadPanelOpen && (
        <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setUploadMode('file')}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  uploadMode === 'file'
                    ? 'bg-accent-soft text-accent'
                    : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
                }`}
              >
                Upload files
              </button>
              <button
                type="button"
                onClick={() => setUploadMode('url')}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  uploadMode === 'url'
                    ? 'bg-accent-soft text-accent'
                    : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
                }`}
              >
                Add web link
              </button>
            </div>
            <span className="text-[11px] text-ink-muted">
              Added to Unlinked — link to any stop or stay anytime
            </span>
          </div>

          {uploadMode === 'file' ? (
            <div className="space-y-2.5">
              <input
                type="text"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="Optional label (single file; defaults to filename)"
                disabled={uploading}
                className="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  if (e.dataTransfer.files?.length) handleUploadFiles(e.dataTransfer.files);
                }}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-colors ${
                  dragging
                    ? 'border-accent bg-accent-soft/40 text-accent'
                    : 'border-border bg-surface-subtle/50 text-ink-muted hover:border-accent hover:text-ink'
                }`}
              >
                <span className="text-xs font-medium">
                  {uploading ? 'Uploading…' : 'Drop PDFs, documents, or photos here — or click to choose'}
                </span>
                <span className="mt-1 text-[11px] opacity-75">
                  You can select multiple files at once
                </span>
                <input
                  type="file"
                  multiple
                  disabled={uploading}
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) handleUploadFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          ) : (
            <form onSubmit={handleAddUnlinkedUrl} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="Title (optional)"
                disabled={uploading}
                className="min-h-9 min-w-[140px] flex-1 rounded-lg border border-border bg-surface px-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
              <input
                type="url"
                required
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://…"
                disabled={uploading}
                className="min-h-9 min-w-[200px] flex-[2] rounded-lg border border-border bg-surface px-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={uploading || !linkUrl.trim()}
                className="min-h-9 rounded-lg bg-accent px-3.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-40"
              >
                {uploading ? 'Saving…' : 'Add link'}
              </button>
            </form>
          )}
        </div>
      )}

      {docError && (
        <div className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{docError}</div>
      )}

      {grouped.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface px-4 py-10 text-center text-xs text-ink-muted">
          No files or links attached yet. Tap any itinerary item and open the Media & Docs tab to upload.
        </div>
      ) : viewMode === 'carousel' ? (
        <AttachmentCarousel
          items={flatOrderedDocs}
          getSubtitle={(doc) => {
            const { typeLabel } = classifyAttachment(doc);
            const dayPart = doc.dayDate ? formatDayHeading(doc.dayDate) : 'Unscheduled';
            return [typeLabel, doc.legTitle, dayPart, doc.entityTitle].filter(Boolean).join(' · ');
          }}
          onInspectItem={(doc) => setInspect(makeInspectParam(doc.entityType, doc.entityId, doc.stopType))}
          renderAction={(doc) => (
            <div className="flex flex-wrap items-center gap-1.5">
              {doc.entityType !== 'trip' && (
                <button
                  type="button"
                  onClick={() => setInspect(makeInspectParam(doc.entityType, doc.entityId, doc.stopType))}
                  className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:border-accent hover:text-accent"
                >
                  Inspect item
                </button>
              )}
              {vm.canEdit && (
                <>
                  {doc.entityType !== 'trip' ? (
                    <button
                      type="button"
                      disabled={busyDocId === doc.id}
                      onClick={() => handleUnlinkDoc(doc)}
                      title="Unlink from this item (keeps document in Media & Docs)"
                      className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-muted hover:border-accent hover:text-accent disabled:opacity-50"
                    >
                      Unlink
                    </button>
                  ) : linkTargets.length > 0 ? (
                    <select
                      aria-label="Link document to item"
                      defaultValue=""
                      disabled={busyDocId === doc.id}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val) handleLinkDocToTarget(doc, val);
                        e.target.value = '';
                      }}
                      className="h-7 max-w-[160px] rounded-md border border-border bg-surface px-2 text-xs text-ink"
                    >
                      <option value="">Link to item…</option>
                      {linkTargets.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  <button
                    type="button"
                    disabled={busyDocId === doc.id}
                    onClick={() => handleDeleteDoc(doc)}
                    title="Delete from all items & remove uploaded file"
                    className="rounded-md border border-danger/30 bg-surface px-2.5 py-1 text-xs font-medium text-danger hover:bg-danger-soft disabled:opacity-50"
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
          )}
        />
      ) : (
        <div className="space-y-6">
          {grouped.map((legGroup) => (
            <section key={legGroup.key} className="space-y-2.5">
              <div
                onClick={() => legGroup.legId && setInspect(makeInspectParam('leg', legGroup.legId))}
                className={`flex items-center justify-between px-1 ${
                  legGroup.legId ? 'cursor-pointer hover:text-accent' : ''
                }`}
              >
                <h3 className="text-sm font-semibold text-ink">{legGroup.legTitle}</h3>
                <span className="text-xs text-ink-muted">
                  {legGroup.days.reduce((sum, d) => sum + d.items.length, 0)} files
                </span>
              </div>

              {viewMode === 'tile' ? (
                <div className="space-y-4">
                  {legGroup.days.map((dayGroup) => (
                    <div key={dayGroup.key} className="space-y-2">
                      <div
                        onClick={() => dayGroup.dayId && setInspect(makeInspectParam('day', dayGroup.dayId))}
                        className={`rounded-lg bg-surface-subtle px-3 py-1.5 text-xs font-semibold text-ink ${
                          dayGroup.dayId ? 'cursor-pointer hover:text-accent' : ''
                        }`}
                      >
                        {dayGroup.dayDate
                          ? `${formatDayHeading(dayGroup.dayDate)}${dayGroup.dayTitle ? ` — ${dayGroup.dayTitle}` : ''}`
                          : 'Unscheduled / Ideas'}
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                        {dayGroup.items.map((doc) => {
                          const param = makeInspectParam(doc.entityType, doc.entityId, doc.stopType);
                          const isSelected = inspectParam === param;
                          return (
                            <AttachmentTileCard
                              key={`${doc.entityType}-${doc.entityId}-${doc.id}`}
                              att={doc}
                              isSelected={isSelected}
                              subtitle={doc.entityTitle}
                              onClick={() => setInspect(param)}
                              action={
                                vm.canEdit ? (
                                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                    {doc.entityType !== 'trip' ? (
                                      <button
                                        type="button"
                                        disabled={busyDocId === doc.id}
                                        onClick={() => handleUnlinkDoc(doc)}
                                        title="Unlink from this item (keeps in Media & Docs)"
                                        className="text-[11px] font-medium text-ink-muted hover:text-accent disabled:opacity-50"
                                      >
                                        Unlink
                                      </button>
                                    ) : linkTargets.length > 0 ? (
                                      <select
                                        aria-label="Link document to item"
                                        defaultValue=""
                                        disabled={busyDocId === doc.id}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          if (val) handleLinkDocToTarget(doc, val);
                                          e.target.value = '';
                                        }}
                                        className="max-w-[105px] rounded border border-border bg-surface px-1 py-0.5 text-[11px] text-ink"
                                      >
                                        <option value="">Link to…</option>
                                        {linkTargets.map((t) => (
                                          <option key={t.value} value={t.value}>
                                            {t.label}
                                          </option>
                                        ))}
                                      </select>
                                    ) : null}
                                    <button
                                      type="button"
                                      disabled={busyDocId === doc.id}
                                      onClick={() => handleDeleteDoc(doc)}
                                      title="Delete file from trip"
                                      className="text-[11px] font-medium text-ink-muted hover:text-danger disabled:opacity-50"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                ) : null
                              }
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
                  {legGroup.days.map((dayGroup) => (
                    <div key={dayGroup.key}>
                      <div
                        onClick={() => dayGroup.dayId && setInspect(makeInspectParam('day', dayGroup.dayId))}
                        className={`bg-surface-subtle px-3.5 py-1.5 text-xs font-semibold text-ink ${
                          dayGroup.dayId ? 'cursor-pointer hover:text-accent' : ''
                        }`}
                      >
                        {dayGroup.dayDate
                          ? `${formatDayHeading(dayGroup.dayDate)}${dayGroup.dayTitle ? ` — ${dayGroup.dayTitle}` : ''}`
                          : 'Unscheduled / Ideas'}
                      </div>
                      <div className="divide-y divide-border">
                        {dayGroup.items.map((doc) => {
                          const param = makeInspectParam(doc.entityType, doc.entityId, doc.stopType);
                          const isSelected = inspectParam === param;
                          const { typeLabel } = classifyAttachment(doc);
                          return (
                            <AttachmentListRow
                              key={`${doc.entityType}-${doc.entityId}-${doc.id}`}
                              att={doc}
                              isSelected={isSelected}
                              subtitle={[typeLabel, doc.entityTitle].filter(Boolean).join(' · ')}
                              onClick={() => setInspect(param)}
                              rightSlot={
                                vm.canEdit ? (
                                  <div
                                    className="flex shrink-0 items-center gap-2"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {doc.entityType !== 'trip' ? (
                                      <button
                                        type="button"
                                        disabled={busyDocId === doc.id}
                                        onClick={() => handleUnlinkDoc(doc)}
                                        title="Unlink from this item (keeps in Media & Docs)"
                                        className="text-xs font-medium text-ink-muted hover:text-accent disabled:opacity-50"
                                      >
                                        Unlink
                                      </button>
                                    ) : linkTargets.length > 0 ? (
                                      <select
                                        aria-label="Link document to item"
                                        defaultValue=""
                                        disabled={busyDocId === doc.id}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          if (val) handleLinkDocToTarget(doc, val);
                                          e.target.value = '';
                                        }}
                                        className="h-7 max-w-[150px] rounded border border-border bg-surface px-1.5 text-xs text-ink"
                                      >
                                        <option value="">Link to item…</option>
                                        {linkTargets.map((t) => (
                                          <option key={t.value} value={t.value}>
                                            {t.label}
                                          </option>
                                        ))}
                                      </select>
                                    ) : null}
                                    <button
                                      type="button"
                                      disabled={busyDocId === doc.id}
                                      onClick={() => handleDeleteDoc(doc)}
                                      title="Delete file from trip"
                                      className="text-xs font-medium text-ink-muted hover:text-danger disabled:opacity-50"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                ) : (
                                  <span className="shrink-0 text-sm text-ink-muted/60">›</span>
                                )
                              }
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 6. ReportView (/trips/:tripId/report) — Visual Customizable Travel Report
 * ============================================================================ */

export function ReportView() {
  const { vm, setInspect } = useOutletContext();
  return <TripReportView vm={vm} onInspect={setInspect} />;
}

// Backwards-compatible aliases
export const ItineraryLens = ItineraryView;
export const TableLens = TableView;
export const CalendarLens = CalendarView;
export const DocumentsView = MediaDocsView;
export const DocumentsLens = MediaDocsView;
export const ReportLens = ReportView;
