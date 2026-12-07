"""Ship registry: officers verify the in-game ID ('Your ID') of members' ships."""
from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel
from sqlalchemy import func, select

from ...db import SessionLocal
from ...models import Affiliation, Attachment, Bounty, Ship, utcnow
from ...services import UserError
from ..deps import attachment_json, current_user, iso, need_fresh

router = APIRouter()


def ship_json(s, sh: Ship, affs: dict) -> dict:
    id_proofs = s.scalars(select(Attachment).where(Attachment.ship_id == sh.id, Attachment.kind == "id_proof")
                          .order_by(Attachment.created_at.desc()).limit(4)).all()
    used = s.execute(select(Bounty.affiliation_id, func.count()).where(Bounty.ship_id == sh.id)
                     .group_by(Bounty.affiliation_id)).all()
    return {
        "id": sh.id, "name": sh.name, "owner_name": sh.owner_name, "created_at": iso(sh.created_at),
        "affiliation_id": sh.affiliation_id,
        "affiliation": affs[sh.affiliation_id].short if sh.affiliation_id in affs else None,
        "verified": sh.verified_at is not None, "verified_by": sh.verified_by,
        "verified_at": iso(sh.verified_at),
        "id_proofs": [attachment_json(a) for a in id_proofs],
        "ids_used": [{"affiliation": affs[a].short if a in affs else str(a), "count": c} for a, c in used],
    }


@router.get("/api/ships")
def ships(request: Request, show: str = "unverified"):
    current_user(request)
    with SessionLocal() as s:
        affs = {a.id: a for a in s.scalars(select(Affiliation).order_by(Affiliation.sort)).all()}
        q = select(Ship).order_by(Ship.created_at.desc())
        if show != "all":
            q = q.where(Ship.verified_at.is_(None))
        rows = s.scalars(q.limit(500)).all()
        unverified = s.scalar(select(func.count()).select_from(Ship).where(Ship.verified_at.is_(None)))
        return {"rows": [ship_json(s, sh, affs) for sh in rows], "unverified": unverified,
                "affiliations": [{"id": a.id, "short": a.short, "label": a.label} for a in affs.values()]}


class Verify(BaseModel):
    affiliation_id: int | None = None
    action: Literal["verify", "unverify"] = "verify"


@router.post("/api/ships/{ship_id}/verify")
async def verify_ship(request: Request, ship_id: int, body: Verify):
    u = await need_fresh(request, "verify_ships")
    with SessionLocal() as s:
        sh = s.get(Ship, ship_id)
        if sh is None:
            raise UserError("That ship doesn't exist.")
        if body.action == "unverify":
            sh.verified_at, sh.verified_by = None, None
        else:
            if body.affiliation_id is None or s.get(Affiliation, body.affiliation_id) is None:
                raise UserError("Pick the ID shown on the ship.")
            sh.affiliation_id, sh.verified_at, sh.verified_by = body.affiliation_id, utcnow(), u["name"]
        s.commit()
        affs = {a.id: a for a in s.scalars(select(Affiliation)).all()}
        return ship_json(s, sh, affs)
