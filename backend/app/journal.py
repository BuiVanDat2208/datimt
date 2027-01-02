"""Paginated activity by uploader. No blobs or invoice contents in the listing."""

from fastapi import APIRouter, Depends, Query
from pydantic import Field

from .auth import Model, db_for, error, manager
from .fieldwork import clean, now
from .projects import Period, bounds

router = APIRouter(prefix="/api/journal")
PAGE = 25


def allow_scan(t, u, event):
    if u["role"] != "admin" and not t.one(
        """
        SELECT s.id FROM scan_events s JOIN document_folder d ON d.doc=s.doc
        JOIN folders f ON f.id=d.folder JOIN people p ON p.id=f.owner
        WHERE s.id=? AND p.role='admin'""",
        (event,),
    ):
        error(404, "Không có lượt đọc này.")


class Assign(Model):
    actors: list[str] = Field(min_length=1, max_length=200)
    team: str = Field(max_length=60)


@router.get("/teams")
def teams(u=Depends(manager), db=Depends(db_for)):
    with db.tx() as t:
        return t.all("""SELECT p.id,p.name,p.account,COALESCE((SELECT team FROM upload_teams g
          WHERE g.actor=p.id ORDER BY since_ms DESC LIMIT 1),'') AS team
          FROM people p WHERE p.enabled=1 ORDER BY p.name,p.account""")


@router.post("/teams")
def assign(body: Assign, u=Depends(manager), db=Depends(db_for)):
    team = clean(" ".join(body.team.split()), 60)
    if team == "-":
        error(422, "Đổi tên nhóm.")
    with db.tx(True) as t:
        for actor in sorted(set(body.actors)):
            if not t.one(
                "SELECT id FROM people WHERE id=? AND enabled=1", (actor,), lock=True
            ):
                error(404, "Không tìm thấy thành viên.")
            latest = t.one(
                "SELECT team,since_ms FROM upload_teams WHERE actor=? ORDER BY since_ms DESC LIMIT 1",
                (actor,),
            )
            if team != (latest["team"] if latest else ""):
                stamp = max(now(), latest["since_ms"] + 1 if latest else 0)
                t.run(
                    "INSERT INTO upload_teams VALUES(?,?,?,?)",
                    (actor, stamp, team, u["id"]),
                )
    return {"ok": True}


# The same filters, aggregation, ordering and paging run over synthetic and live rows.
# The simulation reads no workspace records and never inserts a synthetic identity.
DEMO = """
digits(n) AS (VALUES (0),(1),(2),(3),(4),(5),(6),(7),(8),(9)),
samples AS (SELECT a.n*10+b.n+1 AS pr,c.n*10+d.n+1 AS seq
 FROM digits a CROSS JOIN digits b CROSS JOIN digits c CROSS JOIN digits d WHERE a.n<2),
numbers AS (SELECT *,((pr-1)/4)*20+((seq-1)-((seq-1)/20)*20)+1 AS person FROM samples),
events AS (SELECT 'BC-'||pr||'-'||seq AS id,'report' AS category,
 'Dự án '||pr AS folder,'p'||pr AS project,'nv'||person AS actor,
 'Nhân viên '||person AS name,'nv'||person AS account,'Tổ '||(((pr-1)/4)+1) AS team,
 CAST(? AS BIGINT)-((100-seq)*20+20-pr)*60000 AS created,
 'Báo cáo '||seq AS title,'' AS doc,0 AS page_no,'' AS outcome,0 AS proposed,
 0 AS revision,'Báo cáo dự án' AS kind FROM numbers)
"""

