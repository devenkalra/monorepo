import React, { useMemo, useState } from 'react';
import api from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';

const INPUT_CLS =
  'w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none';

function formatTimestamp(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function CommentsTab({ vm, target, threads, onReload }) {
  const { user } = useAuth();
  const currentUserId = user?.id ?? null;
  const [statusFilter, setStatusFilter] = useState('open');
  const [body, setBody] = useState('');
  const [replyDrafts, setReplyDrafts] = useState({});
  const [replyOpenId, setReplyOpenId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editBody, setEditBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const openCount = useMemo(() => threads.filter((t) => !t.resolved).length, [threads]);
  const resolvedCount = useMemo(() => threads.filter((t) => t.resolved).length, [threads]);

  const visibleThreads = useMemo(() => {
    if (statusFilter === 'open') return threads.filter((t) => !t.resolved);
    if (statusFilter === 'resolved') return threads.filter((t) => t.resolved);
    return threads;
  }, [threads, statusFilter]);

  const postComment = async (e) => {
    e.preventDefault();
    if (!body.trim()) return;
    setSaving(true);
    setError('');
    try {
      const payload = { trip_id: vm.raw.id, body: body.trim() };
      if (target.kind === 'leg') payload.leg_id = target.entity.id;
      else if (target.kind === 'day') payload.day_id = target.entity.id;
      else if (target.kind === 'stop') payload.stop_id = target.entity.id;
      else if (target.kind === 'lodging') payload.lodging_id = target.entity.id;
      await api.json('/api/trips/comments/', { method: 'POST', body: JSON.stringify(payload) });
      setBody('');
      if (statusFilter === 'resolved') setStatusFilter('open');
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const postReply = async (e, rootId) => {
    e.preventDefault();
    const text = (replyDrafts[rootId] || '').trim();
    if (!text) return;
    setSaving(true);
    setError('');
    try {
      await api.json('/api/trips/comments/', {
        method: 'POST',
        body: JSON.stringify({ trip_id: vm.raw.id, parent_id: rootId, body: text }),
      });
      setReplyDrafts((d) => ({ ...d, [rootId]: '' }));
      setReplyOpenId(null);
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async (e, commentId) => {
    e.preventDefault();
    if (!editBody.trim()) return;
    setSaving(true);
    setError('');
    try {
      await api.json(`/api/trips/comments/${commentId}/`, {
        method: 'PATCH',
        body: JSON.stringify({ body: editBody.trim() }),
      });
      setEditingId(null);
      setEditBody('');
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleResolve = async (thread) => {
    setSaving(true);
    setError('');
    try {
      const endpoint = thread.resolved ? 'reopen' : 'resolve';
      await api.json(`/api/trips/comments/${thread.id}/${endpoint}/`, { method: 'POST' });
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteComment = async (commentId) => {
    if (!window.confirm('Delete this comment?')) return;
    setSaving(true);
    setError('');
    try {
      await api.json(`/api/trips/comments/${commentId}/`, { method: 'DELETE' });
      await onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && <p className="rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{error}</p>}

      {/* Composer (available to authenticated owner / editor / viewer; hidden on public read-only) */}
      {vm.canComment ? (
        <form onSubmit={postComment} className="space-y-2">
          <textarea
            rows={2}
            className={INPUT_CLS}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={`Add a comment on ${target.title}…`}
          />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1 text-[11px]">
              {[
                { id: 'open', label: `Open (${openCount})` },
                { id: 'resolved', label: `Resolved (${resolvedCount})` },
                { id: 'all', label: `All (${threads.length})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`rounded px-2 py-0.5 ${
                    statusFilter === f.id
                      ? 'bg-accent-soft font-medium text-accent'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={saving || !body.trim()}
              className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Posting…' : 'Post'}
            </button>
          </div>
        </form>
      ) : (
        <div className="flex items-center gap-1 text-[11px]">
          {[
            { id: 'open', label: `Open (${openCount})` },
            { id: 'resolved', label: `Resolved (${resolvedCount})` },
            { id: 'all', label: `All (${threads.length})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded px-2 py-0.5 ${
                statusFilter === f.id
                  ? 'bg-accent-soft font-medium text-accent'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* Chronological Thread List */}
      <div className="divide-y divide-border border-t border-border">
        {visibleThreads.length === 0 && (
          <p className="py-6 text-center text-xs text-ink-muted">
            {threads.length === 0
              ? 'No comments yet for this item.'
              : `No ${statusFilter} threads.`}
          </p>
        )}

        {visibleThreads.map((thread) => {
          const isAuthor = currentUserId != null && thread.author === currentUserId;
          const canToggleResolve = vm.canEdit || isAuthor;
          const canDeleteThread = vm.isOwner || isAuthor;
          return (
            <div key={thread.id} className={`py-3 ${thread.resolved ? 'opacity-65' : ''}`}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0 truncate">
                  <span className="font-semibold text-ink">
                    {thread.author_label || thread.author_name || thread.author_username || 'Traveler'}
                  </span>
                  {thread.created_at && (
                    <span className="ml-1.5 text-[11px] text-ink-muted">
                      {formatTimestamp(thread.created_at)}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2 text-[11px] text-ink-muted">
                  {canToggleResolve && (
                    <button type="button" onClick={() => toggleResolve(thread)} className="hover:text-accent">
                      {thread.resolved ? 'Reopen' : 'Resolve'}
                    </button>
                  )}
                  {vm.canComment && (
                    <button
                      type="button"
                      onClick={() => setReplyOpenId(replyOpenId === thread.id ? null : thread.id)}
                      className="hover:text-ink"
                    >
                      Reply
                    </button>
                  )}
                  {isAuthor && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(thread.id);
                        setEditBody(thread.body);
                      }}
                      className="hover:text-ink"
                    >
                      Edit
                    </button>
                  )}
                  {canDeleteThread && (
                    <button type="button" onClick={() => deleteComment(thread.id)} className="hover:text-danger">
                      Delete
                    </button>
                  )}
                </div>
              </div>

              {editingId === thread.id ? (
                <form onSubmit={(e) => saveEdit(e, thread.id)} className="mt-1.5 space-y-1.5">
                  <textarea
                    rows={2}
                    className={INPUT_CLS}
                    value={editBody}
                    onChange={(e) => setEditBody(e.target.value)}
                    autoFocus
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-2 py-1 text-xs text-ink-muted hover:text-ink"
                    >
                      Cancel
                    </button>
                    <button type="submit" disabled={saving} className="rounded bg-accent px-2.5 py-1 text-xs font-medium text-surface">
                      Save
                    </button>
                  </div>
                </form>
              ) : (
                <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{thread.body}</p>
              )}

              {(thread.replies || []).length > 0 && (
                <div className="mt-2 space-y-2 border-l-2 border-border pl-3">
                  {thread.replies.map((r) => {
                    const isReplyAuthor = currentUserId != null && r.author === currentUserId;
                    const canDeleteReply = vm.isOwner || isReplyAuthor;
                    return (
                      <div key={r.id}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-ink">
                            {r.author_label || r.author_name || r.author_username || 'Traveler'}
                            {r.created_at && (
                              <span className="ml-1.5 text-[11px] font-normal text-ink-muted">
                                {formatTimestamp(r.created_at)}
                              </span>
                            )}
                          </span>
                          {canDeleteReply && (
                            <button
                              type="button"
                              onClick={() => deleteComment(r.id)}
                              className="text-[11px] text-ink-muted hover:text-danger"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                        <p className="mt-0.5 whitespace-pre-wrap text-xs text-ink">{r.body}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              {vm.canComment && replyOpenId === thread.id && (
                <form onSubmit={(e) => postReply(e, thread.id)} className="mt-2 flex gap-1.5">
                  <input
                    className={INPUT_CLS}
                    value={replyDrafts[thread.id] || ''}
                    onChange={(e) => setReplyDrafts((d) => ({ ...d, [thread.id]: e.target.value }))}
                    placeholder="Write a reply…"
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="shrink-0 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-surface"
                  >
                    Send
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
