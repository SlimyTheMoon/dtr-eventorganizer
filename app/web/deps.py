"""Shared web plumbing for the JSON API: login/permission checks, CSRF, parsing, serialisation helpers.

Every module in app/web/routes imports from here; nothing here imports a route.
"""
import secrets
import time
from datetime import datetime, timezone

from fastapi import Request

from .. import config, discord_api
from ..db import SessionLocal, local_month
from ..models import Attachment, as_utc, utcnow
from ..permissions import perms_for
from ..services import UserError


class LoginRequired(Exception):
    pass


class Forbidden(Exception):
    pass


# ---------- who is logged in, and what may they do ----------

def current_user(request: Request) -> dict:
    u = request.session.get("user")
    if not u or u.get("exp", 0) < time.time():
        request.session.clear()
        raise LoginRequired()
    return u


def need(request: Request, perm: str) -> dict:
    u = current_user(request)
    if perm not in u["perms"]:
        raise Forbidden(perm)
    return u


def start_session(request: Request, user_id: str, name: str, roles: list[str], avatar: str | None) -> None:
    with SessionLocal() as s:
        perms = perms_for(s, user_id, roles)
    request.session.clear()
    request.session["user"] = {"id": user_id, "name": name, "avatar": avatar, "roles": roles,
                               "perms": sorted(perms), "exp": time.time() + config.SESSION_HOURS * 3600}


def csrf_token(request: Request) -> str:
    tok = request.session.get("csrf")
    if not tok:
        tok = request.session["csrf"] = secrets.token_urlsafe(32)
    return tok


async def need_fresh(request: Request, perm: str) -> dict:
    """For every change: CSRF header check + roles re-read from Discord,
    so a role removed in Discord loses access immediately."""
    sent = request.headers.get("x-csrf-token", "")
    if not sent or not secrets.compare_digest(sent, request.session.get("csrf", "")):
        raise UserError("Your session expired. Reload the page and try again.")
    u = current_user(request)
    roles = await discord_api.bot_member_roles(u["id"])
    if roles is None:
        request.session.clear()
        raise LoginRequired()
    with SessionLocal() as s:
        u["perms"] = sorted(perms_for(s, u["id"], roles))
    u["roles"] = roles
    request.session["user"] = u
    if perm not in u["perms"]:
        raise Forbidden(perm)
    return u


# ---------- parsing ----------

def parse_local(value: str) -> datetime:
    """'2026-12-01T18:00' in APP_TIMEZONE → aware UTC datetime."""
    try:
        return datetime.fromisoformat(value).replace(tzinfo=config.TIMEZONE).astimezone(timezone.utc)
    except (TypeError, ValueError):
        raise UserError(f"Invalid date/time: {value!r}")


def month_param(month: str | None) -> str:
    if month:
        try:
            datetime.strptime(month, "%Y-%m")
            return month
        except ValueError:
            pass
    return local_month(utcnow())


def months_back(month: str, n: int) -> list[str]:
    y, m = map(int, month.split("-"))
    out = []
    for _ in range(n):
        out.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    return out[::-1]


# ---------- serialisation ----------

def iso(dt: datetime | None) -> str | None:
    return as_utc(dt).isoformat() if dt else None


def local_input(dt: datetime | None) -> str:
    """Value for <input type=datetime-local>, in APP_TIMEZONE."""
    return as_utc(dt).astimezone(config.TIMEZONE).strftime("%Y-%m-%dT%H:%M") if dt else ""


def num(x) -> int:
    """SUM() comes back as Decimal on Postgres and int on SQLite."""
    return int(x or 0)


def attachment_json(a: Attachment) -> dict:
    return {"id": a.id, "kind": a.kind, "url": f"/media/{a.path}", "name": a.original_name}
