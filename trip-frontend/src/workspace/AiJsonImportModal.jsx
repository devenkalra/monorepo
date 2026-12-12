import React, { useMemo, useState } from 'react';
import api from '../services/api';

export function buildNewTripAiPrompt() {
  return `Return ONLY valid raw JSON (no markdown fences, no commentary) matching this exact Trips v2 schema:

{
  "version": 2,
  "trips": [
    {
      "pk": 1,
      "title": "Trip Title",
      "description": "Short summary",
      "notes": "General planning notes",
      "timezone": "Asia/Tokyo",
      "start_date": "2026-09-10",
      "end_date": "2026-09-15",
      "legs": [
        {
          "pk": 1,
          "name": "Tokyo",
          "location": "Tokyo, Japan",
          "timezone": "Asia/Tokyo",
          "notes": "",
          "sort_order": 0
        }
      ],
      "lodgings": [
        {
          "pk": 1,
          "name": "Hotel Name",
          "address": "Full street address",
          "phone": "",
          "url": "",
          "confirmation": "",
          "status": "option",
          "price": 250,
          "currency": "USD",
          "notes": "",
          "check_in_time": "15:00",
          "check_out_time": "11:00"
        }
      ],
      "days": [
        {
          "pk": 1,
          "date": "2026-09-10",
          "title": "Arrival & Neighborhood Walk",
          "notes": "",
          "timezone": "Asia/Tokyo",
          "leg_pk": 1,
          "lodging_pk": 1,
          "sort_order": 0,
          "stops": [
            {
              "pk": 1,
              "text": "Stop title",
              "kind": "activity",
              "travel_mode": "",
              "description": "Why go / tips",
              "loc": "Address or place name",
              "arrive_loc": "",
              "price": 25,
              "currency": "USD",
              "confirmation": "",
              "status": "no_booking",
              "start_time": "09:30",
              "duration_minutes": 90,
              "timezone": "Asia/Tokyo",
              "arrive_timezone": "",
              "leg_pk": 1,
              "sort_order": 0
            }
          ]
        }
      ],
      "ideas": [
        {
          "pk": 100,
          "text": "Unscheduled backup idea",
          "kind": "food",
          "description": "Great local spot",
          "loc": "Neighborhood, City",
          "price": 18,
          "currency": "USD",
          "status": "option",
          "leg_pk": 1,
          "sort_order": 0
        }
      ],
      "todos": [
        {
          "text": "Book train tickets",
          "category": "Transport",
          "done": false,
          "sort_order": 0
        }
      ]
    }
  ],
  "files": {}
}

Strict rules:
- Dates must be "YYYY-MM-DD"; times must be 24-hour "HH:MM" (or null).
- Days in the same leg must be contiguous dates with no gaps.
- Stop "kind" must be one of: "activity", "travel", "event", "food".
- If kind is "travel", set "travel_mode" to one of: "flight", "train", "drive", "walk", "boat"; otherwise "".
- Stop and lodging "status" must be one of: "option", "no_booking", "tobook", "booked", "confirmed".
- Put unscheduled recommendations in "ideas" (not "days").
- "price" must be a number or null (no currency symbols).

Now plan: [DESCRIBE YOUR TRIP HERE]`;
}

