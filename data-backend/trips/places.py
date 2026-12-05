"""Google Places API (New) search and photo proxy for Trips."""

from __future__ import annotations

import json
import logging
import re
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings

logger = logging.getLogger(__name__)

PLACES_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText'
PHOTO_NAME_RE = re.compile(r'^places/[A-Za-z0-9_-]+/photos/[A-Za-z0-9_-]+$')
PLACE_ID_RE = re.compile(r'^[A-Za-z0-9_-]{4,128}$')

FIELD_MASK = ','.join([
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.shortFormattedAddress',
    'places.rating',
    'places.userRatingCount',
    'places.primaryTypeDisplayName',
    'places.editorialSummary',
    'places.generativeSummary',
    'places.reviewSummary',
    'places.websiteUri',
    'places.googleMapsUri',
    'places.location',
    'places.photos',
])


def _api_key() -> str:
    return (getattr(settings, 'GOOGLE_MAPS_API_KEY', '') or '').strip()


def search_places(query: str, *, limit: int = 8) -> list[dict]:
    q = (query or '').strip()
    if len(q) < 2:
        return []
    key = _api_key()
    if not key:
        raise RuntimeError('GOOGLE_MAPS_API_KEY is not configured on the server.')

    payload = json.dumps({
        'textQuery': q,
        'maxResultCount': max(1, min(12, int(limit))),
    }).encode('utf-8')

    req = urllib.request.Request(
        PLACES_SEARCH_URL,
        data=payload,
        headers={
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': key,
            'X-Goog-FieldMask': FIELD_MASK,
        },
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as exc:
        body = ''
        try:
            body = exc.read().decode('utf-8', errors='replace')[:240]
        except Exception:
            pass
        raise RuntimeError(f'Places search failed ({exc.code}): {body}') from exc
    except urllib.error.URLError as exc:
        raise RuntimeError('Could not reach Google Places API.') from exc

    results = []
    for p in data.get('places') or []:
        name = ((p.get('displayName') or {}).get('text') or '').strip()
        if not name:
            continue
        photos = p.get('photos') or []
        photo_urls = []
        first_photo_name = ''
        for ph in photos[:8]:
            ph_name = (ph.get('name') or '').strip()
            if ph_name and PHOTO_NAME_RE.match(ph_name):
                if not first_photo_name:
                    first_photo_name = ph_name
                photo_urls.append(
                    f'/api/trips/places/photo/?name={urllib.parse.quote(ph_name, safe="")}&maxWidthPx=400'
                )
        photo_url = photo_urls[0] if photo_urls else ''

        editorial_summary = ((p.get('editorialSummary') or {}).get('text') or '').strip()
        gen = p.get('generativeSummary') or {}
        generative_summary = (
            ((gen.get('overview') or {}).get('text') or '').strip()
            or ((gen.get('description') or {}).get('text') or '').strip()
        )
        rev = p.get('reviewSummary') or {}
        rev_text_obj = rev.get('text')
        review_summary = (
            (rev_text_obj.get('text') if isinstance(rev_text_obj, dict) else rev_text_obj) or ''
        ).strip()

        loc = p.get('location') or {}
        results.append({
            'place_id': p.get('id') or '',
            'name': name,
            'address': (p.get('shortFormattedAddress') or p.get('formattedAddress') or '').strip(),
            'full_address': (p.get('formattedAddress') or '').strip(),
            'category': ((p.get('primaryTypeDisplayName') or {}).get('text') or '').strip(),
            'rating': p.get('rating'),
            'rating_count': p.get('userRatingCount'),
            'summary': editorial_summary or generative_summary or review_summary,
            'editorial_summary': editorial_summary,
            'generative_summary': generative_summary,
            'review_summary': review_summary,
            'website_url': (p.get('websiteUri') or '').strip(),
            'maps_url': (p.get('googleMapsUri') or '').strip(),
            'lat': loc.get('latitude'),
            'lng': loc.get('longitude'),
            'photo_name': first_photo_name,
            'photo_url': photo_url,
            'photo_urls': photo_urls,
        })
    return results


def fetch_place_photo(photo_name: str, *, max_width: int = 400) -> tuple[bytes, str]:
    clean = (photo_name or '').strip()
    if not PHOTO_NAME_RE.match(clean):
        raise ValueError('Invalid photo reference.')
    key = _api_key()
    if not key:
        raise RuntimeError('GOOGLE_MAPS_API_KEY is not configured on the server.')

    width = max(80, min(1200, int(max_width)))
    url = f'https://places.googleapis.com/v1/{clean}/media?maxWidthPx={width}&key={urllib.parse.quote(key, safe="")}'
    req = urllib.request.Request(url, headers={'Accept': 'image/*'})
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            content_type = resp.headers.get('Content-Type', 'image/jpeg')
            return resp.read(), content_type
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f'Photo fetch failed ({exc.code}).') from exc
    except urllib.error.URLError as exc:
        raise RuntimeError('Could not reach Google Places photo service.') from exc


