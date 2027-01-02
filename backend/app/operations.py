"""Stock custody and expense claims. Validate project membership on every read and write."""

import json
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile
from pydantic import Field, ValidationError

from . import notices
from .auth import Model, audit, current, db_for, error, limit, manager, uid
from .fieldwork import clean, jpeg, now
from .vault import read, seal

router = APIRouter(prefix="/api/ops")
DAY = 86_400_000
CATEGORIES = ("advance", "expense", "income", "refund")


def lead(u):
    return u["role"] in ("manager", "admin")


def projects(t, u):
    return t.all(
        """SELECT f.id,f.name FROM folders f JOIN people p ON p.id=f.owner
        LEFT JOIN folder_members m ON m.folder=f.id AND m.uid=?
        WHERE p.role='admin' AND (?=1 OR m.permission='edit') ORDER BY f.name""",
        (u["id"], int(lead(u))),
    )


def ensure(t, u, project, lock=False):
    if lead(u):
        record = t.one(
            "SELECT f.id FROM folders f JOIN people p ON p.id=f.owner WHERE f.id=? AND p.role='admin'",
            (project,),
        )
    else:
        record = t.one(
            """SELECT m.uid FROM folder_members m JOIN folders f ON m.folder=f.id JOIN people p ON p.id=f.owner
        WHERE p.role='admin' AND m.folder=? AND m.uid=? AND m.permission='edit'""",
            (project, u["id"]),
            lock=lock,
        )
    if not record:
        error(404, "Dự án không tồn tại hoặc bạn chưa được phân công.")


def text(v):
    if not clean(v):
        error(422, "Vui lòng nhập đủ nội dung.")
    return v.strip()


class Asset(Model):
    name: str = Field(min_length=1, max_length=100)
    stock: int = Field(strict=True, ge=1, le=100000)
    unit: str = Field(min_length=1, max_length=16)


class Line(Model):
    name: str = Field(min_length=1, max_length=130)
    qty: int = Field(strict=True, ge=1, le=1000000)
    price: int = Field(strict=True, ge=1, le=10**12)


class Invoice(Model):
    items: list[Line] = Field(min_length=1, max_length=60)


class Review(Model):
    accept: bool = Field(strict=True)
    note: str = Field(default="", max_length=500)


@router.post("/assets")
def add_asset(body: Asset, u=Depends(manager), db=Depends(db_for)):
    aid = uid()
    info = dict(name=text(body.name), stock=body.stock, unit=text(body.unit))
    with db.tx(True) as t:
        t.run(
            "INSERT INTO assets VALUES(?,?,?,?)",
            (aid, u["id"], now(), seal("stock:" + aid, info)),
        )
        audit(t, aid, u, "new")
    return {"id": aid}


def taken(t, asset=None):
    rows = t.all(
        "SELECT id,asset,details FROM tickets WHERE state IN ('out','returning')"
        + (" AND asset=?" if asset else ""),
        (asset,) if asset else (),
    )
    totals = {}
    for r in rows:
        key = r["asset"]
        totals[key] = (
            totals.get(key, 0) + read("ticket:" + r["id"], r["details"])["qty"]
        )
    return totals


def evidence(t, tid, phase, photo):
    key = uid()
    t.run(
        "INSERT INTO op_images VALUES(?,?,?,?,?)",
        (key, tid, now(), phase, seal(tid + ":" + key, photo)),
    )


def create(t, u, tid, kind, details, photo, project=None, asset=None, due=None):
    state = "out" if kind == "loan" else "pending"
    if not t.one(
        """INSERT INTO tickets(id,actor,created,project,asset,due,kind,state,details)
        VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING id""",
        (
            tid,
            u["id"],
            now(),
            project,
            asset,
            due,
            kind,
            state,
            seal("ticket:" + tid, details),
        ),
    ):
        error(409, "Phiếu đã được gửi. Hãy làm mới danh sách.")
    if photo:
        evidence(t, tid, kind, photo)
    if kind != "loan":
        notices.leaders(t, u["id"], "money")
    audit(t, tid, u, kind)
    return dict(id=tid, state=state, due=due)


