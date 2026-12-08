"""Public discovery, canonical addresses, and safe response headers."""
from urllib.parse import urlsplit
from xml.sax.saxutils import escape

from flask import Response, redirect, request


def allow_app_media(response):
    # Client-side navigation inherits the policy of the initial app document.
    response.headers['Permissions-Policy'] = 'camera=(self), microphone=(self), geolocation=(), payment=()'
    return response


def install_public_site(app):
    origin = 'https://createcompose.com'
    aliases = {'createcompose.com', 'www.createcompose.com',
               'compose-production-a2fe0113.up.railway.app', 'compose-lpcn.onrender.com'}

    @app.before_request
    def canonical_address():
        # Health probes must work on Railway's internal/public host as well.
        if request.path == '/api/health' or request.method not in {'GET', 'HEAD'}:
            return
        host = request.host.partition(':')[0].lower()
        legacy_path = {'/privacy': '/privacy-policy', '/terms': '/terms-of-service'}.get(request.path.rstrip('/').lower())
        if legacy_path:
            query = ('?' + request.query_string.decode('latin-1')) if request.query_string else ''
            return redirect((origin if host in aliases else '') + legacy_path + query, code=301)
        if host in aliases and (host != urlsplit(origin).hostname or not request.is_secure):
            suffix = request.full_path.rstrip('?')
            return redirect(origin + suffix, code=301)

    @app.after_request
    def response_headers(response):
        response.headers.setdefault('X-Content-Type-Options', 'nosniff')
        response.headers.setdefault('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()')
        response.headers.setdefault('X-XSS-Protection', '0')
        response.headers.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')
        response.headers.setdefault('X-Frame-Options', 'SAMEORIGIN')
        response.headers.setdefault('Content-Security-Policy', "frame-ancestors 'self'; object-src 'none'; base-uri 'self'")
        if request.is_secure:
            response.headers.setdefault('Strict-Transport-Security', 'max-age=31536000')
        if request.path in {'/offline.html', '/notifications-sw.js'}:
            response.headers['Cache-Control'] = 'no-cache'
            response.headers['X-Robots-Tag'] = 'noindex'
        if request.path == '/offline.html':
            response.headers['Referrer-Policy'] = 'no-referrer'
        if request.path in {'/forgot-password', '/reset-password'}:
            response.headers['Cache-Control'] = 'no-store'
            response.headers['Referrer-Policy'] = 'same-origin'
        if response.status_code >= 400 or request.path.startswith(('/api/', '/dashboard', '/errors/', '/login', '/register', '/verify-email', '/forgot-password', '/reset-password')):
            response.headers.setdefault('X-Robots-Tag', 'noindex')
        return response

    @app.get('/robots.txt')
    def robots():
        return Response('User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /dashboard\n'
                        'Disallow: /errors/\nDisallow: /verify-email\nDisallow: /reset-password\nDisallow: /forgot-password\n'
                        f'\nSitemap: {origin}/sitemap.xml\n', mimetype='text/plain')

    @app.get('/sitemap.xml')
    def sitemap():
        # Private workspaces and account/preview routes are deliberately excluded.
        return Response('<?xml version="1.0" encoding="UTF-8"?>\n'
                        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
                        + ''.join(f'<url><loc>{escape(origin + path)}</loc></url>' for path in ('/', '/privacy-policy', '/terms-of-service', '/cookies', '/accessibility', '/feedback')) + '</urlset>\n',
                        mimetype='application/xml')
