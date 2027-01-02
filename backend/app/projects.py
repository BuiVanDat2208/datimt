"""Projects reuse shared folders and their permission checks. Reports are immutable."""

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, Response
from pydantic import Field

from .auth import Model, audit, current, db_for, error, limit, manager, uid
from .fieldwork import VN, clean, now
from .operations import CATEGORIES, DAY, ensure, lead, text
from .vault import read, seal

router = APIRouter(prefix="/api")


class Profile(Model):
    name: str = Field(min_length=1, max_length=90)
    location: str = Field(default="", max_length=180)
    budget: int = Field(default=0, strict=True, ge=0, le=10**15)


def save(t, u, pid, body):
    others = t.one(
        "SELECT id FROM folders WHERE owner=(SELECT id FROM people WHERE role='admin') AND name=? AND id<>?",
        (text(body.name), pid),
    )
    if others:
        error(409, "Tên dự án đã được dùng.")
    data = seal(
        "project:" + pid, dict(location=clean(body.location), budget=body.budget)
    )
    t.run(
        "INSERT INTO project_info VALUES(?,?) ON CONFLICT(project) DO UPDATE SET profile=excluded.profile",
        (pid, data),
    )
    audit(t, pid, u, "project.save")


@router.post("/projects")
def create(body: Profile, u=Depends(manager), db=Depends(db_for)):
    pid = uid()
    with db.tx(True) as t:
        if not t.one(
            """INSERT INTO folders(id,name,owner,created)
            SELECT ?,?,id,? FROM people WHERE role='admin' ON CONFLICT DO NOTHING RETURNING id""",
            (pid, text(body.name), now()),
        ):
            error(409, "Tên dự án đã được dùng.")
        save(t, u, pid, body)
        audit(t, pid, u, "project.create")
    return {"id": pid}


@router.patch("/projects/{pid}")
def update(pid: str, body: Profile, u=Depends(manager), db=Depends(db_for)):
    with db.tx(True) as t:
        ensure(t, u, pid)
        # Serialize changes to shared names. Old reports keep the original name.
        t.one("SELECT id FROM people WHERE role='admin'", lock=True)
        save(t, u, pid, body)
        t.run("UPDATE folders SET name=? WHERE id=?", (text(body.name), pid))
    return {"id": pid}


def profile(row, u):
    raw = row.pop("profile")
    row.update(
        read("project:" + row["id"], raw) if raw else dict(location="", budget=0)
    )
    if not lead(u):
        row.pop("budget")
    return row


@router.get("/projects")
def catalog(u=Depends(current), db=Depends(db_for)):
    # Counts only. Opening the directory must not load invoices, photos or reports.
    with db.tx() as t:
        rows = t.all(
            """WITH scope AS (
            SELECT f.id,f.name,f.created,i.profile FROM folders f JOIN people p ON p.id=f.owner
            LEFT JOIN project_info i ON i.project=f.id
            LEFT JOIN folder_members m ON m.folder=f.id AND m.uid=?
            WHERE p.role='admin' AND (?=1 OR m.permission='edit')
        ),counts AS (
            SELECT COALESCE(a.project,l.project) AS project,
                SUM(CASE WHEN a.state IN ('out','returning') THEN 1 ELSE 0 END) AS borrowed,
                SUM(CASE WHEN a.state IN ('pending','returning') THEN 1 ELSE 0 END) AS pending,
                SUM(CASE WHEN a.state='out' AND a.due<? THEN 1 ELSE 0 END) AS overdue
            FROM tickets a LEFT JOIN loan_projects l ON l.ticket=a.id
            WHERE a.state IN ('out','returning','pending') AND (?=1 OR a.actor=?)
            GROUP BY COALESCE(a.project,l.project))
        SELECT s.*,COALESCE(c.borrowed,0) AS borrowed,COALESCE(c.pending,0) AS pending,
            COALESCE(c.overdue,0) AS overdue,
            (SELECT COUNT(*) FROM document_folder d WHERE d.folder=s.id) AS docs,
            (SELECT COUNT(*) FROM folder_members m JOIN people p ON p.id=m.uid WHERE m.folder=s.id AND p.enabled=1) AS team
        FROM scope s LEFT JOIN counts c ON c.project=s.id ORDER BY s.created DESC,s.id""",
            (u["id"], int(lead(u)), now(), int(lead(u)), u["id"]),
        )
    return [profile(r, u) for r in rows]


class Period(Model):
    start: str = Field(default="", max_length=10)
    end: str = Field(default="", max_length=10)
    note: str = Field(default="", max_length=1500)


def bounds(body):
    try:

        def ms(v):
            return int(
                datetime.strptime(v, "%Y-%m-%d").replace(tzinfo=VN).timestamp() * 1000
            )

        start = ms(body.start) if body.start else 0
        stop = ms(body.end) + DAY if body.end else 2**63 - 1
    except (ValueError, OverflowError):
        error(422, "Kiểm tra ngày lập báo cáo.")
    if start >= stop:
        error(422, "Ngày bắt đầu phải trước hoặc trùng ngày kết thúc.")
    return start, stop