@router.post("/loan")
def borrow(
    id: str = Form(pattern=r"^[a-f0-9]{24}$"),
    project: str = Form("", max_length=24),
    asset: str = Form(max_length=24),
    qty: int = Form(ge=1, le=100000),
    due: int = Form(),
    note: str = Form(max_length=500),
    file: UploadFile = File(...),
    u=Depends(current),
    db=Depends(db_for),
):
    limit(db, "stock:" + u["id"], 60, 3600)
    photo = jpeg(file)
    with db.tx(True) as t:
        if project:
            ensure(t, u, project, True)
        # Serialize checkouts without granting runtime UPDATE access to the catalog.
        # SQLite already holds BEGIN IMMEDIATE. PostgreSQL releases this lock at commit.
        if t.pg:
            t.run("SELECT pg_advisory_xact_lock(3701,hashtext(?))", (asset,))
        row = t.one("SELECT details FROM assets WHERE id=?", (asset,))
        if not row:
            error(404, "Không có vật dụng này.")
        if not now() < due <= now() + 366 * DAY:
            error(422, "Chọn hạn trả trong vòng 366 ngày tới.")
        info = read("stock:" + asset, row["details"])
        if qty + taken(t, asset).get(asset, 0) > info["stock"]:
            error(409, "Không đủ số lượng trong kho. Hãy làm mới danh sách.")
        result = create(
            t,
            u,
            id,
            "loan",
            dict(qty=qty, note=text(note), unit=info["unit"], name=info["name"]),
            photo,
            asset=asset,
            due=due,
        )
        if project:
            bind_loan(t, u, id, project)
        return result


def bind_loan(t, u, tid, project):
    if not t.one(
        """INSERT INTO loan_projects(ticket,project,actor,created) VALUES(?,?,?,?)
                    ON CONFLICT DO NOTHING RETURNING ticket""",
        (tid, project, u["id"], now()),
    ):
        error(409, "Phiếu đã gắn dự án. Hãy tải lại.")
    audit(t, tid, u, "link")


class Binding(Model):
    project: str = Field(pattern=r"^[a-f0-9]{24}$")


@router.post("/{tid}/link")
def attach_loan(tid: str, body: Binding, u=Depends(manager), db=Depends(db_for)):
    with db.tx(True) as t:
        ensure(t, u, body.project)
        if not t.one("SELECT id FROM tickets WHERE id=? AND kind='loan'", (tid,)):
            error(404, "Không có phiếu mượn.")
        bind_loan(t, u, tid, body.project)
    return {"ok": True}


@router.post("/money")
def submit(
    id: str = Form(pattern=r"^[a-f0-9]{24}$"),
    project: str = Form(max_length=24),
    kind: Literal["advance", "income", "expense", "refund"] = Form(),
    lines: str = Form(max_length=20000),
    note: str = Form(max_length=500),
    file: UploadFile | None = File(None),
    u=Depends(current),
    db=Depends(db_for),
):
    with db.tx() as t:
        ensure(t, u, project)
    limit(db, "money:" + u["id"], 70, 3600)
    try:
        entries = Invoice(items=json.loads(lines)).items
    except (ValidationError, ValueError, TypeError, RecursionError):
        error(422, "Kiểm tra các dòng vật tư, số lượng và đơn giá nguyên dương.")
    total = sum(i.qty * i.price for i in entries)
    if total > 10**12 or any(not clean(i.name) for i in entries):
        error(422, "Kiểm tra tên vật tư và tổng tiền trên phiếu.")
    if not file and kind != "advance":
        error(422, "Cần chụp hoặc đính kèm ảnh chứng từ.")
    photo = jpeg(file, 2200) if file else None
    data = dict(note=text(note), items=[i.model_dump() for i in entries], amount=total)
    with db.tx(True) as t:
        ensure(t, u, project, True)
        return create(t, u, id, kind, data, photo, project=project)


@router.post("/{tid}/return")
def give_back(
    tid: str, file: UploadFile = File(...), u=Depends(current), db=Depends(db_for)
):
    limit(db, "give:" + u["id"], 60, 3600)
    photo = jpeg(file)
    with db.tx(True) as t:
        row = t.one(
            "UPDATE tickets SET state='returning' WHERE id=? AND actor=? AND state='out' RETURNING id",
            (tid, u["id"]),
        )
        if not row:
            error(409, "Không có phiếu đang mượn của bạn.")
        evidence(t, tid, "return", photo)
        notices.leaders(t, u["id"], "return")
        audit(t, tid, u, "return")
    return {"ok": True}


@router.post("/{tid}/review")
def review(tid: str, body: Review, u=Depends(manager), db=Depends(db_for)):
    note = clean(body.note)
    if not body.accept and not note:
        error(422, "Ghi lý do từ chối.")
    with db.tx(True) as t:
        r = t.one("SELECT actor,state FROM tickets WHERE id=?", (tid,), lock=True)
        if not r or r["state"] not in ("returning", "pending"):
            error(409, "Phiếu không còn chờ duyệt.")
        if r["actor"] == u["id"]:
            error(403, "Cần một người quản lý khác xác nhận phiếu của bạn.")
        if r["state"] == "returning":
            state = "returned" if body.accept else "out"
        else:
            state = "accepted" if body.accept else "rejected"
        t.run(
            "UPDATE tickets SET state=?,reviewer=?,reviewed=?,feedback=? WHERE id=?",
            (state, u["id"], now(), seal("feedback:" + tid, note), tid),
        )
        notices.notify(
            t, r["actor"], "returned" if r["state"] == "returning" else "paid"
        )
        audit(t, tid, u, state)
    return {"state": state}


