import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { getLoginUrl } from '../utils/apiUrl';
import AppsMenu from '../components/AppsMenu';
import { formatRange } from './tripModel';
import { createSampleTrip } from '../nudges/tripTips';
import AiJsonImportModal from './AiJsonImportModal';

export default function TripListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [showAiImport, setShowAiImport] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [copyingId, setCopyingId] = useState(null);

  const loadTrips = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.json('/api/trips/trips/');
      const list = Array.isArray(data) ? data : data?.results || [];
      setTrips(list);
    } catch (err) {
      if (err?.message === 'Unauthorized') {
        window.location.replace(getLoginUrl(`${window.location.pathname}${window.location.search}`));
        return;
      }
      setError(err.message || 'Failed to load trips');
    } finally {
      setLoading(false);
    }
  }, []);

  // Handle ?invite=<token> auto-resolution
  useEffect(() => {
    const inviteToken = searchParams.get('invite');
    if (!inviteToken) return;
    let active = true;
    api
      .json(`/api/trips/shares/resolve-invite/?token=${encodeURIComponent(inviteToken)}`)
      .then((res) => {
        if (!active) return;
        if (res?.trip_id) {
          navigate(`/trips/${res.trip_id}/itinerary`, { replace: true });
        } else {
          setSearchParams({}, { replace: true });
          loadTrips();
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err?.message === 'Unauthorized') {
          window.location.replace(getLoginUrl(`${window.location.pathname}${window.location.search}`));
          return;
        }
        setError(err.message || 'Could not accept invite');
      });
    return () => {
      active = false;
    };
  }, [searchParams, navigate, setSearchParams, loadTrips]);

  useEffect(() => {
    loadTrips();
  }, [loadTrips]);

  const handleCreateTrip = async (e) => {
    e.preventDefault();
    if (!title.trim() || creating) return;
    setCreating(true);
    setError('');
    try {
      const created = await api.json('/api/trips/trips/', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          start_date: startDate || null,
          end_date: endDate || null,
          generate_days: Boolean(startDate && endDate),
        }),
      });
      if (created?.id) {
        navigate(`/trips/${created.id}/itinerary`);
      } else {
        await loadTrips();
        setShowCreate(false);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleImportZip = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const data = await api.json('/api/trips/trips/import/', { method: 'POST', body: fd });
      const importedTrips = Array.isArray(data?.trips) ? data.trips : [];
      const firstId = importedTrips[0]?.id || data?.trip_id || data?.id;
      await loadTrips();
      if (firstId) {
        const notice =
          importedTrips.length > 1
            ? `Imported ${importedTrips.length} trips from ${file.name}. Showing "${importedTrips[0]?.title || 'first trip'}".`
            : `Imported "${importedTrips[0]?.title || file.name}" successfully.`;
        navigate(`/trips/${firstId}/itinerary`, { state: { importNotice: notice } });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setImporting(false);
    }
  };

  const handleCopyTrip = async (e, trip) => {
    e.preventDefault();
    e.stopPropagation();
    if (copyingId) return;
    setCopyingId(trip.id);
    setError('');
    try {
      const copied = await api.json(`/api/trips/trips/${trip.id}/copy/`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (copied?.id) {
        navigate(`/trips/${copied.id}/itinerary`);
      }
    } catch (err) {
      setError(err.message || 'Could not copy trip.');
    } finally {
      setCopyingId(null);
    }
  };

  const handleLoadSample = async () => {
    if (loadingSample) return;
    setLoadingSample(true);
    setError('');
    try {
      const created = await createSampleTrip(api);
      if (created?.id) {
        navigate(`/trips/${created.id}/itinerary`);
      } else {
        await loadTrips();
      }
    } catch (err) {
      setError(err.message || 'Could not create sample trip');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleExportAll = async () => {
    try {
      const res = await api.fetch('/api/trips/trips/export-all/');
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'all-trips.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-surface-subtle text-ink">
      {/* Top Bar */}
      <header className="flex h-14 items-center justify-between border-b border-border bg-surface px-4">
        <div className="flex items-center gap-2.5">
          <AppsMenu current="trips" />
          <h1 className="text-sm font-semibold text-ink">Trips</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAiImport(true)}
            className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle"
          >
            Import AI JSON
          </button>
          <label className="cursor-pointer rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle">
            {importing ? 'Importing…' : 'Import .zip / .json'}
            <input
              type="file"
              accept=".zip,.json,application/zip,application/json"
              onChange={handleImportZip}
              disabled={importing}
              className="hidden"
            />
          </label>
          {trips.length > 0 && (
            <button
              type="button"
              onClick={handleExportAll}
              className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle"
            >
              Export all
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90"
          >
            + New Trip
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-8">
        {error && (
          <div className="mb-4 rounded-md bg-danger-soft px-3 py-2 text-xs text-danger">
            {error}
          </div>
        )}

        {showCreate && (
          <form onSubmit={handleCreateTrip} className="mb-6 border-y border-border bg-surface px-5 py-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Create a New Trip
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <input
                  autoFocus
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Trip title (e.g. Japan Autumn 2026)"
                  className="w-full rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-ink-muted">Start date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-ink-muted">End date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
                />
              </div>
              <div className="flex items-end justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-md px-3 py-1.5 text-xs text-ink-muted hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !title.trim()}
                  className="rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-surface disabled:opacity-50"
                >
                  {creating ? 'Creating…' : 'Create'}
                </button>
              </div>
            </div>
          </form>
        )}

        {loading ? (
          <div className="py-12 text-center text-xs text-ink-muted">Loading trips…</div>
        ) : trips.length === 0 ? (
          <div className="rounded-2xl border border-border bg-surface px-6 py-12 text-center shadow-2xs">
            <p className="text-base font-semibold text-ink">Plan your first trip</p>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-ink-muted">
              Organize any trip into <strong className="font-semibold text-ink">Legs → Days → Stops</strong>, attach
              bookings &amp; PDFs, and export a single travel dossier — or start with a 2-leg, 6-day sample trip.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="min-h-9 rounded-full bg-accent px-4 text-xs font-medium text-surface hover:opacity-95"
              >
                + Create First Trip
              </button>
              <button
                type="button"
                onClick={handleLoadSample}
                disabled={loadingSample}
                className="min-h-9 rounded-full border border-border bg-surface px-4 text-xs font-medium text-ink hover:border-accent disabled:opacity-50"
              >
                {loadingSample ? 'Creating sample…' : 'Create a sample Trip'}
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-border border-y border-border bg-surface">
            {trips.map((trip) => (
              <Link
                key={trip.id}
                to={`/trips/${trip.id}/itinerary`}
                className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface-subtle"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-ink">{trip.title}</span>
                    {trip.my_role && trip.my_role !== 'owner' && (
                      <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-ink-muted">
                        {trip.my_role}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-ink-muted">
                    {formatRange(trip.start_date, trip.end_date)}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={(e) => handleCopyTrip(e, trip)}
                    disabled={copyingId === trip.id}
                    className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
                  >
                    {copyingId === trip.id ? 'Copying…' : 'Copy'}
                  </button>
                  <span className="text-xs text-ink-muted">Open →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
      {showAiImport && (
        <AiJsonImportModal
          mode="create"
          onClose={() => setShowAiImport(false)}
          onCreated={(firstId) => {
            if (firstId) {
              navigate(`/trips/${firstId}/itinerary`);
            } else {
              loadTrips();
            }
          }}
        />
      )}
    </div>
  );
}
