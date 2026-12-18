"""Security headers on every answer of the API.

A plain ASGI middleware, not ``BaseHTTPMiddleware``: the video files are streamed in ranges, and
that one would pass every chunk through an extra queue.

- ``X-Content-Type-Options: nosniff``: a browser takes each answer as the type it says it is.
- ``X-Frame-Options: DENY`` and ``frame-ancestors 'none'``: no page can show the API in a frame.
- ``Referrer-Policy: no-referrer``: the address of the API is not sent to other sites.
- ``Content-Security-Policy``: an answer opened by itself in a tab cannot run scripts. Images and
  videos of the API itself still show. The documentation pages (``/docs``, ``/redoc``) load their
  scripts from a CDN, so they keep the other headers only.
"""

from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

_HEADERS = (
    ("X-Content-Type-Options", "nosniff"),
    ("X-Frame-Options", "DENY"),
    ("Referrer-Policy", "no-referrer"),
)

CONTENT_SECURITY_POLICY = (
    "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; "
    "frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
)

#: Pages of the interactive documentation, which need scripts from a CDN.
_DOCS_PATHS = ("/docs", "/redoc", "/openapi.json")


class SecurityHeaders:
    """Adds the headers to each answer that does not set them itself."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        documentation = str(scope.get("path", "")).startswith(_DOCS_PATHS)

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for name, value in _HEADERS:
                    headers.setdefault(name, value)
                if not documentation:
                    headers.setdefault("Content-Security-Policy", CONTENT_SECURITY_POLICY)
            await send(message)

        await self.app(scope, receive, send_with_headers)