REAL = """
entries_log(id,category,actor,created,project,doc,page_no,outcome,proposed,revision,kind) AS (
 SELECT s.id,'scan',s.actor,s.created,df.folder,s.doc,s.page_no,s.outcome,s.proposed,r.revision,s.kind
 FROM scan_events s LEFT JOIN scan_reviews r ON r.event=s.id LEFT JOIN document_folder df ON df.doc=s.doc
 UNION ALL SELECT h.id,'doc',h.actor,h.created,df.folder,h.doc,0,'',0,NULL,'Tạo biên bản'
 FROM history h LEFT JOIN document_folder df ON df.doc=h.doc WHERE h.rev=1 AND h.action='Tạo biên bản'
 UNION ALL SELECT a.id,'fault',a.actor,a.created,df.folder,a.doc,a.page_no,'',0,NULL,'Báo lỗi máy'
 FROM fault_reports a LEFT JOIN document_folder df ON df.doc=a.doc
 UNION ALL SELECT r.id,'report',r.actor,r.created,r.project,NULL,0,'',0,NULL,
 CASE WHEN r.personal=1 THEN 'Báo cáo cá nhân' ELSE 'Báo cáo dự án' END FROM project_reports r
 UNION ALL SELECT h.id,'project',h.actor,h.created,h.target,NULL,0,'',0,NULL,'Tạo dự án'
 FROM op_history h JOIN folders f ON f.id=h.target JOIN people p ON p.id=f.owner
 WHERE h.action='project.create' AND p.role='admin'
 UNION ALL SELECT a.id,a.kind,a.actor,a.created,COALESCE(a.project,l.project),NULL,0,a.state,0,NULL,
 CASE a.kind WHEN 'expense' THEN 'Phiếu chi' WHEN 'income' THEN 'Phiếu thu' WHEN 'advance' THEN 'Tạm ứng'
 WHEN 'refund' THEN 'Hoàn ứng' ELSE 'Mượn đồ' END FROM tickets a LEFT JOIN loan_projects l ON l.ticket=a.id
 UNION ALL SELECT a.id,'shift',a.actor,a.submitted,SHIFT_PROJECT,NULL,0,a.state,0,NULL,
 CASE WHEN a.action='in' THEN 'Vào ca' ELSE 'Ra ca' END
 FROM attendance a LEFT JOIN attendance_context c ON c.attendance_id=a.id WHERE a.submitted IS NOT NULL
),
events AS (SELECT e.*,COALESCE(f.name,'Ngoài dự án') AS folder,p.name,p.account,COALESCE(d.title,'') AS title,
 COALESCE((SELECT team FROM upload_teams g WHERE g.actor=e.actor AND g.since_ms<=e.created ORDER BY since_ms DESC LIMIT 1),'') AS team
 FROM entries_log e JOIN people p ON p.id=e.actor LEFT JOIN documents d ON d.id=e.doc
 LEFT JOIN folders f ON f.id=e.project LEFT JOIN people owner_user ON owner_user.id=f.owner
 WHERE (?=1 OR owner_user.role='admin'))
"""


@router.get("")
def journal(
    demo: bool = False,
    project: str = "",
    actor: str = "",
    team: str = "",
    category: str = "",
    start: str = Query("", max_length=10),
    end: str = Query("", max_length=10),
    q: str = Query("", max_length=90),
    page: int = Query(1, ge=1, le=10000000),
    u=Depends(manager),
    db=Depends(db_for),
):
    since, until = bounds(Period(start=start, end=end))
    with db.tx() as t:
        if t.pg:
            t.run("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
        expr = (
            "c.details::json->>'project'"
            if t.pg
            else "json_extract(c.details,'$.project')"
        )
        sql = "WITH " + (DEMO if demo else REAL.replace("SHIFT_PROJECT", expr))
        args = [
            now() // 3600000 * 3600000 if demo else int(u["role"] == "admin"),
            since,
            until,
        ]
        where = ["created>=? AND created<?"]
        for field, value in (
            ("COALESCE(NULLIF(project,''),'-')", project),
            ("actor", actor),
            ("team", team),
            ("category", category),
        ):
            if value:
                where.append(field + "=?")
                args.append("" if field == "team" and value == "-" else value)
        if q.strip():
            where.append(
                "LOWER(name||' '||account||' '||title||' '||folder||' '||kind||' '||id||' '||team) LIKE LOWER(?) ESCAPE '!'"
            )
            args.append(
                "%"
                + clean(q, 90).replace("!", "!!").replace("%", "!%").replace("_", "!_")
                + "%"
            )
        sql += ", matches AS (SELECT * FROM events WHERE " + " AND ".join(where) + ") "
        groups = t.all(
            sql
            + """SELECT COALESCE(NULLIF(project,''),'-') AS pid,folder,actor,name,account,team,
           COUNT(*) AS n,MAX(created) AS latest FROM matches
           GROUP BY project,folder,actor,name,account,team ORDER BY n DESC,folder,account,team""",
            args,
        )
        total = sum(g["n"] for g in groups)
        page = min(page, max(1, (total + PAGE - 1) // PAGE))
        rows = (
            t.all(
                sql
                + "SELECT * FROM matches ORDER BY created DESC,category,id LIMIT ? OFFSET ?",
                (*args, PAGE, (page - 1) * PAGE),
            )
            if total
            else []
        )
        return dict(
            rows=rows, total=total, page=page, size=PAGE, groups=groups, demo=demo
        )
