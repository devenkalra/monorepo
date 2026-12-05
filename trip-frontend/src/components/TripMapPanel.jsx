import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import api from '../services/api';
import { formatShortDate, formatTime12h } from '../workspace/tripModel';

const DAY_COLORS = [
  '#0f766e', // teal
  '#2563eb', // blue
  '#d97706', // amber
  '#7c3aed', // violet
  '#e11d48', // rose
  '#059669', // emerald
  '#ea580c', // orange
  '#0284c7', // sky
];

const LODGING_COLOR = '#4f46e5';

const BASE_LAYER_STORAGE_KEY = 'trip_map_base_layer';

// Session-wide MapLibre singleton: created at most once per browser session and reused
// across map open/close toggles, tab switches, and different trips.
let sessionMapSingleton = null;

function getOrCreateSessionMap(initialLayer = 'map') {
  if (sessionMapSingleton) return sessionMapSingleton;
  const hostEl = document.createElement('div');
  hostEl.style.width = '100%';
  hostEl.style.height = '100%';
  const map = new maplibregl.Map({
    container: hostEl,
    style: buildMapStyle(initialLayer),
    center: [0, 20],
    zoom: 1.5,
    maxZoom: 20,
    attributionControl: true,
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  const entry = { map, hostEl, styleReady: false, listeners: new Set() };
  const markReady = () => {
    if (entry.styleReady) return;
    entry.styleReady = true;
    entry.listeners.forEach((fn) => fn());
    entry.listeners.clear();
  };
  map.on('style.load', markReady);
  map.on('load', markReady);
  sessionMapSingleton = entry;
  return entry;
}

function buildMapStyle(initialLayer = 'map') {
  const isSat = initialLayer === 'satellite';
  return {
    version: 8,
    sources: {
      'google-roadmap': {
        type: 'raster',
        tiles: ['/api/trips/map/tiles/roadmap/{z}/{x}/{y}/'],
        tileSize: 256,
        maxzoom: 20,
        attribution: 'Map data © Google',
      },
      'google-satellite': {
        type: 'raster',
        tiles: ['/api/trips/map/tiles/satellite/{z}/{x}/{y}/'],
        tileSize: 256,
        maxzoom: 20,
        attribution: 'Imagery © Google',
      },
    },
    layers: [
      {
        id: 'layer-street',
        type: 'raster',
        source: 'google-roadmap',
        layout: { visibility: isSat ? 'none' : 'visible' },
      },
      {
        id: 'layer-satellite',
        type: 'raster',
        source: 'google-satellite',
        layout: { visibility: isSat ? 'visible' : 'none' },
      },
    ],
  };
}

function parseCoord(val) {
  if (val == null || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function parseMapScope(raw) {
  if (!raw) return null;
  if (raw === 'trip') return { scope: 'trip', targetId: null, key: 'trip' };
  const [scope, idStr] = String(raw).split(':');
  const targetId = Number(idStr);
  if ((scope === 'leg' || scope === 'day') && Number.isFinite(targetId) && targetId > 0) {
    return { scope, targetId, key: `${scope}:${targetId}` };
  }
  return { scope: 'trip', targetId: null, key: 'trip' };
}

export default function TripMapPanel({
  vm,
  mapScope,
  visible = true,
  onChangeScope,
  onClose,
  onInspect,
  onReload,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const activePopupRef = useRef(null);
  const geocodedScopesRef = useRef(new Set());
  const onInspectRef = useRef(onInspect);
  onInspectRef.current = onInspect;
  const lastFitKeyRef = useRef('');
  const [mapMounted, setMapMounted] = useState(false);
  const [styleReady, setStyleReady] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [focusedPinId, setFocusedPinId] = useState(null);
  const [baseLayer, setBaseLayer] = useState(() => {
    try {
      return localStorage.getItem(BASE_LAYER_STORAGE_KEY) === 'satellite' ? 'satellite' : 'map';
    } catch {
      return 'map';
    }
  });

  const parsed = useMemo(() => parseMapScope(mapScope), [mapScope]);

  // Resolve active days, pins, route lines, and whether any item still needs geocoding
  const mapData = useMemo(() => {
    if (!vm || !parsed) {
      return { title: 'Map', subtitle: '', pins: [], routes: [], needsGeocode: false };
    }

    let scopedDays = vm.days;
    let title = vm.raw?.title || 'Trip Map';
    let subtitle = 'All days';

    if (parsed.scope === 'leg' && parsed.targetId) {
      const leg = vm.legById.get(parsed.targetId);
      scopedDays = vm.daysByLegId.get(parsed.targetId) || [];
      title = leg ? leg.title : 'Leg Map';
      subtitle = leg?.destination || `${scopedDays.length} ${scopedDays.length === 1 ? 'day' : 'days'}`;
    } else if (parsed.scope === 'day' && parsed.targetId) {
      const day = vm.dayById.get(parsed.targetId);
      scopedDays = day ? [day] : [];
      const dayIndex = vm.days.findIndex((d) => d.id === parsed.targetId);
      title = day ? `Day ${dayIndex + 1}${day.title ? ` — ${day.title}` : ''}` : 'Day Map';
      subtitle = day ? formatShortDate(day.date) : '';
    }

    const pins = [];
    const routes = [];
    const seenLodgingIds = new Set();
    const pendingItems = [];

    const dayIndexMap = new Map();
    vm.days.forEach((d, idx) => dayIndexMap.set(d.id, idx));

    for (const day of scopedDays) {
      const dayIdx = dayIndexMap.get(day.id) ?? 0;
      const color = DAY_COLORS[dayIdx % DAY_COLORS.length];
      const dayCoords = [];
      let stopNum = 0;

      for (const stop of day.stops || []) {
        stopNum += 1;
        const lat = parseCoord(stop.lat);
        const lng = parseCoord(stop.lng);
        const arrLat = parseCoord(stop.arrive_lat);
        const arrLng = parseCoord(stop.arrive_lng);

        if ((stop.loc || '').trim() && (lat == null || lng == null)) {
          pendingItems.push(`stop:${stop.id}:${stop.loc.trim()}`);
        }
        if (stop.stop_type === 'travel' && (stop.arrive_loc || '').trim() && (arrLat == null || arrLng == null)) {
          pendingItems.push(`stop-arr:${stop.id}:${stop.arrive_loc.trim()}`);
        }

        if (lat != null && lng != null) {
          dayCoords.push([lng, lat]);
          pins.push({
            id: `stop-${stop.id}`,
            entityType: 'stop',
            entityId: stop.id,
            lat,
            lng,
            color,
            label: String(stopNum),
            isLodging: false,
            title: stop.title,
            meta: [
              `Day ${dayIdx + 1}`,
              stop.start_time ? formatTime12h(String(stop.start_time).slice(0, 5)) : '',
            ]
              .filter(Boolean)
              .join(' · '),
            address: stop.loc || '',
          });
        }

        if (stop.stop_type === 'travel' && arrLat != null && arrLng != null) {
          dayCoords.push([arrLng, arrLat]);
          if (lat != null && lng != null) {
            routes.push({
              coords: [
                [lng, lat],
                [arrLng, arrLat],
              ],
              color,
              dashed: true,
            });
          }
          pins.push({
            id: `stop-arr-${stop.id}`,
            entityType: 'stop',
            entityId: stop.id,
            lat: arrLat,
            lng: arrLng,
            color,
            label: '→',
            isLodging: false,
            title: `${stop.title} (Arrival)`,
            meta: `Day ${dayIdx + 1}`,
            address: stop.arrive_loc || '',
          });
        }
      }

      if (dayCoords.length >= 2) {
        routes.push({ coords: dayCoords, color, dashed: false });
      }

      for (const stay of vm.lodgingsByDayId.get(day.id) || []) {
        if (seenLodgingIds.has(stay.id)) continue;
        seenLodgingIds.add(stay.id);
        const lat = parseCoord(stay.lat);
        const lng = parseCoord(stay.lng);
        if ((stay.address || stay.name || '').trim() && (lat == null || lng == null)) {
          pendingItems.push(`lodging:${stay.id}:${(stay.address || stay.name || '').trim()}`);
        }
        if (lat != null && lng != null) {
          pins.push({
            id: `lodging-${stay.id}`,
            entityType: 'lodging',
            entityId: stay.id,
            lat,
            lng,
            color: LODGING_COLOR,
            label: 'H',
            isLodging: true,
            title: stay.name,
            meta: 'Lodging',
            address: stay.address || '',
          });
        }
      }
    }

    // Fallback: if viewing a leg or trip with no geocoded stops yet, check leg coordinates
    if (pins.length === 0) {
      const targetLegs =
        parsed.scope === 'leg' && parsed.targetId
          ? [vm.legById.get(parsed.targetId)].filter(Boolean)
          : parsed.scope === 'trip'
            ? vm.legs
            : [];
      for (const leg of targetLegs) {
        const lat = parseCoord(leg.lat);
        const lng = parseCoord(leg.lng);
        if ((leg.destination || leg.title || '').trim() && (lat == null || lng == null)) {
          pendingItems.push(`leg:${leg.id}:${(leg.destination || leg.title || '').trim()}`);
        }
        if (lat != null && lng != null) {
          pins.push({
            id: `leg-${leg.id}`,
            entityType: 'leg',
            entityId: leg.id,
            lat,
            lng,
            color: '#0f766e',
            label: '★',
            isLodging: false,
            title: leg.title,
            meta: 'Leg',
            address: leg.destination || '',
          });
        }
      }
    }

    // Spread pins that share identical coordinates in a tiny ~20m ring so none are hidden underneath another
    const coordCounts = new Map();
    for (const pin of pins) {
      const key = `${pin.lat.toFixed(5)},${pin.lng.toFixed(5)}`;
      const idx = coordCounts.get(key) || 0;
      coordCounts.set(key, idx + 1);
      if (idx > 0) {
        const angle = (idx * 2 * Math.PI) / 6;
        const radius = 0.00022 * Math.ceil(idx / 6);
        pin.lat = pin.lat + radius * Math.cos(angle);
        pin.lng = pin.lng + radius * Math.sin(angle);
      }
    }

    const pendingSig = pendingItems.sort().join('|');
    return { title, subtitle, pins, routes, needsGeocode: pendingItems.length > 0, pendingSig };
  }, [vm, parsed]);

  // Lazy batch geocode whenever the visible scope has newly un-geocoded locations
  useEffect(() => {
    if (!visible || !vm?.raw?.id || !parsed || !mapData.needsGeocode || !mapData.pendingSig) return;
    const attemptKey = `${vm.raw.id}:${parsed.key}:${mapData.pendingSig}`;
    if (geocodedScopesRef.current.has(attemptKey)) return;
    geocodedScopesRef.current.add(attemptKey);

    let cancelled = false;
    setGeocoding(true);
    api
      .json(`/api/trips/trips/${vm.raw.id}/geocode/`, {
        method: 'POST',
        body: JSON.stringify({
          scope: parsed.scope,
          target_id: parsed.targetId,
        }),
      })
      .then((res) => {
        if (!cancelled && res?.geocoded > 0) {
          onReload?.();
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setGeocoding(false);
      });

    return () => {
      cancelled = true;
    };
  }, [visible, vm?.raw?.id, parsed?.key, mapData.needsGeocode, mapData.pendingSig]);

  // Attach the session-wide singleton MapLibre instance (created once per session & reused)
  useEffect(() => {
    const slot = containerRef.current;
    if (!slot) return undefined;

    const singleton = getOrCreateSessionMap(baseLayer);
    const { map, hostEl } = singleton;
    if (hostEl.parentNode !== slot) {
      slot.appendChild(hostEl);
    }

    mapRef.current = map;
    setMapMounted(true);

    const onReady = () => setStyleReady(true);
    if (singleton.styleReady || map.isStyleLoaded()) {
      singleton.styleReady = true;
      setStyleReady(true);
    } else {
      singleton.listeners.add(onReady);
    }

    const raf = requestAnimationFrame(() => map.resize());
    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(slot);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      singleton.listeners.delete(onReady);
      activePopupRef.current?.remove();
      activePopupRef.current = null;
      markersRef.current.forEach((item) => item.marker.remove());
      markersRef.current = [];
      // Keep the singleton map alive for the rest of the browser session; only detach its DOM host
      if (hostEl.parentNode === slot) {
        slot.removeChild(hostEl);
      }
      mapRef.current = null;
      lastFitKeyRef.current = '';
      setMapMounted(false);
    };
  }, []);

  // Recalculate map dimensions when unhidden
  useEffect(() => {
    if (!visible || !mapRef.current) return undefined;
    const raf = requestAnimationFrame(() => {
      mapRef.current?.resize();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible]);

  // Toggle street vs satellite base layers instantly without reloading the style or markers
  useEffect(() => {
    try {
      localStorage.setItem(BASE_LAYER_STORAGE_KEY, baseLayer);
    } catch {}
    const map = mapRef.current;
    if (!map || !styleReady) return;
    const isSat = baseLayer === 'satellite';
    try {
      if (map.getLayer('layer-street')) {
        map.setLayoutProperty('layer-street', 'visibility', isSat ? 'none' : 'visible');
      }
      if (map.getLayer('layer-satellite')) {
        map.setLayoutProperty('layer-satellite', 'visibility', isSat ? 'visible' : 'none');
      }
    } catch {}
  }, [baseLayer, styleReady]);

  // Sync GeoJSON route lines once the map style is ready (isolated so it can never block markers)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;

    const routeFeatures = mapData.routes.map((r, idx) => ({
      type: 'Feature',
      properties: { color: r.color, dashed: r.dashed ? 1 : 0, idx },
      geometry: { type: 'LineString', coordinates: r.coords },
    }));
    const geojson = { type: 'FeatureCollection', features: routeFeatures };

    try {
      if (map.getSource('trip-routes')) {
        map.getSource('trip-routes').setData(geojson);
      } else {
        map.addSource('trip-routes', { type: 'geojson', data: geojson });
        map.addLayer({
          id: 'trip-routes-solid',
          type: 'line',
          source: 'trip-routes',
          filter: ['==', ['get', 'dashed'], 0],
          paint: {
            'line-color': ['get', 'color'],
            'line-width': 2.5,
            'line-opacity': 0.65,
          },
        });
        map.addLayer({
          id: 'trip-routes-dashed',
          type: 'line',
          source: 'trip-routes',
          filter: ['==', ['get', 'dashed'], 1],
          paint: {
            'line-color': ['get', 'color'],
            'line-width': 2,
            'line-opacity': 0.75,
            'line-dasharray': [3, 3],
          },
        });
      }
    } catch {
      // Ignore transient style-not-ready errors; markers still render independently
    }
  }, [mapData.routes, styleReady]);

  // Sync HTML markers immediately (does NOT wait for map 'load' or tiles)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapMounted) return;

    // Clear existing markers
    activePopupRef.current?.remove();
    activePopupRef.current = null;
    markersRef.current.forEach((item) => item.marker.remove());
    markersRef.current = [];
    setFocusedPinId(null);

    const bounds = new maplibregl.LngLatBounds();
    for (const pin of mapData.pins) {
      bounds.extend([pin.lng, pin.lat]);

      const el = document.createElement('button');
      el.type = 'button';
      el.title = pin.title;
      el.style.width = pin.isLodging ? '28px' : '26px';
      el.style.height = pin.isLodging ? '28px' : '26px';
      el.style.borderRadius = '9999px';
      el.style.backgroundColor = pin.color;
      el.style.color = '#ffffff';
      el.style.border = '2px solid #ffffff';
      el.style.boxShadow = '0 2px 6px rgba(0,0,0,0.32)';
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.justifyContent = 'center';
      el.style.fontSize = '11px';
      el.style.fontWeight = '700';
      el.style.cursor = 'pointer';
      el.style.zIndex = '5';
      el.textContent = pin.label;

      const popupHtml = `
        <div style="font-family: system-ui, sans-serif; max-width: 220px;">
          <div style="font-weight: 600; font-size: 13px; color: #18181b; line-height: 1.3;">${escapeHtml(pin.title)}</div>
          ${pin.meta ? `<div style="font-size: 11px; color: #0f766e; margin-top: 2px; font-weight: 500;">${escapeHtml(pin.meta)}</div>` : ''}
          ${pin.address ? `<div style="font-size: 11px; color: #71717a; margin-top: 2px;">${escapeHtml(pin.address)}</div>` : ''}
        </div>
      `;
      const popup = new maplibregl.Popup({ offset: 16, closeButton: false }).setHTML(popupHtml);

      el.addEventListener('mouseenter', () => {
        el.style.zIndex = '15';
        popup.addTo(map).setLngLat([pin.lng, pin.lat]);
      });
      el.addEventListener('mouseleave', () => {
        el.style.zIndex = '5';
        popup.remove();
      });
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        popup.remove();
        onInspectRef.current?.(pin.entityType, pin.entityId);
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map);
      markersRef.current.push({ id: pin.id, marker, popup, pin, el });
    }

    const fitKey = `${parsed?.key || ''}:${mapData.pins.map((p) => `${p.id}@${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join('|')}`;
    if (visible && fitKey !== lastFitKeyRef.current) {
      lastFitKeyRef.current = fitKey;
      if (mapData.pins.length === 1) {
        map.flyTo({
          center: [mapData.pins[0].lng, mapData.pins[0].lat],
          zoom: 14,
          duration: 450,
        });
      } else if (mapData.pins.length > 1) {
        map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 450 });
      }
    }
  }, [mapData.pins, parsed?.key, mapMounted, visible]);

  const handleFocusPin = (pin) => {
    const map = mapRef.current;
    if (!map || !pin) return;
    setFocusedPinId(pin.id);
    activePopupRef.current?.remove();
    markersRef.current.forEach((item) => {
      if (item.el) item.el.style.zIndex = item.id === pin.id ? '15' : '5';
    });
    const entry = markersRef.current.find((item) => item.id === pin.id);
    map.flyTo({
      center: [pin.lng, pin.lat],
      zoom: 15,
      duration: 500,
    });
    if (entry?.popup) {
      entry.popup.addTo(map).setLngLat([pin.lng, pin.lat]);
      activePopupRef.current = entry.popup;
    }
  };

  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map || mapData.pins.length === 0) return;
    setFocusedPinId(null);
    activePopupRef.current?.remove();
    activePopupRef.current = null;
    if (mapData.pins.length === 1) {
      map.flyTo({ center: [mapData.pins[0].lng, mapData.pins[0].lat], zoom: 14, duration: 450 });
      return;
    }
    const bounds = new maplibregl.LngLatBounds();
    for (const pin of mapData.pins) bounds.extend([pin.lng, pin.lat]);
    map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 450 });
  };

  const isVisible = visible && Boolean(parsed);

  return (
    <section
      aria-label="Trip map"
      aria-hidden={!isVisible}
      className={`${
        isVisible ? 'flex' : 'hidden'
      } order-1 h-[320px] w-full shrink-0 flex-col border-b border-border bg-surface sm:h-[380px] lg:sticky lg:top-[104px] lg:order-2 lg:h-[calc(100vh-104px)] lg:w-[44%] lg:min-w-[380px] lg:max-w-[600px] lg:border-b-0 lg:border-l`}
    >
      {/* Map Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold text-ink">{mapData.title}</span>
            {geocoding ? (
              <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                Locating…
              </span>
            ) : (
              <span className="shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                {mapData.pins.length} {mapData.pins.length === 1 ? 'pin' : 'pins'}
              </span>
            )}
          </div>
          {mapData.subtitle && (
            <div className="truncate text-xs text-ink-muted">{mapData.subtitle}</div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {mapData.pins.length > 1 && (
            <button
              type="button"
              onClick={handleFitAll}
              className="rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink"
            >
              Fit all
            </button>
          )}
          {parsed?.scope && parsed.scope !== 'trip' && (
            <button
              type="button"
              onClick={() => onChangeScope?.('trip')}
              className="rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink"
            >
              Full trip
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map"
            title="Close map"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-sm text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Map Canvas */}
      <div className="relative min-h-0 flex-1">
        <div ref={containerRef} className="h-full w-full" />
        {/* Floating Map / Satellite Toggle */}
        <div
          role="group"
          aria-label="Map style"
          className="absolute left-2.5 top-2.5 z-10 inline-flex rounded-lg border border-border/80 bg-surface/95 p-0.5 text-xs shadow-sm backdrop-blur-xs"
        >
          <button
            type="button"
            onClick={() => setBaseLayer('map')}
            className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
              baseLayer === 'map'
                ? 'bg-ink text-surface'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Map
          </button>
          <button
            type="button"
            onClick={() => setBaseLayer('satellite')}
            className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
              baseLayer === 'satellite'
                ? 'bg-ink text-surface'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Satellite
          </button>
        </div>
        {!geocoding && mapData.pins.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
            <div className="rounded-xl border border-border bg-surface/95 px-4 py-3 text-center text-xs text-ink-muted shadow-sm backdrop-blur-xs">
              No mappable locations in this view yet. Add a location or pick a place from Search Places.
            </div>
          </div>
        )}
      </div>

      {/* Clickable Pin Strip — lets you jump straight to any pin even when flights zoom the map out */}
      {mapData.pins.length > 0 && (
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-t border-border bg-surface px-3 py-2">
          {mapData.pins.map((pin) => {
            const active = focusedPinId === pin.id;
            return (
              <button
                key={pin.id}
                type="button"
                onClick={() => handleFocusPin(pin)}
                title={pin.address ? `${pin.title} — ${pin.address}` : pin.title}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-xs transition-colors ${
                  active
                    ? 'border-accent bg-accent-soft font-medium text-accent'
                    : 'border-border bg-surface-subtle/60 text-ink hover:bg-surface-subtle'
                }`}
              >
                <span
                  className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                  style={{ backgroundColor: pin.color }}
                >
                  {pin.label}
                </span>
                <span className="max-w-[140px] truncate">{pin.title}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