export function buildIncrementalMergePrompt(vm) {
  const trip = vm?.raw || {};
  const legs = (vm?.legs || []).map((l) => `- "${l.title || l.name}"${l.location ? ` (${l.location})` : ''}`);
  const stays = (vm?.lodgings || []).map((s) => `- "${s.name}"`);
  const dayLines = (vm?.days || []).map((d) => {
    const stops = (d.stops || []).map((s) => s.title || s.text).filter(Boolean);
    const stopSummary = stops.length > 0 ? ` [existing: ${stops.slice(0, 5).join(', ')}${stops.length > 5 ? ', …' : ''}]` : '';
    return `- ${d.date}${d.title ? ` (${d.title})` : ''}${stopSummary}`;
  });

  return `Return ONLY valid raw JSON (no markdown fences, no commentary) containing ONLY NEW items to merge into my existing trip.
Do NOT repeat existing stops/stays/ideas unless adding new ones to those dates.

Existing trip context:
- Title: ${trip.title || 'My Trip'}
- Dates: ${trip.start_date || 'TBD'} to ${trip.end_date || 'TBD'}
- Timezone: ${trip.timezone || 'UTC'}
- Existing Legs:
${legs.length ? legs.join('\n') : '  (none yet)'}
- Existing Stays:
${stays.length ? stays.join('\n') : '  (none yet)'}
- Existing Days:
${dayLines.length ? dayLines.join('\n') : '  (none yet)'}

Incremental merge JSON schema (include only the arrays you need — legs, lodgings, days, ideas, todos are all optional):
{
  "legs": [
    { "name": "New Leg Name", "location": "City, Country", "timezone": "Asia/Tokyo", "notes": "" }
  ],
  "lodgings": [
    {
      "name": "Hotel Name",
      "address": "Full address",
      "url": "",
      "status": "option",
      "price": 220,
      "currency": "USD",
      "notes": "",
      "check_in_time": "15:00",
      "check_out_time": "11:00",
      "day_dates": ["2026-09-10", "2026-09-11"]
    }
  ],
  "days": [
    {
      "date": "2026-09-10",
      "leg_name": "Existing or New Leg Name",
      "lodging_name": "Optional Hotel Name",
      "stops": [
        {
          "text": "New Stop Title",
          "kind": "food",
          "travel_mode": "",
          "description": "Tips or why to go",
          "loc": "Address or neighborhood",
          "arrive_loc": "",
          "price": 30,
          "currency": "USD",
          "status": "no_booking",
          "start_time": "19:00",
          "duration_minutes": 90
        }
      ]
    }
  ],
  "ideas": [
    {
      "text": "Unscheduled Idea",
      "kind": "activity",
      "description": "Backup recommendation",
      "loc": "Neighborhood, City",
      "price": 15,
      "currency": "USD",
      "status": "option",
      "leg_name": "Existing or New Leg Name"
    }
  ],
  "todos": [
    { "text": "Reserve restaurant 2 weeks ahead", "category": "Food", "done": false }
  ]
}

Rules:
- Stop "kind": "activity" | "travel" | "event" | "food".
- If kind is "travel", "travel_mode": "flight" | "train" | "drive" | "walk" | "boat"; else "".
- "status": "option" | "no_booking" | "tobook" | "booked" | "confirmed".
- Times: 24-hour "HH:MM" or null. Prices: number or null.
- Use "leg_name" matching an existing leg name above (or a new leg name you include in "legs").

What I want you to add now: [DESCRIBE WHAT TO ADD — e.g., 3 dinner suggestions for Day 2 and 4 backup ideas in Kyoto]`;
}

