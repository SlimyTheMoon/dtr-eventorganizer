"""Role permissions and general settings (credit limit, /gc text, optional announcements)."""
from fastapi import APIRouter, Request
from pydantic import BaseModel
from sqlalchemy import select

from ... import discord_api
from ...db import SessionLocal, get_setting, set_setting
from ...models import RolePermission
from ...permissions import PERMISSIONS
from ...services import UserError
from ..deps import need, need_fresh

router = APIRouter()


async def _state() -> dict:
    roles, error = [], None
    try:
        roles = await discord_api.guild_roles()
    except Exception as exc:  # show the page anyway
        error = f"Couldn't load roles from Discord ({exc}). Check DISCORD_TOKEN and GUILD_ID."
    with SessionLocal() as s:
        granted: dict[str, list[str]] = {}
        for r in s.scalars(select(RolePermission)).all():
            granted.setdefault(r.role_id, []).append(r.permission)
        general = {
            "credit_limit": int(get_setting(s, "credit_limit") or 0),
            "gc_comment": get_setting(s, "gc_comment"),
            "announce_channel_id": get_setting(s, "announce_channel_id"),
            "announce_events": get_setting(s, "announce_events") == "1",
        }
    known = {r["id"] for r in roles}
    roles_out = [{"id": r["id"], "name": r["name"], "color": r.get("color", 0)} for r in roles]
    roles_out += [{"id": rid, "name": f"Deleted role {rid}", "color": 0, "deleted": True}
                  for rid in sorted(granted) if rid not in known]
    return {"roles": roles_out, "granted": granted, "permissions": PERMISSIONS,
            "general": general, "error": error}


@router.get("/api/settings")
async def settings_page(request: Request):
    need(request, "manage_roles")
    return await _state()


class RolesIn(BaseModel):
    granted: dict[str, list[str]]


@router.post("/api/settings/roles")
async def save_roles(request: Request, body: RolesIn):
    await need_fresh(request, "manage_roles")
    with SessionLocal() as s:
        for rp in s.scalars(select(RolePermission)).all():
            s.delete(rp)
        s.flush()
        for rid, perms in body.granted.items():
            if not rid.isdigit():
                continue
            for p in set(perms) & set(PERMISSIONS):
                s.add(RolePermission(role_id=rid, permission=p))
        s.commit()
    return await _state()


class GeneralIn(BaseModel):
    credit_limit: int
    gc_comment: str = ""
    announce_channel_id: str = ""
    announce_events: bool = False


@router.post("/api/settings/general")
async def save_general(request: Request, body: GeneralIn):
    await need_fresh(request, "manage_roles")
    if body.credit_limit <= 0:
        raise UserError("The credit limit has to be above 0.")
    channel = body.announce_channel_id.strip()
    if channel and not channel.isdigit():
        raise UserError("The channel ID is a number. Right-click the channel → Copy Channel ID.")
    with SessionLocal() as s:
        set_setting(s, "credit_limit", str(body.credit_limit))
        set_setting(s, "gc_comment", body.gc_comment.strip())
        set_setting(s, "announce_channel_id", channel)
        set_setting(s, "announce_events", "1" if body.announce_events else "0")
        s.commit()
    return await _state()
