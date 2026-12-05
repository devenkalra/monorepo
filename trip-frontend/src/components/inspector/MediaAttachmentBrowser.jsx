import React, { useEffect, useState } from 'react';

export function classifyAttachment(att) {
  const href = att?.resolved_url || att?.url || att?.file_url || '';
  const kind = (att?.kind || '').toLowerCase();
  const isImage =
    kind === 'image' ||
    kind === 'picture' ||
    /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(href) ||
    /\/places\/photo\//i.test(href);
  const isLocation = kind === 'location';
  const isUrl = kind === 'url';
  const isDocument = !isImage && !isLocation && !isUrl;

  let typeKey = 'document';
  let typeLabel = 'Document';
  if (isImage) {
    typeKey = 'image';
    typeLabel = 'Image';
  } else if (isLocation) {
    typeKey = 'location';
    typeLabel = 'Map';
  } else if (isUrl) {
    typeKey = 'url';
    typeLabel = 'Link';
  }

  return { href, kind, isImage, isLocation, isUrl, isDocument, typeKey, typeLabel };
}

export function MediaTypeIcon({ typeKey, className = 'h-5 w-5' }) {
  if (typeKey === 'location') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
        <path
          d="M12 21s7-5.686 7-11a7 7 0 1 0-14 0c0 5.314 7 11 7 11Z"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="10" r="2.5" />
      </svg>
    );
  }
  if (typeKey === 'url') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
        <path
          d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 1 0-7.07-7.07L11.4 4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 0 0 7.07 7.07l1.42-1.42"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (typeKey === 'image') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="8.5" cy="9.5" r="1.5" />
        <path d="m21 15-4.5-4.5L7 20" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  // document
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path
        d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M14 3v5h5M9 13h6M9 17h4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const BADGE_TONES = {
  location: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  document: 'border-amber-200 bg-amber-50 text-amber-700',
  url: 'border-sky-200 bg-sky-50 text-sky-700',
  image: 'border-teal-200 bg-teal-50 text-teal-700',
};

export function AttachmentTypeThumb({ att, size = 'md' }) {
  const { href, isImage, typeKey, typeLabel } = classifyAttachment(att);
  const dim = size === 'sm' ? 'h-8 w-8 rounded-md' : 'h-10 w-10 rounded-lg';
  const iconDim = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';

  if (isImage && href) {
    return (
      <img
        src={href}
        alt={att.title || 'Image'}
        loading="lazy"
        className={`${dim} shrink-0 border border-border object-cover bg-surface-subtle`}
      />
    );
  }

  return (
    <div
      title={typeLabel}
      className={`${dim} flex shrink-0 items-center justify-center border ${
        BADGE_TONES[typeKey] || BADGE_TONES.document
      }`}
    >
      <MediaTypeIcon typeKey={typeKey} className={iconDim} />
    </div>
  );
}

