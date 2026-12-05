import React, { useEffect, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import api from '../services/api';
import { MediaTypeIcon } from '../components/inspector/MediaAttachmentBrowser';

// Wrap the .mjs worker in an application/javascript Blob URL so strict nginx
// `X-Content-Type-Options: nosniff` (without .mjs in mime.types) never blocks it.
let workerBlobUrlPromise = null;
async function ensurePdfWorker() {
  if (!workerBlobUrlPromise) {
    workerBlobUrlPromise = fetch(pdfWorkerUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`PDF worker HTTP ${res.status}`);
        return res.text();
      })
      .then((code) => URL.createObjectURL(new Blob([code], { type: 'application/javascript' })))
      .catch((err) => {
        workerBlobUrlPromise = null;
        throw err;
      });
  }
  pdfjsLib.GlobalWorkerOptions.workerSrc = await workerBlobUrlPromise;
}

// Cache rendered document payloads in memory so re-renders & toggles are instant
const DOC_CACHE = new Map();

function isSameOriginOrRelative(url) {
  if (!url) return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.origin === window.location.origin;
  } catch {
    return false;
  }
}

function guessKindFromName(str) {
  const clean = (str || '').split('?')[0].split('#')[0].toLowerCase();
  if (clean.endsWith('.pdf')) return 'pdf';
  if (/\.(png|jpe?g|webp|gif|avif|svg)$/.test(clean)) return 'image';
  if (/\.(txt|md|markdown|csv|log|json|xml|yaml|yml|ics)$/.test(clean)) return 'text';
  if (/\.(html|htm)$/.test(clean)) return 'html';
  return 'unknown';
}

function hasPdfMagicBytes(buf) {
  if (!buf || buf.byteLength < 5) return false;
  const bytes = new Uint8Array(buf, 0, 5);
  return (
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d    // -
  );
}

function stripHtmlToText(html) {
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, style, noscript').forEach((el) => el.remove());
    return (doc.body?.innerText || doc.body?.textContent || '').trim();
  } catch {
    return '';
  }
}

async function renderPdfPages(arrayBuffer, maxPages) {
  await ensurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;
  const limit = maxPages > 0 ? Math.min(totalPages, maxPages) : totalPages;
  const pages = [];

  for (let pageNum = 1; pageNum <= limit; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.6 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      pages.push({
        pageNum,
        dataUrl: canvas.toDataURL('image/jpeg', 0.92),
        width: canvas.width,
        height: canvas.height,
      });
    }
    page.cleanup?.();
  }
  await pdf.destroy?.();
  return { kind: 'pdf', pages, totalPages };
}

async function loadDocumentContent(href, title, maxPdfPages) {
  const cacheKey = `${href}::${maxPdfPages}`;
  if (DOC_CACHE.has(cacheKey)) return DOC_CACHE.get(cacheKey);

  const promise = (async () => {
    const res = isSameOriginOrRelative(href)
      ? await api.fetch(href)
      : await fetch(href);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const urlGuess = guessKindFromName(href);
    const titleGuess = guessKindFromName(title);
    const guess = urlGuess !== 'unknown' ? urlGuess : titleGuess;

    if (ct.includes('application/pdf') || guess === 'pdf') {
      const buf = await res.arrayBuffer();
      return renderPdfPages(buf, maxPdfPages);
    }

    if (ct.startsWith('image/') || guess === 'image') {
      return { kind: 'image', href };
    }

    if (
      ct.startsWith('text/plain') ||
      ct.includes('markdown') ||
      ct.includes('csv') ||
      ct.includes('application/json') ||
      guess === 'text'
    ) {
      const text = await res.text();
      return { kind: 'text', text: text.slice(0, 40000), truncated: text.length > 40000 };
    }

    if (ct.includes('text/html') || guess === 'html') {
      const rawHtml = await res.text();
      const text = stripHtmlToText(rawHtml);
      if (!text) return { kind: 'fallback' };
      return { kind: 'text', text: text.slice(0, 40000), truncated: text.length > 40000 };
    }

    // Fallback check for binary/octet-stream endpoints that actually serve a PDF
    const buf = await res.arrayBuffer();
    if (hasPdfMagicBytes(buf)) {
      return renderPdfPages(buf, maxPdfPages);
    }

    return { kind: 'fallback' };
  })();

  DOC_CACHE.set(cacheKey, promise);
  try {
    return await promise;
  } catch (err) {
    DOC_CACHE.delete(cacheKey);
    throw err;
  }
}

