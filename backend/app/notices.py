"""An opt-in notification inbox. Push payloads contain no business data or identifiers."""

import asyncio
import base64
import json
import os
import re
import time
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, Request
from pydantic import Field

from .auth import COOKIE, Model, current, db_for, digest, error, limit, uid
from .vault import read, seal

router = APIRouter(prefix="/api/notices")
VERSION = "3.9.1"
MESSAGES = {
    "update": (
        "IMT Management " + VERSION,
        "Cập nhật bản cài để nghe nhắc trả đồ về kho.",
        "projects",
    ),
    "assignment": (
        "Phân công dự án",
        "Quyền làm việc của bạn vừa được cập nhật.",
        "projects",
    ),
    "docs": ("Biên bản", "Bạn được cấp quyền xem biên bản.", "docs"),
    "check": ("Chấm công", "Có phiếu chấm công chờ duyệt.", "clock"),
    "checked": ("Chấm công", "Đã có kết quả duyệt chấm công.", "clock"),
    "money": ("Thu chi", "Có phiếu tài chính chờ duyệt.", "money"),
    "paid": ("Thu chi", "Đã có kết quả duyệt phiếu của bạn.", "money"),
    "return": ("Kho văn phòng", "Có phiếu trả đồ chờ xác nhận.", "stock"),
    "returned": ("Kho văn phòng", "Đã có kết quả xác nhận trả đồ.", "stock"),
    "due": ("Quá hạn trả đồ", "Trả đồ về kho. Chạm để mở phiếu mượn.", "stock"),
    "test": ("IMT Management", "Đã bật thông báo trên thiết bị này.", "projects"),
}


def notify(t, person, kind, key=None):
    t.run(
        """INSERT INTO notices(id,person,kind,created) VALUES(?,?,?,?) ON CONFLICT DO NOTHING""",
        (
            digest(person + ":" + key) if key else uid(),
            person,
            kind,
            int(time.time() * 1000),
        ),
    )


def leaders(t, actor, kind):
    for r in t.all(
        """SELECT p.id FROM people p LEFT JOIN supervisors s ON s.uid=p.id
                     WHERE (p.role='admin' OR s.uid IS NOT NULL) AND p.enabled=1 AND p.id<>?""",
        (actor,),
    ):
        notify(t, r["id"], kind)


def payload(k):
    title, body, tab = MESSAGES[k]
    return dict(title=title, body=body, tab=tab, **({"due": True} if k == "due" else {}))


def vapid():
    from py_vapid import Vapid

    return Vapid.from_string(os.environ["IMT_WEB_PUSH_KEY"])


def pub():
    if not os.getenv("IMT_WEB_PUSH_KEY"):
        return ""
    from cryptography.hazmat.primitives import serialization as s

    key = vapid().public_key.public_bytes(
        s.Encoding.X962, s.PublicFormat.UncompressedPoint
    )
    return base64.urlsafe_b64encode(key).decode().rstrip("=")


@router.get("")
def inbox(req: Request, u=Depends(current), db=Depends(db_for)):
    with db.tx() as t:
        rows = t.all(
            "SELECT id,created,kind,seen FROM notices WHERE person=? ORDER BY created DESC,id LIMIT 30",
            (u["id"],),
        )
        linked = t.one(
            "SELECT id FROM push_devices WHERE session_id=?",
            (digest(req.cookies[COOKIE]),),
        )
    return dict(
        version=VERSION,
        publicKey=pub(),
        linked=bool(linked),
        rows=[dict(**r, **payload(r["kind"])) for r in rows if r["kind"] in MESSAGES],
    )


@router.post("/seen")
def seen(u=Depends(current), db=Depends(db_for)):
    with db.tx(True) as t:
        t.run("UPDATE notices SET seen=1 WHERE person=? AND seen=0", (u["id"],))
    return {"ok": True}


class Subscription(Model):
    endpoint: str = Field(max_length=3000)
    p256dh: str = Field(pattern=r"^[A-Za-z0-9_-]{87}$")
    auth: str = Field(pattern=r"^[A-Za-z0-9_-]{22}$")


def trusted(url):
    try:
        p = urlsplit(url)
        return bool(
            p.scheme == "https"
            and p.path.startswith("/")
            and not p.fragment
            and re.fullmatch(
                r"fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com",
                p.netloc,
            )
        )
    except ValueError:
        return False