def permitted(t, tid, u):
    r = t.one("SELECT actor,project FROM tickets WHERE id=?", (tid,))
    if not r or not lead(u) and u["id"] != r["actor"]:
        error(404, "Không tìm thấy phiếu.")
    if r["project"]:
        ensure(t, u, r["project"])


@router.get("/{tid}/history")
def history(tid: str, u=Depends(current), db=Depends(db_for)):
    with db.tx() as t:
        permitted(t, tid, u)
        return dict(
            images=t.all(
                "SELECT id,phase,created FROM op_images WHERE ticket=? ORDER BY created",
                (tid,),
            ),
            events=t.all(
                "SELECT h.action,h.created,p.name FROM op_history h JOIN people p ON p.id=h.actor WHERE h.target=? ORDER BY h.created",
                (tid,),
            ),
        )


@router.get("/{tid}/photo/{key}")
def image(tid: str, key: str, u=Depends(current), db=Depends(db_for)):
    with db.tx() as t:
        permitted(t, tid, u)
        img = t.one("SELECT photo FROM op_images WHERE ticket=? AND id=?", (tid, key))
        if not img:
            error(404, "Không có ảnh.")
    return Response(read(tid + ":" + key, img["photo"], True), media_type="image/jpeg")


@router.get("/reminders")
def reminders(u=Depends(current), db=Depends(db_for)):
    with db.tx() as t:
        return t.all(
            "SELECT id,due FROM tickets WHERE actor=? AND state='out' ORDER BY due",
            (u["id"],),
        )


@router.get("/board")
def board(
    mode: Literal["money", "stock"],
    project: str = "",
    offset: int = 0,
    u=Depends(current),
    db=Depends(db_for),
):
    with db.tx() as t:
        result = {"assets": [], "projects": [], "summary": []}
        result["projects"] = projects(t, u)
        args = []
        if mode == "stock":
            used = taken(t)
            for a in t.all("SELECT id,details FROM assets ORDER BY created DESC"):
                info = read("stock:" + a["id"], a["details"])
                result["assets"].append(
                    dict(id=a["id"], **info, left=info["stock"] - used.get(a["id"], 0))
                )
            clause = "a.asset IS NOT NULL"
            if project == "none":
                clause += " AND lp.project IS NULL"
            elif project:
                ensure(t, u, project)
                clause += " AND lp.project=?"
                args.append(project)
        else:
            if project:
                ensure(t, u, project)
            totals = {
                p["id"]: dict(
                    id=p["id"], name=p["name"], pending=0, **{k: 0 for k in CATEGORIES}
                )
                for p in result["projects"]
            }
            clause = "a.project IS NOT NULL"
            if not lead(u):
                clause += " AND EXISTS (SELECT 1 FROM folder_members m WHERE m.folder=a.project AND m.uid=? AND m.permission='edit')"
                args.append(u["id"])
        if not lead(u):
            clause += " AND a.actor=?"
            args.append(u["id"])
        if mode == "money" and project:
            clause += " AND a.project=?"
            args.append(project)
            totals = {k: v for k, v in totals.items() if k == project}
        if mode == "money":
            for r in t.all(
                "SELECT a.id,a.kind,a.project,a.state,a.details FROM tickets a WHERE "
                + clause
                + " AND a.state IN ('pending','accepted')",
                tuple(args),
            ):
                if r["project"] not in totals:
                    continue
                group = totals[r["project"]]
                if r["state"] == "pending":
                    group["pending"] += 1
                else:
                    group[r["kind"]] += read("ticket:" + r["id"], r["details"])[
                        "amount"
                    ]
            result["summary"] = list(totals.values())
        data = t.all(
            """SELECT a.id,a.actor,a.created,COALESCE(a.project,lp.project) AS project,f.name AS project_name,a.kind,a.state,a.due,a.details,a.reviewed,a.feedback,
          p.name AS author,q.name AS reviewer FROM tickets a JOIN people p ON p.id=a.actor LEFT JOIN loan_projects lp ON lp.ticket=a.id LEFT JOIN folders f ON f.id=COALESCE(a.project,lp.project) LEFT JOIN people q ON q.id=a.reviewer
          WHERE """
            + clause
            + """ ORDER BY CASE WHEN a.state IN ('returning','pending') THEN 0 WHEN a.state='out' THEN 1 ELSE 2 END, a.created DESC,a.id LIMIT 41 OFFSET ?""",
            (*args, max(0, offset)),
        )
    allowed = {p["id"] for p in result["projects"]}
    for a in data[:40]:
        # A removed member still needs to return their own tools.
        if a["project"] not in allowed and not lead(u):
            a["project"] = None
            a["project_name"] = None
        a.update(read("ticket:" + a["id"], a.pop("details")))
        value = a.pop("feedback")
        a["reason"] = read("feedback:" + a["id"], value) if value else ""
    return dict(**result, rows=data[:40], more=len(data) > 40)
