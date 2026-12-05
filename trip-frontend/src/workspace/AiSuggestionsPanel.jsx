import React, { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { formatDayHeading, formatShortDate } from './tripModel';

/**
 * Non-blocking Celery + Redis AI itinerary suggestion widget.
 * Works inside the Ideas (?ideas=open) drawer and inside <EntityInspector /> for Leg or Day.
 * Never auto-mutates existing scheduled items: users explicitly accept into Ideas or a specific Day.
 */
export default function AiSuggestionsPanel({
  vm,
  day = null,
  leg = null,
  compact = false,
  onReload,
}) {
  const [prompt, setPrompt] = useState('');
  const [batches, setBatches] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [busySuggestionId, setBusySuggestionId] = useState(null);
  const [error, setError] = useState('');
  const pollTimer = useRef(null);

  const loadBatches = useCallback(async () => {
    if (!vm?.raw?.id || !vm.canEdit) return;
    try {
      const data = await api.json(`/api/trips/assistant/?trip=${vm.raw.id}`);
      const list = Array.isArray(data) ? data : data?.results || [];
      setBatches(list);
    } catch {
      // Ignore silent load failures if AI isn't configured yet
    }
  }, [vm?.raw?.id, vm?.canEdit]);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  // Filter batches relevant to current scope (Day, Leg, or whole Trip)
  const relevantBatches = batches.filter((b) => {
    if (day) return b.day === day.id || b.day_id === day.id;
    return true;
  });

  const runningBatch = relevantBatches.find((b) => b.status === 'running');
  const latestBatch = relevantBatches[0] || null;

  // Poll Celery task status while any batch is running
  useEffect(() => {
    if (!runningBatch) {
      if (pollTimer.current) clearTimeout(pollTimer.current);
      return undefined;
    }
    let active = true;
    const poll = async () => {
      try {
        const updated = await api.json(`/api/trips/assistant/${runningBatch.id}/`);
        if (!active) return;
        setBatches((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
        if (updated.status === 'running') {
          pollTimer.current = setTimeout(poll, 2000);
        }
      } catch {
        if (active) pollTimer.current = setTimeout(poll, 3500);
      }
    };
    pollTimer.current = setTimeout(poll, 1800);
    return () => {
      active = false;
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
  }, [runningBatch?.id, runningBatch?.status]);

  if (!vm?.canEdit) return null;

  const handleRequestSuggestions = async (e) => {
    e.preventDefault();
    const userPrompt = prompt.trim();
    if (!userPrompt || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const scopedPrompt = leg
        ? `For leg "${leg.name || leg.title}"${leg.location || leg.destination ? ` (${leg.location || leg.destination})` : ''}: ${userPrompt}`
        : userPrompt;
      const payload = {
        trip_id: vm.raw.id,
        prompt: scopedPrompt,
        ...(day ? { day_id: day.id } : {}),
      };
      const created = await api.json('/api/trips/assistant/', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setBatches((prev) => [created, ...prev.filter((b) => b.id !== created.id)]);
      setPrompt('');
    } catch (err) {
      setError(err.message || 'Could not queue AI suggestions');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplySuggestion = async (suggestion, targetDayId) => {
    setBusySuggestionId(suggestion.id);
    setError('');
    try {
      const fields = {
        day_id: targetDayId ? Number(targetDayId) : null,
        ...(!targetDayId && leg ? { leg_id: leg.id } : {}),
      };
      const updated = await api.json(`/api/trips/suggestions/${suggestion.id}/apply/`, {
        method: 'POST',
        body: JSON.stringify({ fields }),
      });
      setBatches((prev) =>
        prev.map((b) => ({
          ...b,
          suggestions: (b.suggestions || []).map((s) => (s.id === updated.id ? updated : s)),
        })),
      );
      await onReload?.();
    } catch (err) {
      setError(err.message || 'Could not apply suggestion');
    } finally {
      setBusySuggestionId(null);
    }
  };

  const handleDismissSuggestion = async (suggestion) => {
    setBusySuggestionId(suggestion.id);
    setError('');
    try {
      const updated = await api.json(`/api/trips/suggestions/${suggestion.id}/dismiss/`, {
        method: 'POST',
      });
      setBatches((prev) =>
        prev.map((b) => ({
          ...b,
          suggestions: (b.suggestions || []).map((s) => (s.id === updated.id ? updated : s)),
        })),
      );
    } catch (err) {
      setError(err.message || 'Could not dismiss suggestion');
    } finally {
      setBusySuggestionId(null);
    }
  };

  const pendingSuggestions = (latestBatch?.suggestions || []).filter((s) => s.status === 'pending');
  const scopeLabel = day
    ? formatDayHeading(day.date)
    : leg
      ? leg.name || leg.title
      : vm.raw.title;

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3 border-t border-border pt-4'}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-ink">✨ AI Itinerary Suggestions</span>
        {runningBatch && (
          <span className="inline-flex items-center gap-1 rounded-full bg-info-soft px-2 py-0.5 text-[10px] font-medium text-info">
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-info" />
            Running…
          </span>
        )}
      </div>

      {error && (
        <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>
      )}

      <form onSubmit={handleRequestSuggestions} className="space-y-1.5">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={submitting}
          placeholder={`Ask for ideas for ${scopeLabel} (e.g. local cafés, museums)…`}
          className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-ink-muted">
            Suggestions never overwrite scheduled items.
          </span>
          <button
            type="submit"
            disabled={submitting || !prompt.trim()}
            className="shrink-0 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? 'Queuing…' : 'Suggest'}
          </button>
        </div>
      </form>

      {/* Async Job Status Banner */}
      {latestBatch?.status === 'running' && (
        <div className="rounded-md border border-border bg-info-soft px-3 py-2 text-xs text-info">
          Working on “{latestBatch.prompt}” in the background. You can keep browsing — results will appear here automatically.
        </div>
      )}

      {latestBatch?.status === 'failed' && (
        <div className="rounded-md border border-border bg-danger-soft px-3 py-2 text-xs text-danger">
          Suggestion job failed: {latestBatch.error || 'Please try again.'}
        </div>
      )}

      {/* Pending Suggestions List */}
      {latestBatch?.status === 'done' && pendingSuggestions.length > 0 && (
        <div className="divide-y divide-border rounded-md border border-border bg-surface">
          {pendingSuggestions.map((s) => {
            const d = s.data || {};
            const title = d.text || d.title || d.name || 'Suggested item';
            const subtitle = [d.loc || d.location || d.address, d.start_time].filter(Boolean).join(' · ');
            const isBusy = busySuggestionId === s.id;
            const isLodging = s.kind === 'lodging';

            return (
              <div key={s.id} className="space-y-1.5 px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-ink">{title}</div>
                    {subtitle && <div className="truncate text-[11px] text-ink-muted">{subtitle}</div>}
                    {d.description && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">{d.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDismissSuggestion(s)}
                    title="Dismiss suggestion"
                    className="shrink-0 text-[11px] text-ink-muted hover:text-danger"
                  >
                    ✕
                  </button>
                </div>

                <div className="flex items-center gap-1.5 pt-0.5">
                  {!isLodging && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleApplySuggestion(s, null)}
                      className="shrink-0 rounded border border-border bg-surface-subtle px-2 py-1 text-[11px] font-medium text-ink hover:border-accent hover:text-accent disabled:opacity-50"
                    >
                      + Ideas
                    </button>
                  )}

                  {isLodging ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleApplySuggestion(s, day?.id || null)}
                      className="rounded bg-accent px-2.5 py-1 text-[11px] font-medium text-surface disabled:opacity-50"
                    >
                      {isBusy ? 'Adding…' : '+ Add Stay'}
                    </button>
                  ) : day ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleApplySuggestion(s, day.id)}
                      className="rounded bg-accent px-2.5 py-1 text-[11px] font-medium text-surface disabled:opacity-50"
                    >
                      {isBusy ? 'Adding…' : `+ Add to ${formatShortDate(day.date)}`}
                    </button>
                  ) : vm.days.length > 0 ? (
                    <select
                      aria-label={`Add ${title} to day`}
                      defaultValue=""
                      disabled={isBusy}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val) handleApplySuggestion(s, val);
                        e.target.value = '';
                      }}
                      className="min-w-0 flex-1 rounded border border-border bg-surface-subtle px-2 py-1 text-[11px] font-medium text-ink hover:border-accent"
                    >
                      <option value="">{isBusy ? 'Adding…' : 'Add to Day…'}</option>
                      {vm.days.map((dayOpt) => (
                        <option key={dayOpt.id} value={dayOpt.id}>
                          {formatShortDate(dayOpt.date)}{dayOpt.title ? ` — ${dayOpt.title}` : ''}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
