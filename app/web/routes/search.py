"""Search for the ⌘K command menu: kills, pilots, ships, events."""
from fastapi import APIRouter, Request
from sqlalchemy import func, or_, select

from ...db import SessionLocal
from ...models import Bounty, Event, Kill, Ship
from ..deps import current_user

router = APIRouter()


@router.get("/api/search")
def search(request: Request, q: str = ""):
    current_user(request)
    q = q.strip()
    if len(q) < 2:
        return {"kills": [], "pilots": [], "ships": [], "events": []}
    like = f"%{q.lower()}%"
    with SessionLocal() as s:
        kills = s.scalars(select(Kill).where(or_(func.lower(Kill.code).like(like), func.lower(Kill.victim).like(like)))
                          .order_by(Kill.created_at.desc()).limit(6)).all()
        pilots = s.execute(select(Bounty.user_name, func.count()).where(func.lower(Bounty.user_name).like(like))
                           .group_by(Bounty.user_name).limit(5)).all()
        ships = s.scalars(select(Ship).where(Ship.name_norm.like(like)).limit(5)).all()
        events = s.scalars(select(Event).where(func.lower(Event.name).like(like))
                           .order_by(Event.starts_at.desc()).limit(5)).all()
        return {
            "kills": [{"code": k.code, "victim": k.victim, "faction": k.faction.short,
                       "class": k.ship_class.short} for k in kills],
            "pilots": [{"name": n, "count": c} for n, c in pilots],
            "ships": [{"id": sh.id, "name": sh.name, "verified": sh.verified_at is not None} for sh in ships],
            "events": [{"id": e.id, "name": e.name, "kind": e.kind} for e in events],
        }
