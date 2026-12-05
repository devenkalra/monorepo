import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { makeInspectParam } from '../../workspace/tripModel';
import {
  AttachmentCarousel,
  AttachmentListRow,
  AttachmentTileCard,
  MediaViewModeToggle,
  classifyAttachment,
} from './MediaAttachmentBrowser';

const INPUT_CLS =
  'w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none';

export default function FilesTab({ vm, target, attachments, onReload, onSelectEntity }) {
  const [mode, setMode] = useState('upload');
  const [viewMode, setViewMode] = useState('tile'); // 'tile' | 'list' | 'carousel'
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [address, setAddress] = useState('');
  const [existingDocs, setExistingDocs] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const supportsDirectAttach = target.kind === 'stop' || target.kind === 'lodging';

  useEffect(() => {
    if (!supportsDirectAttach || !vm.canEdit || mode !== 'library' || !vm.raw?.id) return;
    let active = true;
    api
      .json(`/api/trips/attachments/documents/?trip=${encodeURIComponent(vm.raw.id)}`)
      .then((d) => {
        if (active) setExistingDocs(Array.isArray(d) ? d : d?.results || []);
      })
      .catch(() => {
        if (active) setExistingDocs([]);
      });
    return () => {
      active = false;
    };
  }, [supportsDirectAttach, vm.canEdit, mode, vm.raw?.id]);

  const ownerPayload = () =>
    target.kind === 'lodging' ? { lodging_id: target.entity.id } : { stop_id: target.entity.id };

  const capTitle = (val) => {
    const s = (val || '').trim();
    return s.length > 255 ? `${s.slice(0, 252)}…` : s;
  };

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
        kind: isImage ? 'picture' : 'document',
        title: capTitle(title || uploaded.filename || file.name),
        asset_id: uploaded.user_media_id,
        url: uploaded.url,
        ...ownerPayload(),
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

  const handleUrlOrLocationAttach = async (e) => {
    e.preventDefault();
    if (!supportsDirectAttach || !vm.canEdit) return;
    if (mode === 'url' && !url.trim()) return;
    if (mode === 'location' && !address.trim() && !title.trim()) return;
    setBusy(true);
    setError('');
    try {
      const trimmedUrl = url.trim();
      const trimmedAddress = address.trim();
      const payload =
        mode === 'location'
          ? {
              kind: 'location',
              title: capTitle(title || trimmedAddress),
              address: trimmedAddress.slice(0, 500),
              ...ownerPayload(),
            }
          : {
              kind: 'url',
              title: capTitle(title || trimmedUrl),
              url: trimmedUrl,
              ...ownerPayload(),
            };
      await api.json('/api/trips/attachments/', { method: 'POST', body: JSON.stringify(payload) });
      setTitle('');
      setUrl('');
      setAddress('');
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAttachExistingDoc = async (doc) => {
    if (!supportsDirectAttach || !vm.canEdit) return;
    setBusy(true);
    setError('');
    try {
      const payload = {
        kind: 'document',
        title: doc.title || 'Document',
        ...(doc.asset_id ? { asset_id: doc.asset_id } : { url: doc.url }),
        ...ownerPayload(),
      };
      await api.json('/api/trips/attachments/', { method: 'POST', body: JSON.stringify(payload) });
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUnlinkAttachment = async (attId) => {
    if (!vm.canEdit) return;
    setBusy(true);
    setError('');
    try {
      await api.json(`/api/trips/attachments/${attId}/unlink/`, { method: 'POST' });
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAttachment = async (att) => {
    if (!vm.canEdit) return;
    const label = att.title || att.address || att.url || 'this attachment';
    if (
      !window.confirm(
        `Delete "${label}" from all items in this trip and remove the uploaded file? This cannot be undone.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.json(`/api/trips/attachments/${att.id}/?delete_all=1`, { method: 'DELETE' });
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
          {/* Sub-mode switcher */}
          <div className="flex items-center gap-1 text-[11px]">
            {[
              { id: 'upload', label: 'Upload file' },
              { id: 'url', label: 'Web link' },
              { id: 'location', label: 'Location' },
              { id: 'library', label: 'Existing docs' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`rounded px-2 py-1 ${
                  mode === m.id
                    ? 'bg-accent-soft font-medium text-accent'
                    : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {mode === 'upload' && (
            <div className="space-y-2">
              <input
                className={INPUT_CLS}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Optional label (defaults to filename)"
                disabled={busy}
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
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleFileUpload(f);
                }}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-4 py-5 text-center transition-colors ${
                  dragging
                    ? 'border-accent bg-accent-soft'
                    : 'border-border bg-surface-subtle hover:border-accent'
                }`}
              >
                <span className="text-xs font-medium text-ink">
                  {busy ? 'Uploading…' : 'Drop PDF, boarding pass, or image — or click to browse'}
                </span>
                <span className="mt-1 text-[11px] text-ink-muted">
                  Stored via Media Gallery and attached to this item
                </span>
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
            </div>
          )}

          {(mode === 'url' || mode === 'location') && (
            <form onSubmit={handleUrlOrLocationAttach} className="space-y-2">
              <input
                className={INPUT_CLS}
                value={title}
                maxLength={255}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={mode === 'location' ? 'Place name (optional)' : 'Link label (optional)'}
                disabled={busy}
              />
              {mode === 'location' ? (
                <div className="flex gap-1.5">
                  <input
                    className={INPUT_CLS}
                    value={address}
                    maxLength={500}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Address or neighborhood"
                    disabled={busy}
                  />
                  <button
                    type="submit"
                    disabled={busy || (!address.trim() && !title.trim())}
                    className="shrink-0 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface disabled:opacity-50"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <div className="flex gap-1.5">
                  <input
                    type="url"
                    className={INPUT_CLS}
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://…"
                    disabled={busy}
                  />
                  <button
                    type="submit"
                    disabled={busy || !url.trim()}
                    className="shrink-0 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface disabled:opacity-50"
                  >
                    Add
                  </button>
                </div>
              )}
            </form>
          )}

          {mode === 'library' && (
            <div className="max-h-40 divide-y divide-border overflow-y-auto rounded-md border border-border bg-surface-subtle">
              {existingDocs.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-ink-muted">
                  No previously uploaded documents in this trip.
                </div>
              ) : (
                existingDocs.map((doc, idx) => (
                  <button
                    key={doc.asset_id || doc.url || idx}
                    type="button"
                    disabled={busy}
                    onClick={() => handleAttachExistingDoc(doc)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-surface"
                  >
                    <span className="truncate font-medium text-ink">{doc.title || doc.url}</span>
                    <span className="ml-2 shrink-0 text-accent">+ Attach</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {!supportsDirectAttach && (
        <p className="rounded-md bg-surface-subtle px-3 py-2 text-xs text-ink-muted">
          Files & images attach directly to Travel, Activity, Event, or Stay items. Showing rolled-up attachments below.
        </p>
      )}

      {/* Attachment Gallery & List */}
      <div className="space-y-3">
        {attachments.length > 0 && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-muted">
              {attachments.length} {attachments.length === 1 ? 'item' : 'items'}
            </span>
            <MediaViewModeToggle value={viewMode} onChange={setViewMode} />
          </div>
        )}

        {attachments.length === 0 ? (
          <p className="py-6 text-center text-xs text-ink-muted">No files, images, or links attached yet.</p>
        ) : viewMode === 'carousel' ? (
          <AttachmentCarousel
            items={attachments}
            compact
            getSubtitle={(att) => {
              const { typeLabel } = classifyAttachment(att);
              return [typeLabel, att.address, att.entityTitle].filter(Boolean).join(' · ');
            }}
            onInspectItem={
              !supportsDirectAttach && onSelectEntity
                ? (att) => {
                    if (att.entityType && att.entityId) {
                      onSelectEntity(makeInspectParam(att.entityType, att.entityId, att.stopType));
                    }
                  }
                : undefined
            }
            renderAction={(att) =>
              supportsDirectAttach && vm.canEdit ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleUnlinkAttachment(att.id)}
                    title="Unlink from this item"
                    className="text-xs text-ink-muted hover:text-accent"
                  >
                    Unlink
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteAttachment(att)}
                    title="Delete from trip & remove file"
                    className="text-xs text-ink-muted hover:text-danger"
                  >
                    Delete
                  </button>
                </div>
              ) : !supportsDirectAttach && att.entityType && att.entityId && onSelectEntity ? (
                <button
                  type="button"
                  onClick={() => onSelectEntity(makeInspectParam(att.entityType, att.entityId, att.stopType))}
                  className="text-xs text-accent hover:underline"
                >
                  Inspect
                </button>
              ) : null
            }
          />
        ) : viewMode === 'tile' ? (
          <div className="grid grid-cols-2 gap-2.5">
            {attachments.map((att) => {
              const { typeLabel } = classifyAttachment(att);
              const subtitle = [att.address, att.entityTitle].filter(Boolean).join(' · ') || typeLabel;
              return (
                <AttachmentTileCard
                  key={`${att.entityType || 'item'}-${att.entityId || '0'}-${att.id}`}
                  att={att}
                  compact
                  subtitle={subtitle}
                  action={
                    supportsDirectAttach && vm.canEdit ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleUnlinkAttachment(att.id);
                          }}
                          title="Unlink from this item"
                          className="text-[11px] font-medium text-ink-muted hover:text-accent"
                        >
                          Unlink
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteAttachment(att);
                          }}
                          title="Delete from trip & remove file"
                          className="text-[11px] font-medium text-ink-muted hover:text-danger"
                        >
                          Delete
                        </button>
                      </div>
                    ) : !supportsDirectAttach && att.entityType && att.entityId && onSelectEntity ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEntity(makeInspectParam(att.entityType, att.entityId, att.stopType));
                        }}
                        className="text-[11px] font-medium text-accent hover:underline"
                      >
                        Inspect
                      </button>
                    ) : null
                  }
                />
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {attachments.map((att) => {
              const { typeLabel } = classifyAttachment(att);
              const subtitle = [typeLabel, att.address, att.entityTitle].filter(Boolean).join(' · ');
              return (
                <AttachmentListRow
                  key={`${att.entityType || 'item'}-${att.entityId || '0'}-${att.id}`}
                  att={att}
                  compact
                  subtitle={subtitle}
                  rightSlot={
                    supportsDirectAttach && vm.canEdit ? (
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleUnlinkAttachment(att.id)}
                          title="Unlink from this item"
                          className="text-xs text-ink-muted hover:text-accent"
                        >
                          Unlink
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAttachment(att)}
                          title="Delete from trip & remove file"
                          className="text-xs text-ink-muted hover:text-danger"
                        >
                          Delete
                        </button>
                      </div>
                    ) : !supportsDirectAttach && att.entityType && att.entityId && onSelectEntity ? (
                      <button
                        type="button"
                        onClick={() => onSelectEntity(makeInspectParam(att.entityType, att.entityId, att.stopType))}
                        className="shrink-0 text-xs text-accent hover:underline"
                      >
                        Inspect
                      </button>
                    ) : null
                  }
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
