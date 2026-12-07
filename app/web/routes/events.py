"""Events: list, detail (delivery stats or bounty-event totals), create/edit."""
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel
from sqlalchemy import func, select

from ...db import SessionLocal
from ...models import Bounty, Delivery, Event, as_utc, utcnow
from ...services import UserError
from ..deps import attachment_json, current_user, iso, local_input, need_fresh, num, parse_local

router = APIRouter()


def event_json(e: Event, now: datetime) -> dict:
    start, end = as_utc(e.starts_at), as_utc(e.ends_at)
    return {
        "id": e.id, "name": e.name, "kind": e.kind, "starts_at": iso(start), "ends_at": iso(end),
        "starts_local": local_input(start), "ends_local": local_input(end),
        "state": "running" if start <= now < end else ("upcoming" if now < start else "ended"),
        "mode": e.mode, "value": e.value, "commodities": e.commodity_list(),
        "target_amount": e.target_amount, "proof_required": e.proof_required, "note": e.note,
        "created_by": e.created_by,
    }


@router.get("/api/events")
def events(request: Request):
    current_user(request)
    now = utcnow()
    with SessionLocal() as s:
        rows = s.scalars(select(Event).order_by(Event.starts_at.desc())).all()
        return {"rows": [event_json(e, now) for e in rows]}


@router.get("/api/events/{event_id}")
def event_detail(request: Request, event_id: int):
    current_user(request)
    with SessionLocal() as s:
        e = s.get(Event, event_id)
        if e is None:
            raise UserError("That event doesn't exist.")
        out = {"event": event_json(e, utcnow())}
        if e.kind == "delivery":
            by_pilot = s.execute(select(Delivery.user_name, func.sum(Delivery.amount), func.count())
                                 .where(Delivery.event_id == e.id).group_by(Delivery.user_name)
                                 .order_by(func.sum(Delivery.amount).desc())).all()
            by_commodity = s.execute(select(Delivery.commodity, func.sum(Delivery.amount))
                                     .where(Delivery.event_id == e.id).group_by(Delivery.commodity)
                                     .order_by(func.sum(Delivery.amount).desc())).all()
            recent = s.scalars(select(Delivery).where(Delivery.event_id == e.id)
                               .order_by(Delivery.created_at.desc()).limit(200)).all()
            out["delivery"] = {
                "total": sum(num(a) for _, a in by_commodity),
                "by_pilot": [{"name": n, "amount": num(a), "runs": r} for n, a, r in by_pilot],
                "by_commodity": [{"name": n, "amount": num(a)} for n, a in by_commodity],
                "recent": [{"id": d.id, "user_name": d.user_name, "ship_name": d.ship_name,
                            "commodity": d.commodity, "amount": d.amount, "proof_text": d.proof_text,
                            "created_at": iso(d.created_at),
                            "attachments": [attachment_json(a) for a in d.attachments]} for d in recent],
            }
        else:
            stats = s.execute(select(Bounty.status, func.count(), func.sum(Bounty.final_payout))
                              .where(Bounty.event_id == e.id).group_by(Bounty.status)).all()
            out["bounty"] = [{"status": st, "count": c, "total": num(t)} for st, c, t in stats]
        return out


class EventIn(BaseModel):
    id: int | None = None
    name: str
    kind: Literal["bounty", "delivery"]
    starts: str
    ends: str
    mode: Literal["multiplier", "flat"] | None = None
    value: float = 0
    commodities: list[str] = []
    target_amount: int | None = None
    proof_required: bool = False
    note: str = ""


@router.post("/api/events")
async def save_event(request: Request, body: EventIn):
    u = await need_fresh(request, "manage_events")
    if not body.name.strip():
        raise UserError("Give the event a name.")
    start, end = parse_local(body.starts), parse_local(body.ends)
    if end <= start:
        raise UserError("The event has to end after it starts.")
    if body.kind == "bounty" and (body.mode is None or body.value <= 0):
        raise UserError("An exceptional bounty needs a multiplier or flat amount above 0.")
    with SessionLocal() as s:
        e = s.get(Event, body.id) if body.id else None
        if e is None:
            e = Event(created_by=u["name"])
            s.add(e)
        e.name, e.kind, e.starts_at, e.ends_at = body.name.strip(), body.kind, start, end
        e.mode = body.mode if body.kind == "bounty" else None
        e.value = body.value if body.kind == "bounty" else 0
        e.commodities = "\n".join(c.strip() for c in body.commodities if c.strip()) if body.kind == "delivery" else ""
        e.target_amount = body.target_amount if body.kind == "delivery" else None
        e.proof_required = body.proof_required
        e.note = body.note.strip()
        s.commit()
        return event_json(e, utcnow())