def get_place_reviews(place_id: str) -> list[dict]:
    clean = (place_id or '').strip()
    if not PLACE_ID_RE.match(clean):
        raise ValueError('Invalid place_id.')
    key = _api_key()
    if not key:
        raise RuntimeError('GOOGLE_MAPS_API_KEY is not configured on the server.')

    url = f'https://places.googleapis.com/v1/places/{urllib.parse.quote(clean, safe="")}'
    req = urllib.request.Request(
        url,
        headers={
            'X-Goog-Api-Key': key,
            'X-Goog-FieldMask': 'reviews',
        },
        method='GET',
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as exc:
        body = ''
        try:
            body = exc.read().decode('utf-8', errors='replace')[:240]
        except Exception:
            pass
        raise RuntimeError(f'Reviews fetch failed ({exc.code}): {body}') from exc
    except urllib.error.URLError as exc:
        raise RuntimeError('Could not reach Google Places API.') from exc

    reviews = []
    for rev in data.get('reviews') or []:
        author = rev.get('authorAttribution') or {}
        text_obj = rev.get('text') or rev.get('originalText') or {}
        text = (text_obj.get('text') if isinstance(text_obj, dict) else text_obj) or ''
        reviews.append({
            'author': (author.get('displayName') or 'Anonymous').strip(),
            'author_url': (author.get('uri') or '').strip(),
            'rating': rev.get('rating'),
            'relative_time': (rev.get('relativePublishTimeDescription') or '').strip(),
            'text': text.strip(),
        })
    return reviews


GEOCODE_URL = 'https://maps.googleapis.com/maps/api/geocode/json'


def _norm_geo_key(text: str) -> str:
    return ' '.join((text or '').strip().lower().split())[:512]


def geocode_address(query: str) -> tuple[float, float] | None:
    """Resolve an address string to (lat, lng) using GeocodeCache first, then Google Geocoding API."""
    from decimal import Decimal
    from .models import GeocodeCache

    key_str = _norm_geo_key(query)
    if len(key_str) < 2:
        return None

    cached = GeocodeCache.objects.filter(query_key=key_str).first()
    if cached is not None:
        if cached.not_found or cached.lat is None or cached.lng is None:
            return None
        return float(cached.lat), float(cached.lng)

    api_key = _api_key()
    if not api_key:
        raise RuntimeError('GOOGLE_MAPS_API_KEY is not configured on the server.')

    url = (
        f'{GEOCODE_URL}?address={urllib.parse.quote(query.strip(), safe="")}'
        f'&key={urllib.parse.quote(api_key, safe="")}'
    )
    req = urllib.request.Request(url, method='GET')
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode('utf-8'))
    except (urllib.error.HTTPError, urllib.error.URLError):
        return None

    status_str = data.get('status')
    results = data.get('results') or []
    if status_str == 'OK' and results:
        loc = ((results[0].get('geometry') or {}).get('location')) or {}
        lat = loc.get('lat')
        lng = loc.get('lng')
        if lat is not None and lng is not None:
            lat_dec = Decimal(f'{float(lat):.6f}')
            lng_dec = Decimal(f'{float(lng):.6f}')
            GeocodeCache.objects.update_or_create(
                query_key=key_str,
                defaults={'lat': lat_dec, 'lng': lng_dec, 'not_found': False},
            )
            return float(lat_dec), float(lng_dec)

    if status_str in ('ZERO_RESULTS', 'INVALID_REQUEST'):
        GeocodeCache.objects.update_or_create(
            query_key=key_str,
            defaults={'lat': None, 'lng': None, 'not_found': True},
        )
    return None


