"""Calls every API endpoint once, with Discord faked."""
import time
from datetime import timedelta

from fastapi import Request
from fastapi.testclient import TestClient

from app import discord_api
from app.db import SessionLocal
from app.models import Event, utcnow
from app.permissions import PERMISSIONS
from app.services import log_bounty, log_delivery
from app.storage import save_bytes
from app.web import main


async def _no_roles(uid):
    return []


async def _roles():
    return [{"id": "77", "name": "Officer", "position": 3, "color": 0}]


discord_api.bot_member_roles = _no_roles
discord_api.guild_roles = _roles


@main.app.get("/_test_login")
def _test_login(request: Request):
    request.session["user"] = {"id": "1", "name": "Owner", "roles": [], "perms": sorted(PERMISSIONS),
                               "exp": time.time() + 3600}
    return {"ok": 1}


main.app.router.routes.insert(0, main.app.router.routes.pop())  # before the React catch-all


def _routes(router):
    for r in router.routes:
        if hasattr(r, "original_router"):
            yield from _routes(r.original_router)
        else:
            for m in getattr(r, "methods", None) or ():
                yield m, r.path


def test_routes_are_unique():
    seen = list(_routes(main.app.router))
    assert len(seen) == len(set(seen)) and len(seen) > 20


def test_api_end_to_end():
    with TestClient(main.app) as c:
        with SessionLocal() as s:
            now = utcnow()
            ev = Event(name="Web Run", kind="delivery", starts_at=now - timedelta(hours=1),
                       ends_at=now + timedelta(days=1), commodities="Cardamine", target_amount=10000)
            s.add(ev)
            s.commit()
            png = save_bytes(b"\x89PNG\r\n\x1a\n" + b"0" * 50, "image/png", "k.png")
            r = log_bounty(s, user_id="1", user_name="owner", ship_name="DTR-Web", damage=61,
                           victim="=OC=Kade", faction_id=1, class_id=1, affiliation_id=1, proofs=[png])
            log_delivery(s, user_id="1", user_name="owner", event_id=ev.id, ship_name="DTR-Web",
                         commodity="Cardamine", amount=3600)
            bid, month, eid, code = r.bounty.id, r.bounty.month, ev.id, r.kill.code

        assert c.get("/api/me").json()["user"] is None
        assert c.get("/api/dashboard").status_code == 401
        assert c.get("/media/" + png["path"]).status_code == 401
        c.get("/_test_login")
        me = c.get("/api/me").json()
        assert me["user"]["name"] == "Owner" and me["csrf"]
        h = {"x-csrf-token": me["csrf"]}

        for path in ["/api/dashboard", "/api/bounties", f"/api/bounties?kill={code}", "/api/payouts",
                     "/api/events", f"/api/events/{eid}", "/api/ships", "/api/ships?show=all",
                     "/api/tables", "/api/settings", "/api/payouts.csv", "/api/search?q=kade", "/api/badges", "/api/bounties?pilot=owner",
                     "/healthz", "/media/" + png["path"]]:
            assert c.get(path).status_code == 200, path
        assert "root:" not in c.get("/media/../../etc/passwd").text
        assert "root:" not in c.get("/media/%2e%2e/%2e%2e/etc/passwd").text
        assert c.get("/api/search?q=kade").json()["kills"][0]["code"] == code
        b = c.get("/api/bounties").json()["rows"][0]
        assert b["formula"].startswith("(150K (Phoenix/Zoner)") and b["attachments"]

        review = f"/api/bounties/{bid}/review"
        assert c.post(review, json={"action": "approve"}).status_code == 400            # no CSRF
        assert c.post(review, json={"action": "approve", "override": 1}, headers=h).status_code == 400
        assert c.post(review, json={"action": "approve"}, headers=h).json()["status"] == "approved"
        pay = c.get(f"/api/payouts?month={month}").json()
        assert pay["rows"][0]["gc"] == ["/gc DTR-Web 157500 DTR Bounties"]
        assert c.post("/api/payouts/mark", json={"month": month, "payee": "DTR-Web", "amount": 157500},
                      headers=h).status_code == 200
        assert c.get(f"/api/payouts?month={month}").json()["rows"][0]["remaining"] == 0
        assert c.get("/api/dashboard").json()["totals"]["approved"] == 157500

        ev2 = c.post("/api/events", json={"name": "Raid", "kind": "bounty", "starts": "2026-12-01T18:00",
                                          "ends": "2026-12-07T23:00", "mode": "multiplier", "value": 5},
                     headers=h)
        assert ev2.status_code == 200 and ev2.json()["starts_local"] == "2026-12-01T18:00"
        assert c.get(f"/api/events/{eid}").json()["delivery"]["total"] == 3600
        assert c.post("/api/tables/factions", json={"id": 2, "label": "Militant Zoners", "short": "Militant Zoners",
                                                    "value": 112500, "sort": 1}, headers=h).status_code == 200
        assert c.post("/api/brackets", json={"min_pct": 20, "max_pct": 30, "mult": 1}, headers=h).status_code == 400
        st = c.post("/api/settings/roles", json={"granted": {"77": ["approve_bounties", "bogus"]}}, headers=h).json()
        assert st["granted"] == {"77": ["approve_bounties"]}
        assert c.post("/api/settings/general", json={"credit_limit": 2_000_000_000, "gc_comment": "DTR Bounties"},
                      headers=h).status_code == 200
        ship = c.get("/api/ships").json()["rows"][0]
        v = c.post(f"/api/ships/{ship['id']}/verify", json={"affiliation_id": 1}, headers=h).json()
        assert v["verified"] is True
        assert c.post("/auth/logout").status_code == 200
        assert c.get("/api/me").json()["user"] is None