@router.post("/enable")
def enable(body: Subscription, req: Request, u=Depends(current), db=Depends(db_for)):
    limit(db, "subscribe:" + u["id"], 10, 3600)
    if not pub():
        error(503, "Máy chủ chưa bật thông báo web.")
    if not trusted(body.endpoint):
        error(422, "Dịch vụ thông báo chưa được hỗ trợ.")
    from cryptography.hazmat.primitives.asymmetric import ec

    try:
        ec.EllipticCurvePublicKey.from_encoded_point(
            ec.SECP256R1(), base64.urlsafe_b64decode(body.p256dh + "=")
        )
    except ValueError:
        error(422, "Thông tin thiết bị không hợp lệ.")
    key = digest(body.endpoint)
    sid = digest(req.cookies[COOKIE])
    info = dict(endpoint=body.endpoint, keys=dict(p256dh=body.p256dh, auth=body.auth))
    with db.tx(True) as t:
        t.run("DELETE FROM push_devices WHERE session_id=?", (sid,))
        t.run(
            """INSERT INTO push_devices VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
            person=excluded.person,session_id=excluded.session_id,registered=excluded.registered,subscription=excluded.subscription""",
            (key, u["id"], sid, int(time.time() * 1000), seal("push:" + key, info)),
        )
    return {"ok": True}


@router.post("/disable")
def disable(req: Request, u=Depends(current), db=Depends(db_for)):
    with db.tx(True) as t:
        t.run(
            "DELETE FROM push_devices WHERE session_id=? AND person=?",
            (digest(req.cookies[COOKIE]), u["id"]),
        )
    return {"ok": True}


def deliver(info, k):
    from pywebpush import WebPushException, webpush
    from requests import Session

    if not trusted(info["endpoint"]):
        return 400
    with Session() as session:
        session.max_redirects = 0
        try:
            res = webpush(
                subscription_info=info,
                data=json.dumps(payload(k), ensure_ascii=False),
                vapid_private_key=vapid(),
                vapid_claims={"sub": "https://datimt-scan-v2.onrender.com"},
                timeout=6,
                headers={"Urgency": "high"},
                ttl=1800,
                requests_session=session,
            )
            return res.status_code
        except WebPushException as exc:
            return exc.response.status_code if exc.response is not None else 503


def send(db, device, k):
    try:
        result = deliver(read("push:" + device["id"], device["subscription"]), k)
        if result in (404, 410):
            with db.tx(True) as t:
                t.run(
                    "DELETE FROM push_devices WHERE id=? AND registered=?",
                    (device["id"], device["registered"]),
                )
        return 200 <= result < 300
    except Exception:
        # Never log a subscription URL, payload, credentials or a transport exception.
        return False


@router.post("/test")
def test(req: Request, u=Depends(current), db=Depends(db_for)):
    limit(db, "testpush:" + u["id"], 6, 3600)
    with db.tx() as t:
        device = t.one(
            "SELECT * FROM push_devices WHERE session_id=? AND person=?",
            (digest(req.cookies[COOKIE]), u["id"]),
        )
    if not device or not send(db, device, "test"):
        error(503, "Chưa gửi được đến dịch vụ đẩy. Hãy bật lại thông báo.")
    return {"ok": True}


def dispatch(db, initial=False, deadlines=False):
    stamp = int(time.time() * 1000)
    with db.tx(True) as t:
        if initial:
            for r in t.all("SELECT id FROM people WHERE enabled=1"):
                notify(t, r["id"], "update", "version-" + VERSION)
        if deadlines:
            for r in t.all(
                """SELECT id,actor FROM tickets WHERE state='out' AND due<=?""",
                (stamp,),
            ):
                notify(
                    t, r["actor"], "due", r["id"] + str((stamp + 25200000) // 86400000)
                )
        rows = t.all("""UPDATE notices SET dispatched=1 WHERE id IN
            (SELECT id FROM notices WHERE dispatched=0 ORDER BY created LIMIT 100)
            AND dispatched=0 RETURNING person,kind,created""")
        jobs = []
        for r in rows:
            if r["created"] < stamp - 1800000:
                continue
            for d in t.all(
                """SELECT d.* FROM push_devices d JOIN sessions s ON s.digest=d.session_id
                JOIN people p ON p.id=d.person WHERE d.person=? AND d.registered<=? AND s.expires>? AND p.enabled=1
                AND s.uid=d.person""",
                (r["person"], r["created"], stamp // 1000),
            ):
                jobs.append((d, r["kind"]))
    for device, k in jobs:
        send(db, device, k)
    return len(rows)


async def worker(state):
    initial = True
    last = 0
    while True:
        try:
            await asyncio.wait_for(state.notify_event.wait(), timeout=60)
        except asyncio.TimeoutError:
            pass
        state.notify_event.clear()
        if state.db is None:
            continue
        try:
            due = time.monotonic() - last >= 60 or initial
            n = await asyncio.to_thread(dispatch, state.db, initial, due)
            if due:
                last = time.monotonic()
            initial = False
            if n == 100:
                state.notify_event.set()
        except Exception:
            # The next wake retries a failed database transaction.
            continue


@router.post("/seen/{nid}")
def one_seen(nid: str, u=Depends(current), db=Depends(db_for)):
    with db.tx(True) as t:
        t.run("UPDATE notices SET seen=1 WHERE person=? AND id=?", (u["id"], nid))
    return {"ok": True}
