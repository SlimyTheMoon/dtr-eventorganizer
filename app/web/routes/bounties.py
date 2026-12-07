"""Bounty list and the approval queue (approve / reject / reopen, override with a reason)."""
from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from ...claims import bounty_formula
from ...db import SessionLocal
from ...models import Bounty, Kill, utcnow
from ...services import FLAG_TEXT, UserError
from ..deps import attachment_json, current_user, iso, month_param, need_fresh

router = APIRouter()


def bounty_json(b: Bounty) -> dict:
    k = b.kill
    return {
        "id": b.id, "status": b.status, "month": b.month, "created_at": iso(b.created_at),
        "kill": {"code": k.code, "victim": k.victim, "faction": k.faction.short,
                 "faction_label": k.faction.label, "class": k.ship_class.short,
                 "shares_used": k.share_used(), "pilots": len([x for x in k.bounties if x.status != "rejected"])},
        "user_name": b.user_name, "ship_name": b.ship_name, "payee": b.payee,
        "affiliation": b.affiliation.short, "damage_pct": b.damage_pct,
        "values": {"enemy": b.enemy_value, "class": b.class_value, "affiliation": b.aff_value,
                   "mult": b.mult},
        "event": {"name": b.event.name, "mode": b.event_mode, "value": b.event_value} if b.event else None,
        "formula": bounty_formula(b), "payout": b.payout, "final_payout": b.final_payout,
        "proof_text": b.proof_text,
        "flags": [{"key": f, "text": FLAG_TEXT.get(f, f)} for f in b.flag_list()],
        "attachments": [attachment_json(a) for a in b.attachments],
        "reviewed_by": b.reviewed_by, "reviewed_at": iso(b.reviewed_at), "review_note": b.review_note,
    }


def _load():
    return (select(Bounty).join(Kill)
            .options(selectinload(Bounty.kill).selectinload(Kill.bounties),
                     selectinload(Bounty.kill).selectinload(Kill.faction),
                     selectinload(Bounty.kill).selectinload(Kill.ship_class),
                     selectinload(Bounty.affiliation), selectinload(Bounty.attachments),
                     selectinload(Bounty.event)))


@router.get("/api/bounties")
def bounties(request: Request, month: str | None = None, status: str = "", kill: str = "", pilot: str = ""):
    current_user(request)
    q = _load().order_by(Bounty.created_at.desc())
    if kill:
        q = q.where(Kill.code == kill.strip().upper())
        month = None
    elif pilot:
        q = q.where(Bounty.user_name == pilot).limit(1000)
        month = None
    else:
        month = month_param(month)
        q = q.where(Bounty.month == month)
    with SessionLocal() as s:
        rows = s.scalars(q).all()
        counts = {st: sum(1 for b in rows if b.status == st) for st in ("pending", "approved", "rejected")}
        if status in counts:
            rows = [b for b in rows if b.status == status]
        return {"month": month, "kill": kill or None, "pilot": pilot or None, "counts": counts,
                "rows": [bounty_json(b) for b in rows]}


class Review(BaseModel):
    action: Literal["approve", "reject", "reopen"]
    override: int | None = None
    note: str = ""


@router.post("/api/bounties/{bounty_id}/review")
async def review(request: Request, bounty_id: int, body: Review):
    u = await need_fresh(request, "approve_bounties")
    with SessionLocal() as s:
        b = s.scalar(_load().where(Bounty.id == bounty_id))
        if b is None:
            raise UserError("That bounty no longer exists.")
        if body.action == "approve":
            if body.override is not None:
                if body.override < 0:
                    raise UserError("An override can't be negative.")
                if not body.note.strip():
                    raise UserError("Add a reason when you override the amount.")
            b.status = "approved"
            b.final_payout = b.payout if body.override is None else body.override
        elif body.action == "reject":
            b.status = "rejected"
        else:
            b.status, b.final_payout = "pending", b.payout
        b.reviewed_by, b.reviewed_at, b.review_note = u["name"], utcnow(), body.note.strip()
        s.commit()
        return bounty_json(b)