function summarizeCounts(summary) {
  if (!summary) return '';
  const a = summary.added || {};
  const u = summary.updated || {};
  const s = summary.skipped || {};
  const addedParts = [
    a.legs ? `${a.legs} leg${a.legs === 1 ? '' : 's'}` : '',
    a.lodgings ? `${a.lodgings} stay${a.lodgings === 1 ? '' : 's'}` : '',
    a.days ? `${a.days} day${a.days === 1 ? '' : 's'}` : '',
    a.stops ? `${a.stops} stop${a.stops === 1 ? '' : 's'}` : '',
    a.ideas ? `${a.ideas} idea${a.ideas === 1 ? '' : 's'}` : '',
    a.todos ? `${a.todos} to-do${a.todos === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  const updatedTotal = (u.legs || 0) + (u.lodgings || 0) + (u.days || 0);
  const skippedTotal = (s.stops || 0) + (s.ideas || 0) + (s.todos || 0);

  const chunks = [];
  if (addedParts.length) chunks.push(`+${addedParts.join(', ')}`);
  if (updatedTotal > 0) chunks.push(`${updatedTotal} updated`);
  if (skippedTotal > 0) chunks.push(`${skippedTotal} duplicate${skippedTotal === 1 ? '' : 's'} skipped`);
  return chunks.length ? chunks.join(' · ') : 'No new items found to add.';
}

const TYPE_BADGE = {
  leg: 'Leg',
  stay: 'Stay',
  day: 'Day',
  stop: 'Stop',
  idea: 'Idea',
  todo: 'To-do',
};

export default function AiJsonImportModal({
  mode = 'merge', // 'merge' | 'create'
  vm = null,
  onClose,
  onReload,
  onMerged,
  onCreated,
}) {
  const [rawText, setRawText] = useState('');
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);

  const promptText = useMemo(
    () => (mode === 'merge' && vm ? buildIncrementalMergePrompt(vm) : buildNewTripAiPrompt()),
    [mode, vm],
  );

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setShowPrompt(true);
    }
  };

  const handleFilePick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setPreview(null);
    if (file.name.toLowerCase().endsWith('.zip')) {
      setBusy(true);
      try {
        const fd = new FormData();
        fd.append('file', file);
        if (mode === 'merge' && vm?.raw?.id) {
          const summary = await api.json(`/api/trips/trips/${vm.raw.id}/import-merge/`, {
            method: 'POST',
            body: fd,
          });
          await onReload?.();
          onMerged?.(summarizeCounts(summary));
          onClose?.();
        } else {
          const data = await api.json('/api/trips/trips/import/', { method: 'POST', body: fd });
          const firstId = data?.trips?.[0]?.id;
          onCreated?.(firstId, data);
          onClose?.();
        }
      } catch (err) {
        setError(err.message || 'Import failed.');
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      const text = await file.text();
      setRawText(text);
    } catch {
      setError('Could not read file.');
    }
  };

  const handlePreview = async () => {
    if (!rawText.trim() || !vm?.raw?.id) return;
    setBusy(true);
    setError('');
    try {
      const summary = await api.json(`/api/trips/trips/${vm.raw.id}/import-merge/?dry_run=1`, {
        method: 'POST',
        body: JSON.stringify({ raw_text: rawText, dry_run: true }),
      });
      setPreview(summary);
    } catch (err) {
      setPreview(null);
      setError(err.message || 'Could not parse JSON.');
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    if (!rawText.trim()) return;
    setBusy(true);
    setError('');
    try {
      if (mode === 'merge' && vm?.raw?.id) {
        const summary = await api.json(`/api/trips/trips/${vm.raw.id}/import-merge/`, {
          method: 'POST',
          body: JSON.stringify({ raw_text: rawText }),
        });
        await onReload?.();
        onMerged?.(summarizeCounts(summary));
        onClose?.();
      } else {
        const data = await api.json('/api/trips/trips/import/', {
          method: 'POST',
          body: JSON.stringify({ raw_text: rawText }),
        });
        const firstId = data?.trips?.[0]?.id;
        onCreated?.(firstId, data);
        onClose?.();
      }
    } catch (err) {
      setError(err.message || 'Import failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose?.();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {mode === 'merge' ? 'Import / Merge AI JSON' : 'Import Trip from AI JSON'}
            </h2>
            <p className="text-xs text-ink-muted">
              {mode === 'merge'
                ? 'Add new legs, stays, days, stops, ideas, or to-dos from Gemini/AI without overwriting existing edits.'
                : 'Paste JSON generated by Gemini/AI (or upload a .json / .zip) to create a new trip.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
          {/* Prompt helper bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-subtle px-3.5 py-2.5">
            <div className="text-xs text-ink">
              <strong className="font-semibold">Step 1:</strong> Copy the prompt into Gemini or ChatGPT
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPrompt((v) => !v)}
                className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-muted hover:text-ink"
              >
                {showPrompt ? 'Hide prompt' : 'View prompt'}
              </button>
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="rounded-md bg-ink px-3 py-1 text-xs font-medium text-surface hover:opacity-90"
              >
                {copied ? '✓ Copied!' : mode === 'merge' ? 'Copy Prompt (with this trip)' : 'Copy AI Prompt'}
              </button>
            </div>
          </div>

          {showPrompt && (
            <textarea
              readOnly
              rows={9}
              value={promptText}
              onFocus={(e) => e.target.select()}
              className="w-full rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px] text-ink"
            />
          )}

          {/* Paste JSON area */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-ink">
                Step 2: Paste AI JSON response (markdown ```json fences are stripped automatically)
              </label>
              <label className="cursor-pointer text-xs font-medium text-accent hover:underline">
                Load .json / .zip file
                <input
                  type="file"
                  accept=".json,.zip,application/json,application/zip"
                  onChange={handleFilePick}
                  disabled={busy}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              rows={10}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setPreview(null);
                setError('');
              }}
              placeholder={
                mode === 'merge'
                  ? '{ "days": [{ "date": "2026-09-12", "stops": [...] }], "ideas": [...] }'
                  : '{ "version": 2, "trips": [{ "title": "...", "legs": [...], "days": [...] }] }'
              }
              className="w-full rounded-xl border border-border bg-surface p-3 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger">
              {error}
            </div>
          )}

          {preview && (
            <div className="space-y-2 rounded-xl border border-border bg-surface-subtle p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">Merge Preview</span>
                <span className="text-xs font-medium text-accent">{summarizeCounts(preview)}</span>
              </div>
              {preview.items_preview?.length > 0 && (
                <ul className="max-h-36 space-y-1 overflow-y-auto text-xs text-ink-muted">
                  {preview.items_preview.map((item, i) => (
                    <li key={`${item.type}-${i}`} className="flex items-center gap-2">
                      <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink">
                        {TYPE_BADGE[item.type] || item.type}
                      </span>
                      <span className="truncate text-ink">{item.label}</span>
                    </li>
                  ))}
                  {preview.total_preview_items > preview.items_preview.length && (
                    <li className="text-[11px] text-ink-muted">
                      …and {preview.total_preview_items - preview.items_preview.length} more item(s)
                    </li>
                  )}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="min-h-9 rounded-lg border border-border bg-surface px-3.5 text-xs font-medium text-ink-muted hover:text-ink disabled:opacity-50"
          >
            Cancel
          </button>
          {mode === 'merge' && (
            <button
              type="button"
              onClick={handlePreview}
              disabled={busy || !rawText.trim()}
              className="min-h-9 rounded-lg border border-border bg-surface px-3.5 text-xs font-medium text-ink hover:border-accent disabled:opacity-50"
            >
              {busy ? 'Checking…' : 'Preview Merge'}
            </button>
          )}
          <button
            type="button"
            onClick={handleCommit}
            disabled={busy || !rawText.trim()}
            className="min-h-9 rounded-lg bg-accent px-4 text-xs font-medium text-surface hover:opacity-95 disabled:opacity-50"
          >
            {busy ? 'Importing…' : mode === 'merge' ? 'Merge into Trip' : 'Create Trip'}
          </button>
        </div>
      </div>
    </div>
  );
}
