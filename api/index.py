from urllib.parse import parse_qsl, urlencode

from backend.main import app as fastapi_app
from starlette.types import ASGIApp, Receive, Scope, Send


class VercelPathMiddleware:
    def __init__(self, application: ASGIApp) -> None:
        self.application = application

    async def __call__(
        self, scope: Scope, receive: Receive, send: Send
    ) -> None:
        if scope["type"] == "http":
            scope = dict(scope)
            path = scope.get("path", "/")
            query = scope.get("query_string", b"").decode("latin-1")
            query_items = parse_qsl(query, keep_blank_values=True)
            forwarded_path = next(
                (value for key, value in query_items if key == "__vercel_path"),
                None,
            )

            if forwarded_path is not None:
                scope["path"] = "/" + forwarded_path.lstrip("/")
                scope["query_string"] = urlencode(
                    [
                        (key, value)
                        for key, value in query_items
                        if key != "__vercel_path"
                    ]
                ).encode("ascii")
            elif path == "/api" or path.startswith("/api/"):
                scope["path"] = path[4:] or "/"

            scope["root_path"] = "/api"

        await self.application(scope, receive, send)


app = VercelPathMiddleware(fastapi_app)