export function MediaViewModeToggle({ value, onChange }) {
  const modes = [
    {
      id: 'tile',
      label: 'Tile',
      icon: (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-3.5 w-3.5">
          <rect x="2" y="2" width="5" height="5" rx="1" />
          <rect x="9" y="2" width="5" height="5" rx="1" />
          <rect x="2" y="9" width="5" height="5" rx="1" />
          <rect x="9" y="9" width="5" height="5" rx="1" />
        </svg>
      ),
    },
    {
      id: 'list',
      label: 'List',
      icon: (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-3.5 w-3.5">
          <path d="M5.5 4h8.5M5.5 8h8.5M5.5 12h8.5" strokeLinecap="round" />
          <circle cx="2.5" cy="4" r="1" fill="currentColor" stroke="none" />
          <circle cx="2.5" cy="8" r="1" fill="currentColor" stroke="none" />
          <circle cx="2.5" cy="12" r="1" fill="currentColor" stroke="none" />
        </svg>
      ),
    },
    {
      id: 'carousel',
      label: 'Carousel',
      icon: (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-3.5 w-3.5">
          <rect x="3.5" y="3" width="9" height="10" rx="1.2" />
          <path d="M1.5 5v6M14.5 5v6" strokeLinecap="round" />
        </svg>
      ),
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="Media layout mode"
      className="inline-flex items-center rounded-lg border border-border bg-surface-subtle p-0.5"
    >
      {modes.map((m) => {
        const active = value === m.id;
        return (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(m.id)}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
              active
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {m.icon}
            <span>{m.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function AttachmentTileCard({
  att,
  isSelected = false,
  subtitle,
  onClick,
  action,
  compact = false,
}) {
  const { href, isImage, typeKey, typeLabel } = classifyAttachment(att);
  const title = att.title || att.address || att.url || 'Untitled attachment';

  return (
    <div
      onClick={onClick}
      className={`group flex min-w-0 flex-col overflow-hidden rounded-xl border bg-surface transition-colors ${
        onClick ? 'cursor-pointer' : ''
      } ${
        isSelected
          ? 'border-accent ring-1 ring-accent/30'
          : 'border-border hover:border-ink/30'
      }`}
    >
      <div className={`relative w-full overflow-hidden bg-surface-subtle ${compact ? 'h-24' : 'h-32'}`}>
        {isImage && href ? (
          <img
            src={href}
            alt={title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <div
            className={`flex h-full w-full flex-col items-center justify-center gap-1.5 ${
              typeKey === 'location'
                ? 'bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-700'
                : typeKey === 'url'
                ? 'bg-gradient-to-br from-sky-50 to-indigo-50 text-sky-700'
                : 'bg-gradient-to-br from-amber-50 to-orange-50 text-amber-700'
            }`}
          >
            <MediaTypeIcon typeKey={typeKey} className="h-7 w-7" />
            <span className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
              {typeLabel}
            </span>
          </div>
        )}
        <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
          {typeLabel}
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-2.5">
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="line-clamp-2 text-xs font-medium leading-snug text-accent hover:underline"
          >
            {title}
          </a>
        ) : (
          <div className="line-clamp-2 text-xs font-medium leading-snug text-ink">{title}</div>
        )}
        {subtitle && (
          <div className="mt-1 truncate text-[11px] text-ink-muted">{subtitle}</div>
        )}
        {action && <div className="mt-auto pt-2">{action}</div>}
      </div>
    </div>
  );
}

export function AttachmentListRow({
  att,
  isSelected = false,
  subtitle,
  onClick,
  rightSlot,
  compact = false,
}) {
  const { href } = classifyAttachment(att);
  const title = att.title || att.address || att.url || 'Untitled attachment';

  return (
    <div
      onClick={onClick}
      className={`flex items-center justify-between gap-3 transition-colors ${
        compact ? 'px-1 py-2' : 'min-h-12 px-3.5 py-2.5'
      } ${onClick ? 'cursor-pointer' : ''} ${
        isSelected ? 'bg-accent-soft' : onClick ? 'hover:bg-surface-subtle' : ''
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <AttachmentTypeThumb att={att} size={compact ? 'sm' : 'md'} />
        <div className="min-w-0 flex-1">
          {href ? (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className={`block truncate font-medium text-accent hover:underline ${
                compact ? 'text-xs' : 'text-sm'
              }`}
            >
              {title}
            </a>
          ) : (
            <div className={`truncate font-medium text-ink ${compact ? 'text-xs' : 'text-sm'}`}>
              {title}
            </div>
          )}
          {subtitle && (
            <div className={`mt-0.5 truncate text-ink-muted ${compact ? 'text-[11px]' : 'text-xs'}`}>
              {subtitle}
            </div>
          )}
        </div>
      </div>
      {rightSlot}
    </div>
  );
}

export function AttachmentCarousel({
  items,
  getSubtitle,
  onInspectItem,
  renderAction,
  compact = false,
}) {
  const [idx, setIdx] = useState(0);
  const firstId = items[0]?.id;

  useEffect(() => {
    setIdx(0);
  }, [firstId]);

  useEffect(() => {
    if (idx >= items.length) setIdx(Math.max(0, items.length - 1));
  }, [items.length, idx]);

  if (!items.length) return null;

  const current = items[Math.min(idx, items.length - 1)];
  const { href, isImage, typeKey, typeLabel } = classifyAttachment(current);
  const title = current.title || current.address || current.url || 'Untitled attachment';
  const subtitle = getSubtitle ? getSubtitle(current) : '';
  const hasMultiple = items.length > 1;

  const step = (delta) => {
    if (!hasMultiple) return;
    setIdx((prev) => (prev + delta + items.length) % items.length);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      {/* Main stage */}
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden bg-surface-subtle ${
          compact ? 'h-56' : 'h-72 sm:h-80'
        }`}
      >
        {isImage && href ? (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="flex h-full w-full items-center justify-center bg-black/5"
          >
            <img
              src={href}
              alt={title}
              className="h-full w-full object-contain"
            />
          </a>
        ) : (
          <div className="flex max-w-md flex-col items-center justify-center px-12 text-center">
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-2xl border ${
                BADGE_TONES[typeKey] || BADGE_TONES.document
              }`}
            >
              <MediaTypeIcon typeKey={typeKey} className="h-7 w-7" />
            </div>
            <div className="mt-3 line-clamp-2 text-sm font-semibold text-ink">{title}</div>
            {current.address && (
              <div className="mt-1 line-clamp-2 text-xs text-ink-muted">{current.address}</div>
            )}
            {href && (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-surface hover:opacity-90"
              >
                Open {typeLabel.toLowerCase()} ↗
              </a>
            )}
          </div>
        )}

        <span className="absolute left-2.5 top-2.5 rounded-full bg-black/60 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
          {typeLabel}
        </span>

        {hasMultiple && (
          <>
            <button
              type="button"
              aria-label="Previous item"
              onClick={() => step(-1)}
              className="absolute left-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-lg font-semibold text-white backdrop-blur-xs hover:bg-black/80"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Next item"
              onClick={() => step(1)}
              className="absolute right-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-lg font-semibold text-white backdrop-blur-xs hover:bg-black/80"
            >
              ›
            </button>
            <div className="absolute bottom-2.5 right-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-xs font-medium tabular-nums text-white backdrop-blur-xs">
              {idx + 1} / {items.length}
            </div>
          </>
        )}
      </div>

      {/* Caption & actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3.5 py-2.5">
        <div
          onClick={() => onInspectItem?.(current)}
          className={`min-w-0 flex-1 ${onInspectItem ? 'cursor-pointer' : ''}`}
        >
          {href ? (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="block truncate text-sm font-medium text-accent hover:underline"
            >
              {title}
            </a>
          ) : (
            <div className="truncate text-sm font-medium text-ink">{title}</div>
          )}
          {subtitle && <div className="mt-0.5 truncate text-xs text-ink-muted">{subtitle}</div>}
        </div>
        {renderAction && <div className="flex shrink-0 items-center gap-2">{renderAction(current)}</div>}
      </div>

      {/* Filmstrip thumbnails */}
      {hasMultiple && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-border bg-surface-subtle/70 px-3 py-2">
          {items.map((item, i) => {
            const active = i === idx;
            return (
              <button
                key={`${item.entityType || 'item'}-${item.entityId || '0'}-${item.id ?? i}`}
                type="button"
                onClick={() => setIdx(i)}
                aria-label={`View ${item.title || `item ${i + 1}`}`}
                className={`shrink-0 rounded-lg p-0.5 transition-all ${
                  active ? 'ring-2 ring-accent' : 'opacity-65 hover:opacity-100'
                }`}
              >
                <AttachmentTypeThumb att={item} size="sm" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
