"""Payout tables (Enemy ID, Ship type, Your ID) and damage brackets."""
from fastapi import APIRouter, Request
from pydantic import BaseModel
from sqlalchemy import select

from ...db import SessionLocal
from ...models import Affiliation, DamageBracket, Faction, ShipClass
from ...services import UserError
from ..deps import current_user, need_fresh

router = APIRouter()

TABLES = {"factions": Faction, "classes": ShipClass, "affiliations": Affiliation}


def _row(r) -> dict:
    return {"id": r.id, "label": r.label, "short": r.short, "value": r.value, "sort": r.sort, "active": r.active}


def _all(s) -> dict:
    out = {k: [_row(r) for r in s.scalars(select(m).order_by(m.sort, m.id)).all()] for k, m in TABLES.items()}
    out["brackets"] = [{"id": b.id, "min_pct": b.min_pct, "max_pct": b.max_pct, "mult": b.mult}
                       for b in s.scalars(select(DamageBracket).order_by(DamageBracket.min_pct)).all()]
    return out


@router.get("/api/tables")
def tables(request: Request):
    current_user(request)
    with SessionLocal() as s:
        return _all(s)


class BracketIn(BaseModel):
    id: int | None = None
    min_pct: int
    max_pct: int
    mult: float


# Own path, so the generic /api/tables/{kind} route can never swallow it.
@router.post("/api/brackets")
async def save_bracket(request: Request, body: BracketIn):
    await need_fresh(request, "manage_tables")
    if not (0 <= body.min_pct <= body.max_pct <= 100) or body.mult < 0:
        raise UserError("A bracket needs 0 ≤ from ≤ to ≤ 100 and a multiplier of 0 or more.")
    with SessionLocal() as s:
        others = s.scalars(select(DamageBracket).where(DamageBracket.id != (body.id or -1))).all()
        if any(o.min_pct <= body.max_pct and body.min_pct <= o.max_pct for o in others):
            raise UserError("Brackets can't overlap.")
        row = s.get(DamageBracket, body.id) if body.id else None
        if row is None:
            row = DamageBracket()
            s.add(row)
        row.min_pct, row.max_pct, row.mult = body.min_pct, body.max_pct, body.mult
        s.commit()
        return _all(s)


class RowIn(BaseModel):
    id: int | None = None
    label: str
    short: str
    value: int
    sort: int = 99
    active: bool = True


@router.post("/api/tables/{kind}")
async def save_row(request: Request, kind: str, body: RowIn):
    await need_fresh(request, "manage_tables")
    model = TABLES.get(kind)
    if model is None:
        raise UserError("Unknown table.")
    if body.value < 0:
        raise UserError("Credits can't be negative.")
    if not body.label.strip() or not body.short.strip():
        raise UserError("Fill in both the name and the short name.")
    with SessionLocal() as s:
        row = s.get(model, body.id) if body.id else None
        if row is None:
            row = model()
            s.add(row)
        row.label, row.short, row.value = body.label.strip(), body.short.strip(), body.value
        row.sort, row.active = body.sort, body.active
        s.commit()
        return _all(s)
