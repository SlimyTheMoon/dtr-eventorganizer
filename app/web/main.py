"""DTR web: a JSON API under /api plus the React app (built into app/web/static).

Run: uvicorn app.web.main:app
"""
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.sessions import SessionMiddleware

from .. import config
from ..db import init_db
from ..services import UserError
from .deps import Forbidden, LoginRequired
from .routes import (auth, bounties, dashboard, events, media, payouts, search, settings, ships,
                     tables)

STATIC = Path(__file__).parent / "static"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if len(config.SESSION_SECRET) < 32:
        raise RuntimeError("SESSION_SECRET must be set to at least 32 random characters")
    init_db()
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(SessionMiddleware, secret_key=config.SESSION_SECRET or "x" * 32,
                   session_cookie="dtr_session", max_age=config.SESSION_HOURS * 3600,
                   same_site="lax", https_only=config.PUBLIC_URL.startswith("https://"))

for module in (auth, dashboard, bounties, payouts, events, ships, tables, settings, search, media):
    app.include_router(module.router)


@app.exception_handler(LoginRequired)
async def _login_required(_request: Request, _exc):
    return JSONResponse({"detail": "Log in with Discord to continue."}, status_code=401)


@app.exception_handler(Forbidden)
async def _forbidden(_request: Request, exc):
    return JSONResponse({"detail": f"Your Discord roles don't include the '{exc}' permission."},
                        status_code=403)


@app.exception_handler(UserError)
async def _user_error(_request: Request, exc):
    return JSONResponse({"detail": str(exc)}, status_code=400)


# ---------- the React app ----------

if (STATIC / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=STATIC / "assets"), name="assets")


@app.get("/{path:path}", include_in_schema=False)
async def spa(path: str):
    """Every non-API path loads the React app; it routes on the client."""
    if path.startswith(("api/", "auth/", "media/")):
        return JSONResponse({"detail": "Not found"}, status_code=404)
    file = (STATIC / path).resolve()
    if path and STATIC.resolve() in file.parents and file.is_file():
        return FileResponse(file)
    index = STATIC / "index.html"
    if index.is_file():
        return FileResponse(index, headers={"Cache-Control": "no-cache"})
    return HTMLResponse("<p>Frontend not built. Run <code>npm run build</code> in <code>frontend/</code>.</p>",
                        status_code=503)
