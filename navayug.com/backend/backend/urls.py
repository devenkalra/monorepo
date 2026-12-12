from pathlib import Path
from django.conf import settings
from django.contrib import admin
from django.http import FileResponse, Http404
from django.urls import include, path, re_path
from django.views.generic.base import RedirectView
from django.views.static import serve


def serve_static_site(request, path=''):
    """Serve static site files from SITE_DIST_DIR while preserving Django routes."""
    reserved_prefixes = ('api', 'admin', 'static', 'media')
    clean_path = path.lstrip('/')
    if clean_path in reserved_prefixes or any(
        clean_path.startswith(f'{prefix}/') for prefix in reserved_prefixes
    ):
        raise Http404('Not found')

    dist_root = Path(settings.SITE_DIST_DIR).resolve()
    if not dist_root.exists():
        raise Http404('Static site directory not found')

    req_rel = Path(clean_path)
    if req_rel.is_absolute() or '..' in req_rel.parts:
        raise Http404('Not found')

    def _safe_file(candidate: Path):
        resolved = candidate.resolve()
        if str(resolved).startswith(str(dist_root)) and resolved.is_file():
            return FileResponse(resolved.open('rb'))
        return None

    if clean_path:
        # 1. Exact file match (e.g. /styles.css, /about.html, /images/logo.png)
        resp = _safe_file(dist_root / req_rel)
        if resp is not None:
            return resp

        # 2. Directory index (e.g. /about/ -> /about/index.html)
        resp = _safe_file(dist_root / req_rel / 'index.html')
        if resp is not None:
            return resp

        # 3. Clean URL without .html (e.g. /about -> /about.html)
        resp = _safe_file(dist_root / f'{clean_path.rstrip("/")}.html')
        if resp is not None:
            return resp

        # Optional SPA fallback if migrating to React/Vite later
        if not settings.SPA_FALLBACK:
            raise Http404('Not found')

    resp = _safe_file(dist_root / 'index.html')
    if resp is not None:
        return resp
    raise Http404('index.html not found')


urlpatterns = [
    path('admin', RedirectView.as_view(url='/admin/', permanent=False)),
    path('admin/', admin.site.urls),
    path('api/', include('core.urls')),
    re_path(r'^static/(?P<path>.*)$', serve, {'document_root': settings.STATIC_ROOT}),
    re_path(r'^media/(?P<path>.*)$', serve, {'document_root': settings.MEDIA_ROOT}),
    re_path(r'^(?P<path>.*)$', serve_static_site),
]
