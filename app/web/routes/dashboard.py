"""Statistics: month totals, last 12 months, top hunters, factions, running/upcoming events."""
from fastapi import APIRouter, Request
from sqlalchemy import func, select

from ...db import SessionLocal
from ...models import Bounty, Event, Faction, Kill, Ship, as_utc, utcnow
from ..deps import current_user, month_param, months_back, num
from .events import event_json

router = APIRouter()


@router.get("/api/dashboard")
def dashboard(request: Request, month: str | None = None):
    current_user(request)
    month = month_param(month)
    months = months_back(month, 12)
    with SessionLocal() as s:
        agg = s.execute(select(Bounty.month, Bounty.status, func.sum(Bounty.final_payout), func.count())
                        .where(Bounty.month.in_(months)).group_by(Bounty.month, Bounty.status)).all()
        series = {m: {"month": m, "approved": 0, "pending": 0, "count": 0} for m in months}
        for m, st, total, cnt in agg:
            if st in ("approved", "pending"):
                series[m][st] = num(total)
                series[m]["count"] += cnt
        kills = s.scalar(select(func.count(func.distinct(Bounty.kill_id)))
                         .where(Bounty.month == month, Bounty.status != "rejected")) or 0
        top = s.execute(select(Bounty.user_name, func.count(), func.sum(Bounty.final_payout))
                        .where(Bounty.month == month, Bounty.status != "rejected")
                        .group_by(Bounty.user_name).order_by(func.sum(Bounty.final_payout).desc())
                        .limit(8)).all()
        factions = s.execute(select(Faction.short, func.count(), func.sum(Bounty.final_payout))
                             .join(Kill, Kill.faction_id == Faction.id)
                             .join(Bounty, Bounty.kill_id == Kill.id)
                             .where(Bounty.month == month, Bounty.status != "rejected")
                             .group_by(Faction.short).order_by(func.count().desc())).all()
        pending_all = s.scalar(select(func.count()).select_from(Bounty).where(Bounty.status == "pending"))
        now = utcnow()
        events = [event_json(e, now) for e in
                  s.scalars(select(Event).order_by(Event.starts_at).limit(100)).all()
                  if as_utc(e.ends_at) > now][:6]
    cur = series[month]
    return {
        "month": month,
        "totals": {"approved": cur["approved"], "pending": cur["pending"], "entries": cur["count"],
                   "kills": kills},
        "series": list(series.values()),
        "top": [{"name": n, "count": c, "total": num(t)} for n, c, t in top],
        "factions": [{"name": n, "count": c, "total": num(t)} for n, c, t in factions],
        "pending_all": pending_all,
        "events": events,
    }


@router.get("/api/badges")
def badges(request: Request):
    """Counts for the menu: bounties waiting for approval, ships waiting for verification."""
    current_user(request)
    with SessionLocal() as s:
        return {
            "pending": s.scalar(select(func.count()).select_from(Bounty).where(Bounty.status == "pending")) or 0,
            "unverified": s.scalar(select(func.count()).select_from(Ship).where(Ship.verified_at.is_(None))) or 0,
        }