def collect(t, pid, u, body, full):
    ensure(t, u, pid)
    info = profile(
        t.one(
            """SELECT f.id,f.name,i.profile FROM folders f LEFT JOIN project_info i ON i.project=f.id WHERE f.id=?""",
            (pid,),
        ),
        u,
    )
    start, stop = bounds(body)
    stamp = now()
    rows = t.all(
        """SELECT a.id,a.kind,a.created,a.details,a.state,a.due,a.reviewed,p.name AS author,q.name AS reviewer
        FROM tickets a JOIN people p ON p.id=a.actor LEFT JOIN people q ON q.id=a.reviewer
        LEFT JOIN loan_projects l ON l.ticket=a.id
        WHERE (a.project=? OR l.project=?) AND (?=1 OR a.actor=?)
        AND ((a.created>=? AND a.created<?) OR a.state IN ('out','returning'))
        ORDER BY a.created DESC,a.id""",
        (pid, pid, int(lead(u)), u["id"], start, stop),
    )
    totals = {k: 0 for k in CATEGORIES}
    totals.update(pending=0, borrowed=0, returned=0, overdue=0, waiting=0)
    items = []
    for a in rows:
        state = a["state"]
        if state == "accepted" or full or len(items) < 5:
            a.update(read("ticket:" + a["id"], a.pop("details")))
        if state == "accepted":
            totals[a["kind"]] += a["amount"]
        elif state == "pending":
            totals["pending"] += 1
        elif state in ("out", "returning"):
            totals["borrowed"] += 1
            totals["waiting"] += int(state == "returning")
            totals["overdue"] += int(state == "out" and a["due"] < stamp)
        elif state == "returned":
            totals["returned"] += 1
        if full or len(items) < 5:
            items.append(a)
    return dict(
        project=info,
        totals=totals,
        created=stamp,
        author=u["name"],
        personal=not lead(u),
        start=body.start,
        end=body.end,
        note=clean(body.note, 1500),
        items=items,
    )


@router.get("/projects/{pid}")
def overview(pid: str, u=Depends(current), db=Depends(db_for)):
    with db.tx() as t:
        return collect(t, pid, u, Period(), False)


@router.post("/projects/{pid}/reports")
def snapshot(pid: str, body: Period, u=Depends(current), db=Depends(db_for)):
    limit(db, "reports:" + u["id"], 40, 3600)
    rid = uid()
    with db.tx(True) as t:
        if t.pg:
            t.run("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
        report = collect(t, pid, u, body, True)
        summary = {
            k: report[k]
            for k in ("created", "start", "end", "author", "personal", "totals")
        }
        t.run(
            "INSERT INTO project_reports VALUES(?,?,?,?,?,?,?)",
            (
                rid,
                pid,
                u["id"],
                report["created"],
                int(report["personal"]),
                seal("summary:" + rid, summary),
                seal("report:" + rid, report),
            ),
        )
        audit(t, rid, u, "report")
    return dict(id=rid, **summary)


@router.get("/projects/{pid}/reports")
def reports(pid: str, offset: int = 0, u=Depends(current), db=Depends(db_for)):
    with db.tx() as t:
        ensure(t, u, pid)
        rows = t.all(
            """SELECT id,summary FROM project_reports WHERE project=? AND (?=1 OR (actor=? AND personal=1))
                     ORDER BY created DESC,id LIMIT 21 OFFSET ?""",
            (pid, int(lead(u)), u["id"], max(0, offset)),
        )
    return dict(
        rows=[
            dict(id=r["id"], **read("summary:" + r["id"], r["summary"]))
            for r in rows[:20]
        ],
        more=len(rows) > 20,
    )


@router.get("/project-reports/{rid}/{fmt}")
def download(
    rid: str, fmt: Literal["xlsx", "pdf"], u=Depends(current), db=Depends(db_for)
):
    with db.tx() as t:
        row = t.one(
            "SELECT project,actor,personal FROM project_reports WHERE id=?", (rid,)
        )
        if not row or not lead(u) and (row["actor"] != u["id"] or not row["personal"]):
            error(404, "Không tìm thấy báo cáo.")
        ensure(t, u, row["project"])
        raw = t.one("SELECT snapshot FROM project_reports WHERE id=?", (rid,))[
            "snapshot"
        ]
    from . import project_export

    report = read("report:" + rid, raw)
    ext = (
        "pdf"
        if fmt == "pdf"
        else "vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    data = project_export.generate(report, fmt)
    return Response(
        data,
        media_type="application/" + ext,
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''Bao_cao_{rid[:10]}.{fmt}"
        },
    )
