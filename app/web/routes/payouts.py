"""Month-end payouts: approved totals per payee, /gc lines split at the credit limit, mark paid, CSV."""
import csv
import io

from fastapi import APIRouter, Request
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import func, select

from ...db import SessionLocal, credit_limit, get_setting
from ...models import Bounty, PayoutRecord
from ...payout import gc_lines
from ...services import UserError
from ..deps import current_user, iso, month_param, need_fresh, num

router = APIRouter()


def payout_rows(s, month: str) -> list[dict]:
    due = s.execute(select(Bounty.payee, func.count(), func.sum(Bounty.final_payout))
                    .where(Bounty.month == month, Bounty.status == "approved")
                    .group_by(Bounty.payee)).all()
    paid = dict(s.execute(select(PayoutRecord.payee, func.sum(PayoutRecord.amount))
                          .where(PayoutRecord.month == month).group_by(PayoutRecord.payee)).all())
    limit, comment = credit_limit(s), get_setting(s, "gc_comment")
    rows = []
    for payee, cnt, total in sorted(due, key=lambda r: -num(r[2])):
        total, done = num(total), num(paid.get(payee))
        remaining = max(total - done, 0)
        rows.append({"payee": payee, "count": cnt, "due": total, "paid": done, "remaining": remaining,
                     "gc": gc_lines(payee, remaining, limit, comment)})
    return rows


@router.get("/api/payouts")
def payouts(request: Request, month: str | None = None):
    current_user(request)
    month = month_param(month)
    with SessionLocal() as s:
        rows = payout_rows(s, month)
        pcount, ptotal = s.execute(select(func.count(), func.sum(Bounty.final_payout))
                                   .where(Bounty.month == month, Bounty.status == "pending")).one()
        history = s.scalars(select(PayoutRecord).where(PayoutRecord.month == month)
                            .order_by(PayoutRecord.paid_at.desc())).all()
        return {"month": month, "limit": credit_limit(s), "rows": rows,
                "pending": {"count": pcount, "total": num(ptotal)},
                "history": [{"id": h.id, "payee": h.payee, "amount": h.amount, "paid_by": h.paid_by,
                             "paid_at": iso(h.paid_at), "note": h.note} for h in history]}


@router.get("/api/payouts.csv")
def payouts_csv(request: Request, month: str | None = None):
    current_user(request)
    month = month_param(month)
    with SessionLocal() as s:
        rows = payout_rows(s, month)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["month", "payee", "bounties", "due", "paid", "remaining"])
    for r in rows:
        w.writerow([month, r["payee"], r["count"], r["due"], r["paid"], r["remaining"]])
    return Response(buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="payouts-{month}.csv"'})


class MarkPaid(BaseModel):
    month: str
    payee: str
    amount: int
    note: str = ""


@router.post("/api/payouts/mark")
async def mark_paid(request: Request, body: MarkPaid):
    u = await need_fresh(request, "mark_paid")
    if body.amount <= 0:
        raise UserError("The amount has to be above 0.")
    month = month_param(body.month)
    with SessionLocal() as s:
        s.add(PayoutRecord(month=month, payee=body.payee, amount=body.amount, paid_by=u["name"],
                           note=body.note.strip()))
        s.commit()
    return {"ok": True}
