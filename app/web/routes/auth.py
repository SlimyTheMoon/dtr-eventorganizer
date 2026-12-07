"""Discord login / logout, the current user, and the health check."""
import secrets

from fastapi import APIRouter, Request
from fastapi.responses import RedirectResponse

from ... import discord_api
from ...permissions import PERMISSIONS
from ..deps import LoginRequired, csrf_token, current_user, start_session

router = APIRouter()


@router.get("/auth/login")
async def login(request: Request):
    state = secrets.token_urlsafe(24)
    request.session["oauth_state"] = state
    return RedirectResponse(discord_api.authorize_url(state), status_code=303)


@router.get("/auth/callback")
async def callback(request: Request, code: str = "", state: str = ""):
    expected = request.session.pop("oauth_state", None)
    if not code or not expected or not secrets.compare_digest(state, expected):
        return RedirectResponse("/?login=failed", status_code=303)
    token = await discord_api.exchange_code(code)
    member = await discord_api.oauth_member(token)
    if member is None:
        request.session.clear()
        return RedirectResponse("/?login=not-member", status_code=303)
    du = member["user"]
    avatar = (f"https://cdn.discordapp.com/avatars/{du['id']}/{du['avatar']}.png?size=64"
              if du.get("avatar") else None)
    start_session(request, du["id"], member.get("nick") or du.get("global_name") or du["username"],
                  member.get("roles", []), avatar)
    return RedirectResponse("/", status_code=303)


@router.post("/auth/logout")
async def logout(request: Request):
    request.session.clear()
    return {"ok": True}


@router.get("/api/me")
def me(request: Request):
    try:
        u = current_user(request)
    except LoginRequired:
        return {"user": None, "perms": [], "csrf": None, "permissions": PERMISSIONS}
    return {"user": {"id": u["id"], "name": u["name"], "avatar": u.get("avatar")},
            "perms": u["perms"], "csrf": csrf_token(request), "permissions": PERMISSIONS}


@router.get("/healthz")
async def healthz():
    return {"ok": True}