def geocode_trip_scope(trip, *, scope: str = 'trip', target_id=None, max_lookups: int = 30) -> dict:
    """Lazily geocode only missing or stale coordinates within the requested scope (trip | leg | day)."""
    from decimal import Decimal
    from .models import TripDay, TripLeg, TripLodging, TripStop

    days_qs = TripDay.objects.filter(trip=trip).select_related('leg', 'lodging')
    stops_qs = TripStop.objects.filter(trip=trip).select_related('day', 'day__leg', 'leg')
    lodgings_qs = TripLodging.objects.filter(trip=trip)
    legs_qs = TripLeg.objects.filter(trip=trip)

    if scope == 'day' and target_id:
        days_qs = days_qs.filter(pk=target_id)
        stops_qs = stops_qs.filter(day_id=target_id)
        day_obj = days_qs.first()
        lodging_ids = [day_obj.lodging_id] if day_obj and day_obj.lodging_id else []
        lodgings_qs = lodgings_qs.filter(pk__in=lodging_ids)
        legs_qs = legs_qs.filter(pk=day_obj.leg_id) if day_obj and day_obj.leg_id else legs_qs.none()
    elif scope == 'leg' and target_id:
        days_qs = days_qs.filter(leg_id=target_id)
        day_ids = list(days_qs.values_list('id', flat=True))
        lodging_ids = list(days_qs.exclude(lodging_id=None).values_list('lodging_id', flat=True))
        stops_qs = stops_qs.filter(day_id__in=day_ids)
        lodgings_qs = lodgings_qs.filter(pk__in=lodging_ids)
        legs_qs = legs_qs.filter(pk=target_id)

    geocoded = 0
    failed = 0
    lookups = 0

    def _with_context(raw_text: str, ctx: str) -> str:
        t = (raw_text or '').strip()
        c = (ctx or '').strip()
        if not t:
            return ''
        if not c or c.lower() in t.lower() or ',' in t:
            return t
        return f'{t}, {c}'

    def _geocode_with_fallback(raw_text: str, ctx: str):
        q = _with_context(raw_text, ctx)
        coords = geocode_address(q)
        if coords is None and q != (raw_text or '').strip():
            coords = geocode_address((raw_text or '').strip())
        return coords

    trip_ctx = (trip.title or '').strip()

    for leg in legs_qs:
        if lookups >= max_lookups:
            break
        raw = (leg.location or leg.name or '').strip()
        if not raw:
            continue
        if leg.lat is not None and leg.lng is not None and leg.geocoded_location == raw:
            continue
        lookups += 1
        coords = geocode_address(raw)
        if coords:
            leg.lat = Decimal(f'{coords[0]:.6f}')
            leg.lng = Decimal(f'{coords[1]:.6f}')
            leg.geocoded_location = raw
            leg.save(update_fields=['lat', 'lng', 'geocoded_location'])
            geocoded += 1
        else:
            leg.geocoded_location = raw
            leg.save(update_fields=['geocoded_location'])
            failed += 1

    for lodging in lodgings_qs:
        if lookups >= max_lookups:
            break
        raw = (lodging.address or lodging.name or '').strip()
        if not raw:
            continue
        if lodging.lat is not None and lodging.lng is not None and lodging.geocoded_address == raw:
            continue
        lookups += 1
        coords = _geocode_with_fallback(raw, trip_ctx)
        if coords:
            lodging.lat = Decimal(f'{coords[0]:.6f}')
            lodging.lng = Decimal(f'{coords[1]:.6f}')
            lodging.geocoded_address = raw
            lodging.save(update_fields=['lat', 'lng', 'geocoded_address'])
            geocoded += 1
        else:
            lodging.geocoded_address = raw
            lodging.save(update_fields=['geocoded_address'])
            failed += 1

    for stop in stops_qs:
        if lookups >= max_lookups:
            break
        leg_ctx = ''
        if stop.day and stop.day.leg:
            leg_ctx = (stop.day.leg.location or stop.day.leg.name or '').strip()
        elif stop.leg:
            leg_ctx = (stop.leg.location or stop.leg.name or '').strip()
        ctx = leg_ctx or trip_ctx

        raw_loc = (stop.loc or '').strip()
        if raw_loc and not (stop.lat is not None and stop.lng is not None and stop.geocoded_loc == raw_loc):
            lookups += 1
            coords = _geocode_with_fallback(raw_loc, ctx)
            if coords:
                stop.lat = Decimal(f'{coords[0]:.6f}')
                stop.lng = Decimal(f'{coords[1]:.6f}')
                stop.geocoded_loc = raw_loc
                stop.save(update_fields=['lat', 'lng', 'geocoded_loc'])
                geocoded += 1
            else:
                stop.geocoded_loc = raw_loc
                stop.save(update_fields=['geocoded_loc'])
                failed += 1

        if lookups >= max_lookups:
            break
        raw_arr = (stop.arrive_loc or '').strip()
        if stop.kind == TripStop.KIND_TRAVEL and raw_arr and not (
            stop.arrive_lat is not None and stop.arrive_lng is not None and stop.geocoded_arrive_loc == raw_arr
        ):
            lookups += 1
            coords = _geocode_with_fallback(raw_arr, trip_ctx)
            if coords:
                stop.arrive_lat = Decimal(f'{coords[0]:.6f}')
                stop.arrive_lng = Decimal(f'{coords[1]:.6f}')
                stop.geocoded_arrive_loc = raw_arr
                stop.save(update_fields=['arrive_lat', 'arrive_lng', 'geocoded_arrive_loc'])
                geocoded += 1
            else:
                stop.geocoded_arrive_loc = raw_arr
                stop.save(update_fields=['geocoded_arrive_loc'])
                failed += 1

    return {'geocoded': geocoded, 'failed': failed}