export default function InlineDocumentEmbed({ att, href, maxPdfPages = 0 }) {
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });
  const title = att?.title || 'Document';

  useEffect(() => {
    if (!href) {
      setState({ status: 'fallback', data: null, error: '' });
      return undefined;
    }
    let active = true;
    setState({ status: 'loading', data: null, error: '' });
    loadDocumentContent(href, title, maxPdfPages)
      .then((data) => {
        if (!active) return;
        setState({ status: data.kind === 'fallback' ? 'fallback' : 'ready', data, error: '' });
      })
      .catch((err) => {
        if (!active) return;
        setState({ status: 'fallback', data: null, error: err?.message || 'Unable to embed' });
      });
    return () => {
      active = false;
    };
  }, [href, title, maxPdfPages]);

  return (
    <div className="mt-2.5 overflow-hidden rounded-xl border border-amber-200/90 bg-surface">
      {/* Document Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/70 bg-amber-50/70 px-3 py-1.5 print:break-after-avoid">
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-amber-950">
          <MediaTypeIcon typeKey="document" className="h-3.5 w-3.5 shrink-0 text-amber-700" />
          <span className="truncate">{title}</span>
          {state.status === 'ready' && state.data?.kind === 'pdf' && (
            <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
              {state.data.totalPages} {state.data.totalPages === 1 ? 'page' : 'pages'}
            </span>
          )}
        </div>
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-[11px] font-medium text-accent hover:underline"
          >
            Open original ↗
          </a>
        )}
      </div>

      {/* Body */}
      {state.status === 'loading' && (
        <div className="px-3 py-3 text-xs text-ink-muted">Loading document preview…</div>
      )}

      {state.status === 'fallback' && (
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs text-ink-muted">
          <span>
            Inline preview unavailable for this file format
            {state.error ? ` (${state.error})` : ''}.
          </span>
          {href && (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 font-medium text-accent hover:underline"
            >
              Download / View ↗
            </a>
          )}
        </div>
      )}

      {state.status === 'ready' && state.data?.kind === 'pdf' && (
        <div className="divide-y divide-border bg-surface-subtle/40">
          {state.data.pages.map((p) => (
            <div key={p.pageNum} className="p-2 sm:p-3 print:break-inside-avoid">
              {state.data.totalPages > 1 && (
                <div className="mb-1 text-right text-[10px] font-medium text-ink-muted">
                  {title} — Page {p.pageNum} of {state.data.totalPages}
                </div>
              )}
              <img
                src={p.dataUrl}
                alt={`${title} page ${p.pageNum}`}
                className="mx-auto block w-full max-w-full rounded border border-border/80 bg-white shadow-2xs print:shadow-none"
              />
            </div>
          ))}
          {state.data.totalPages > state.data.pages.length && (
            <div className="px-3 py-2 text-center text-[11px] text-ink-muted">
              Showing {state.data.pages.length} of {state.data.totalPages} pages ·{' '}
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-accent hover:underline"
              >
                Open full PDF ↗
              </a>
            </div>
          )}
        </div>
      )}

      {state.status === 'ready' && state.data?.kind === 'image' && (
        <div className="p-2 sm:p-3 print:break-inside-avoid">
          <img
            src={state.data.href}
            alt={title}
            className="mx-auto block max-h-[780px] w-auto max-w-full rounded border border-border/80 bg-white"
          />
        </div>
      )}

      {state.status === 'ready' && state.data?.kind === 'text' && (
        <div className="p-3 sm:p-4">
          <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-ink">
            {state.data.text}
          </pre>
          {state.data.truncated && (
            <p className="mt-2 text-[11px] italic text-ink-muted">
              Content truncated — open original for the full document.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