GOOGLE_TILES_SESSION_URL = 'https://tile.googleapis.com/v1/createSession'
GOOGLE_TILES_2D_URL = 'https://tile.googleapis.com/v1/2dtiles'
GOOGLE_TILE_CACHE_TTL = 60 * 60 * 24 * 7  # 7 days in Redis


def _get_google_tile_session(layer: str, *, force_refresh: bool = False) -> str:
    """Create or reuse a cached Google Map Tiles session token (~2-week lifetime)."""
    import time
    from django.core.cache import cache

    api_key = _api_key()
    if not api_key:
        raise RuntimeError('GOOGLE_MAPS_API_KEY is not configured on the server.')
    cache_key = f'trips:gtile:session:v1:{layer}'
    if not force_refresh:
        cached = cache.get(cache_key)
        if cached:
            return cached

    if layer == 'satellite':
        payload = {
            'mapType': 'satellite',
            'layerTypes': ['layerRoadmap'],
            'language': 'en-US',
            'region': 'US',
            'scale': 'scaleFactor2x',
            'highDpi': True,
        }
    else:
        payload = {
            'mapType': 'roadmap',
            'language': 'en-US',
            'region': 'US',
            'scale': 'scaleFactor2x',
            'highDpi': True,
        }

    req = urllib.request.Request(
        f'{GOOGLE_TILES_SESSION_URL}?key={urllib.parse.quote(api_key, safe="")}',
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode('utf-8', errors='replace')[:300]
        logger.warning('Google Map Tiles createSession failed %s: %s', exc.code, body)
        raise RuntimeError(f'Google Map Tiles session error ({exc.code}).') from exc
    except Exception as exc:
        logger.warning('Google Map Tiles createSession failed: %s', exc)
        raise RuntimeError('Could not create Google Map Tiles session.') from exc

    session = data.get('session')
    if not session:
        raise RuntimeError('Google Map Tiles session response missing token.')

    try:
        expiry_ts = int(data.get('expiry', 0))
        ttl = max(3600, min(60 * 60 * 24 * 12, expiry_ts - int(time.time()) - 86400))
    except (TypeError, ValueError):
        ttl = 60 * 60 * 24 * 7

    cache.set(cache_key, session, timeout=ttl)
    return session


def fetch_google_map_tile(layer: str, z: int, x: int, y: int) -> tuple[bytes, str, bool]:
    """Fetch a Google 2D map tile with Redis caching. Returns (bytes, content_type, cache_hit)."""
    from django.core.cache import cache

    if layer not in ('roadmap', 'satellite'):
        raise ValueError('Invalid tile layer.')
    if z < 0 or z > 20:
        raise ValueError('Invalid zoom level.')
    max_coord = 1 << z
    if x < 0 or x >= max_coord or y < 0 or y >= max_coord:
        raise ValueError('Tile coordinates out of range.')

    tile_cache_key = f'trips:gtile:v1:{layer}:{z}:{x}:{y}'
    cached = cache.get(tile_cache_key)
    if cached is not None:
        return cached['data'], cached['content_type'], True

    api_key = _api_key()
    if not api_key:
        raise RuntimeError('GOOGLE_MAPS_API_KEY is not configured on the server.')
    last_exc = None
    for attempt in range(2):
        session = _get_google_tile_session(layer, force_refresh=(attempt > 0))
        url = (
            f'{GOOGLE_TILES_2D_URL}/{z}/{x}/{y}'
            f'?session={urllib.parse.quote(session, safe="")}'
            f'&key={urllib.parse.quote(api_key, safe="")}'
        )
        req = urllib.request.Request(url, method='GET')
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = resp.read()
                content_type = resp.headers.get('Content-Type') or (
                    'image/jpeg' if layer == 'satellite' else 'image/png'
                )
            cache.set(
                tile_cache_key,
                {'data': data, 'content_type': content_type},
                timeout=GOOGLE_TILE_CACHE_TTL,
            )
            return data, content_type, False
        except urllib.error.HTTPError as exc:
            last_exc = exc
            if exc.code in (400, 401, 403) and attempt == 0:
                continue
            body = exc.read().decode('utf-8', errors='replace')[:200]
            logger.warning('Google Map Tiles fetch %s/%s/%s/%s failed %s: %s', layer, z, x, y, exc.code, body)
            raise RuntimeError(f'Google Map Tiles error ({exc.code}).') from exc
        except Exception as exc:
            last_exc = exc
            logger.warning('Google Map Tiles fetch %s/%s/%s/%s failed: %s', layer, z, x, y, exc)
            raise RuntimeError('Could not fetch Google map tile.') from exc

    raise RuntimeError('Could not fetch Google map tile.') from last_exc
