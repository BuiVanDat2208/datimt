import asyncio
import base64
import json
import os
import re
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal
from urllib.parse import quote

from fastapi import Depends, FastAPI, File, Form, Request, Response, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import Field
from starlette.middleware.gzip import GZipMiddleware

from . import auth, fieldwork, journal, notices, operations, projects, workspace
from .auth import Model, admin, current, db_for, error, uid
from .capacity import Capacity
from .db import Database


@asynccontextmanager
async def lifespan(api):
    api.state.capacity = Capacity()
    # Serve the public UI while PostgreSQL wakes. Private requests share one startup.
    api.state.db = None
    api.state.startup = None
    if os.getenv("DATABASE_URL") and os.getenv("RENDER"):
        api.state.startup = asyncio.create_task(asyncio.to_thread(Database))
    else:
        api.state.db = Database()
    api.state.notify_event = asyncio.Event()
    task = (
        asyncio.create_task(notices.worker(api.state))
        if os.getenv("IMT_WEB_PUSH_KEY")
        else None
    )
    api.state.notify_started = False
    try:
        yield
    finally:
        if task:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        if api.state.startup:
            try:
                api.state.db = await api.state.startup
            except Exception:
                pass
        if api.state.db:
            api.state.db.close()


async def ready(state):
    if state.db is not None:
        return True
    if state.startup is None:
        state.startup = asyncio.create_task(asyncio.to_thread(Database))
    pending = state.startup
    try:
        state.db = await asyncio.shield(pending)
        return True
    except Exception:
        return False
    finally:
        if state.startup is pending and pending.done():
            state.startup = None


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=4)
app.include_router(operations.router)
app.include_router(projects.router)
app.include_router(journal.router)
app.include_router(notices.router)
app.include_router(auth.router)
app.include_router(fieldwork.router)


@app.middleware("http")
async def headers(req: Request, call_next):
    if req.method not in ("GET", "HEAD"):
        if (
            req.headers.get("x-datimt") != "1"
            or req.headers.get("sec-fetch-site") == "cross-site"
        ):
            return JSONResponse({"detail": "Yêu cầu không hợp lệ."}, 403)
        size = req.headers.get("content-length", "")
        if not size.isdigit() or int(size) > 13 * 1024**2:
            return JSONResponse({"detail": "Yêu cầu quá lớn. Tệp tối đa 12 MB."}, 413)
    req.state.received = timestamp()
    if req.url.path.startswith("/api/") and not await ready(req.app.state):
        res = JSONResponse(
            {"detail": "Đang kết nối lại cơ sở dữ liệu. Vui lòng thử lại."},
            503,
            headers={"Retry-After": "2"},
        )
    else:
        res = await req.app.state.capacity.dispatch(req, call_next)
    if req.url.path.startswith("/api/") and req.app.state.db and res.status_code < 400:
        if not req.app.state.notify_started or req.method == "POST":
            req.app.state.notify_started = True
            req.app.state.notify_event.set()
    res.headers.update(
        {
            "X-Frame-Options": "DENY",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-src 'self' blob:",
            "Permissions-Policy": "camera=(self), microphone=(), geolocation=(self)",
            "Cache-Control": "private, no-store"
            if req.url.path.startswith("/api/")
            else "public, max-age=31536000, immutable"
            if res.status_code == 200 and req.url.path.startswith("/assets/")
            else "no-cache",
        }
    )
    if os.getenv("RENDER"):
        res.headers["Strict-Transport-Security"] = "max-age=31536000"
    return res


@app.exception_handler(RequestValidationError)
async def invalid(req, exc):
    return JSONResponse(
        {
            "detail": "Thông tin chưa hợp lệ. Kiểm tra tên đăng nhập, độ dài mật khẩu và các ô nhập."
        },
        422,
    )


def dumps(v):
    return json.dumps(v, ensure_ascii=False, separators=(",", ":"))


def timestamp():
    return int(time.time() * 1000)


def upload(file, mb=12):
    if not file or not file.filename:
        error(422, "Chưa có tệp.")
    data = file.file.read(mb * 1024**2 + 1)
    if not data or len(data) > mb * 1024**2:
        error(413, f"Vui lòng chọn tệp có nội dung và không quá {mb} MB.")
    return data


def entry(t, did, u, write=False, lock=False, original=False, metadata=False):
    attrs = "id,title,rev,closed,owner,filename,modified,editor"
    if not metadata:
        attrs += ",layout,entries"
    if original:
        attrs += ",original"
    d = t.one("SELECT " + attrs + " FROM documents WHERE id=?", (did,), lock=lock)
    if not d:
        error(404, "Không tìm thấy biên bản hoặc bạn không còn quyền truy cập.")
    folder = t.one(
        "SELECT f.id,f.name,f.owner,(SELECT role FROM people WHERE id=f.owner) AS owner_role,m.permission FROM document_folder x JOIN folders f ON f.id=x.folder LEFT JOIN folder_members m ON m.folder=f.id AND m.uid=? WHERE x.doc=?",
        (u["id"], did),
    )
    d["folder"] = folder["id"] if folder else None
    d["folder_name"] = folder["name"] if folder else ""
    if folder:
        perm = (
            "owner"
            if u["role"] == "admin"
            or folder["owner"] == u["id"]
            or (u["role"] == "manager" and folder["owner_role"] == "admin")
            else folder["permission"]
        )
        if not perm:
            error(404, "Bạn chưa được phân công vào thư mục này.")
        if perm == "edit" and u["id"] == d["owner"]:
            perm = "owner"
    elif u["role"] == "admin" or u["id"] == d["owner"]:
        perm = "owner"
    else:
        perm = (
            t.one(
                "SELECT permission FROM grants_doc WHERE doc=? AND uid=?",
                (did, u["id"]),
            )
            or {}
        ).get("permission")
        if not perm:
            error(404, "Không tìm thấy biên bản hoặc bạn không còn quyền truy cập.")
    if write and (perm == "view" or d["closed"]):
        error(403, "Biên bản đã khóa hoặc bạn chỉ được xem.")
    d["permission"] = perm
    if not metadata:
        for k in ("entries", "layout"):
            d[k] = json.loads(d[k])
    return d


def log(t, d, u, action, changes=None):
    t.run(
        "INSERT INTO history VALUES(?,?,?,?,?,?,?)",
        (uid(), d["id"], u["id"], action, timestamp(), d["rev"], dumps(changes or {})),
    )


def save(t, d, u, action, changes=None, *, layout_changed=True):
    d["rev"] += 1
    encoded = dumps(d["entries"])
    if len(encoded) > 2000000:
        error(422, "Đã đạt giới hạn nội dung. Vui lòng tạo biên bản tiếp theo.")
    # A normal cell change never changes the workbook structure.
    if not layout_changed:
        t.run(
            "UPDATE documents SET entries=?, rev=?, editor=?, modified=? WHERE id=?",
            (encoded, d["rev"], u["id"], timestamp(), d["id"]),
        )
    else:
        t.run(
            """UPDATE documents SET layout=?,entries=?,rev=?,editor=?,modified=?,closed=?,title=? WHERE id=?""",
            (
                dumps(d["layout"]),
                encoded,
                d["rev"],
                u["id"],
                timestamp(),
                d["closed"],
                d["title"],
                d["id"],
            ),
        )
    log(t, d, u, action, changes)
    return {"rev": d["rev"], "saved": len((changes or {}).get("cells", {}))}


def page(d, i):
    if not 0 <= i < len(d["layout"]):
        error(422, "Trang không hợp lệ.")
    return d["layout"][i]


def owner(d):
    if d["permission"] != "owner":
        error(403, "Chỉ người tạo và quản trị viên có quyền này.")


@app.get("/api/health")
def health():
    return {"status": "ok", "version": "3.9.1"}


@app.get("/api/templates")
def templates(u=Depends(current), db=Depends(db_for)):
    from . import forms

    with db.tx() as t:
        if t.one("SELECT k FROM config WHERE k='template_vrv'"):
            return {"vrv": "Bảo dưỡng dàn lạnh VRV/VRF", **forms.TEMPLATES}
    return forms.TEMPLATES


class FolderName(Model):
    name: str = Field(min_length=1, max_length=90)


@app.get("/api/folders")
def folders(u=Depends(current), db=Depends(db_for)):
    with db.tx() as t:
        return workspace.folders(t, u)


@app.post("/api/folders")
def new_folder(body: FolderName, u=Depends(current), db=Depends(db_for)):
    name = body.name.strip()
    if not name:
        error(422, "Nhập tên thư mục.")
    with db.tx(True) as t:
        row = t.one(
            "INSERT INTO folders VALUES(?,?,?,?) ON CONFLICT DO NOTHING RETURNING id",
            (
                uid(),
                name,
                t.one("SELECT id FROM people WHERE role='admin'")["id"]
                if u["role"] == "manager"
                else u["id"],
                timestamp(),
            ),
        )
        if not row:
            error(409, "Bạn đã tạo thư mục tên này.")
        auth.audit(t, row["id"], u, "project.create")
        return row


def admin_folder(t, fid, u):
    folder = t.one(
        "SELECT f.id FROM folders f JOIN people p ON p.id=f.owner WHERE f.id=? AND p.role='admin'",
        (fid,),
    )
    if not folder:
        error(403, "Chỉ phân công vào thư mục chung do quản trị viên tạo.")


@app.get("/api/folders/{fid}/members")
def assignments(fid: str, u=Depends(auth.manager), db=Depends(db_for)):
    with db.tx() as t:
        admin_folder(t, fid, u)
        return t.all(
            """SELECT p.id,p.name,p.account,m.permission FROM people p
          LEFT JOIN folder_members m ON m.uid=p.id AND m.folder=? WHERE p.enabled=1 AND p.role='member' ORDER BY p.name""",
            (fid,),
        )


class Assignment(Model):
    person: str
    permission: Literal["view", "edit", "none"]


@app.post("/api/folders/{fid}/members")
def assign(fid: str, body: Assignment, u=Depends(auth.manager), db=Depends(db_for)):
    with db.tx(True) as t:
        admin_folder(t, fid, u)
        if not t.one(
            "SELECT id FROM people WHERE id=? AND enabled=1 AND role='member'",
            (body.person,),
        ):
            error(404, "Thành viên không hợp lệ.")
        notices.notify(
            t, body.person, "docs" if body.permission == "view" else "assignment"
        )
        auth.audit(t, fid, u, "assign." + body.permission + "." + body.person)
        if body.permission == "none":
            t.run(
                "DELETE FROM folder_members WHERE folder=? AND uid=?",
                (fid, body.person),
            )
        else:
            t.run(
                "INSERT INTO folder_members VALUES(?,?,?) ON CONFLICT(folder,uid) DO UPDATE SET permission=excluded.permission",
                (fid, body.person, body.permission),
            )
    return {"ok": True}


@app.get("/api/docs")
def listing(u=Depends(current), db=Depends(db_for)):
    with db.tx() as t:
        return workspace.listing(t, u)


@app.get("/api/home")
def home(u=Depends(current), db=Depends(db_for)):
    with db.tx() as t:
        return workspace.snapshot(t, u)


@app.get("/api/activity")
def activity(u=Depends(admin), db=Depends(db_for)):
    with db.tx() as t:
        return t.all("""SELECT s.*,p.name,p.account,d.title,f.name AS folder,r.revision FROM scan_events s
        LEFT JOIN scan_reviews r ON r.event=s.id
        JOIN people p ON p.id=s.actor JOIN documents d ON d.id=s.doc
        LEFT JOIN document_folder df ON df.doc=s.doc LEFT JOIN folders f ON f.id=df.folder
        ORDER BY s.created DESC LIMIT 300""")


@app.get("/api/activity/{event}")
def review(event: str, u=Depends(auth.manager), db=Depends(db_for)):
    with db.tx() as t:
        journal.allow_scan(t, u, event)
        row = t.one(
            """SELECT s.*,r.proposal,r.applied,r.revision,(r.photo IS NOT NULL) AS has_photo
        FROM scan_events s LEFT JOIN scan_reviews r ON s.id=r.event WHERE s.id=?""",
            (event,),
        )
        if not row:
            error(404, "Không có lượt đọc này.")
        d = entry(t, row["doc"], u)
        row["proposal"] = json.loads(row["proposal"] or "{}")
        row["applied"] = json.loads(row["applied"] or "{}")
        row["current"] = d["entries"].get(str(row["page_no"] - 1), {})
        return row


@app.get("/api/activity/{event}/photo")
def photo(event: str, u=Depends(auth.manager), db=Depends(db_for)):
    with db.tx() as t:
        journal.allow_scan(t, u, event)
        row = t.one("SELECT photo FROM scan_reviews WHERE event=?", (event,))
        if not row or not row["photo"]:
            error(404, "Không có ảnh đối chiếu.")
        return Response(bytes(row["photo"]), media_type="image/jpeg")


@app.post("/api/docs/{did}/orientation")
def orientation(
    did: str, file: UploadFile = File(...), u=Depends(current), db=Depends(db_for)
):
    from . import orient

    with db.tx() as t:
        entry(t, did, u, True, metadata=True)
    auth.limit(db, "orientation" + u["id"], 60, 3600)
    raw = upload(file)
    try:
        return orient.detect(raw)
    except Exception:
        return {"angle": 0, "certain": False}


@app.post("/api/docs")
def create(
    title: str = Form(..., max_length=120),
    template: str = Form(""),
    folder: str = Form(""),
    reuse: str = Form(""),
    file: UploadFile | None = File(None),
    u=Depends(current),
    db=Depends(db_for),
):
    from . import forms, pdf_forms

    auth.limit(db, "create" + u["id"], 35, 3600)
    if not title.strip():
        error(422, "Hãy đặt tên biên bản.")
    if reuse:
        with db.tx() as t:
            old = entry(t, reuse, u, original=True)
            data = old["original"]
            name = old["filename"]
    elif file:
        data = upload(file, 8)
        name = re.split(r"[/\\]", file.filename)[-1][-180:]
    elif template == "vrv":
        with db.tx() as t:
            value = t.one("SELECT v FROM config WHERE k='template_vrv'")
            if not value:
                error(404, "Chưa có mẫu bảo dưỡng.")
            data = base64.b64decode(value["v"])
            name = "Bao_duong_VRV.xlsx"
    elif template in forms.TEMPLATES:
        name = "tpl_" + template + ".xlsx"
        data = (forms.ROOT / "templates" / name).read_bytes()
    else:
        error(422, "Chọn một mẫu có sẵn hoặc tải mẫu lên.")
    if name.lower().endswith(".pdf"):
        layout = pdf_forms.inspect_pdf(data)
    else:
        layout = forms.inspect_form(data, name)
    if not any(s["fields"] for s in layout) and layout[0]["path"] != "pdf":
        error(422, "Không có trường trống để điền.")
    did = uid()
    with db.tx(True) as t:
        t.run(
            """INSERT INTO documents(id,title,owner,filename,original,layout,modified,editor)
                 VALUES(?,?,?,?,?,?,?,?)""",
            (
                did,
                title.strip(),
                u["id"],
                name,
                data,
                dumps(layout),
                timestamp(),
                u["id"],
            ),
        )
        if folder:
            f = t.one(
                "SELECT f.owner,(SELECT role FROM people WHERE id=f.owner) AS owner_role,m.permission FROM folders f LEFT JOIN folder_members m ON m.folder=f.id AND m.uid=? WHERE f.id=?",
                (u["id"], folder),
            )
            if not f or (
                u["role"] != "admin"
                and not (u["role"] == "manager" and f["owner_role"] == "admin")
                and u["id"] != f["owner"]
                and f["permission"] != "edit"
            ):
                error(403, "Chưa có quyền tạo biên bản trong thư mục.")
            t.run("INSERT INTO document_folder VALUES(?,?)", (did, folder))
        log(t, {"id": did, "rev": 1}, u, "Tạo biên bản")
    return {"id": did}


@app.get("/api/docs/{did}")
def detail(did: str, since: int = 0, u=Depends(current), db=Depends(db_for)):
    from . import continuation, matching

    with db.tx() as t:
        if since:
            meta = entry(t, did, u, metadata=True)
            if meta["rev"] == since:
                return {
                    "same": True,
                    "permission": meta["permission"],
                    "closed": meta["closed"],
                }
        d = entry(t, did, u)
        d["faults"] = t.one(
            "SELECT COUNT(*) AS n FROM fault_reports WHERE doc=?", (did,)
        )["n"]
        d["editor_name"] = t.one("SELECT name FROM people WHERE id=?", (d["editor"],))[
            "name"
        ]
    for i, sheet in enumerate(d["layout"]):
        sheet["table"] = continuation.table(sheet, d["entries"].get(str(i), {}))
        if sheet["table"]:
            _, heads, _ = matching.catalog(sheet, {}, True)
            sheet["table"]["device"] = next(
                (c for c, h in heads.items() if matching.concept(h) == "device"),
                None,
            )
            sheet["table"]["headers"] = heads
        sheet.pop("context", None)
    return d


class AddRow(Model):
    sheet: int
    rev: int


@app.post("/api/docs/{did}/row")
def add_row(did: str, body: AddRow, u=Depends(current), db=Depends(db_for)):
    from . import continuation

    with db.tx(True) as t:
        d = entry(t, did, u, True, True, original=True)
        if d["rev"] != body.rev:
            error(409, "Biên bản vừa thay đổi. Hãy tải lại trước khi thêm dòng.")
        s = page(d, body.sheet)
        area = continuation.table(s, d["entries"].get(str(body.sheet), {}))
        if not area:
            error(422, "Không tìm thấy bảng để thêm dòng.")
        if area["next"] <= area["end"]:
            return {"row": area["next"], "rev": d["rev"]}
        continuation.extend(d, body.sheet, area, 1)
        return {
            **save(t, d, u, "Thêm dòng", {"sheet": body.sheet, "row": area["next"]}),
            "row": area["next"],
        }


class Patch(Model):
    reviewed: bool = False
    rows: int | None = None
    sheet: int
    values: dict[str, str] = Field(min_length=1, max_length=800)
    before: dict[str, str]
    event: str | None = None
    source: Literal["manual", "ai"] = "manual"


@app.patch("/api/docs/{did}")
def edit(did: str, body: Patch, u=Depends(current), db=Depends(db_for)):
    from . import continuation

    with db.tx(True) as t:
        d = entry(t, did, u, True, True, original=bool(body.event))
        s = page(d, body.sheet)
        destination = None
        if not body.event and body.rows is not None and body.rows != s.get("rows"):
            error(409, "Bảng vừa thêm dòng. Hãy mở lại ô cần nhập.")
        old = d["entries"].setdefault(str(body.sheet), {})
        keys = set(body.values)
        if keys - set(s["fields"]) or keys != set(body.before):
            error(422, "Chỉ có thể ghi vào các trường trống của mẫu gốc.")
        if body.event:
            audit = t.one(
                """SELECT r.proposal,r.revision FROM scan_reviews r JOIN scan_events s ON s.id=r.event
             WHERE s.id=? AND s.doc=? AND s.actor=? AND s.page_no=? AND s.outcome='Đã đọc'""",
                (body.event, did, u["id"], body.sheet + 1),
            )
            if not audit or audit["revision"] is not None or body.source != "ai":
                error(409, "Lượt đọc không còn hợp lệ. Hãy mở lại biên bản.")
            proposal = json.loads(audit["proposal"])
            if proposal.get("byLabel") and not body.reviewed:
                error(422, "Cần đối chiếu ảnh và xác nhận trước khi lưu.")
            allowed = {x["key"] for x in proposal["cells"]} | set(
                proposal.get("missing", [])
            )
            if keys - allowed or any(
                body.before[k] != proposal["before"].get(k, "") for k in keys
            ):
                error(422, "Dữ liệu không khớp lượt đọc.")
            if proposal.get("append"):
                body.values = continuation.append(d, body.sheet, body.values, proposal)
                destination = proposal["destination"]
                old = d["entries"][str(body.sheet)]
                body.before = {k: "" for k in body.values}
                keys = set(body.values)
                t.run(
                    "UPDATE scan_reviews SET proposal=? WHERE event=?",
                    (dumps(proposal), body.event),
                )
            elif proposal.get("rows", s.get("rows")) != s.get("rows"):
                error(409, "Bảng đã thay đổi kích thước. Đọc lại ảnh để đối chiếu.")
        conflicts = [
            k for k in keys if old.get(k, "") not in (body.before[k], body.values[k])
        ]
        if conflicts:
            return JSONResponse(
                {
                    "detail": "Người khác vừa sửa cùng ô. Kiểm tra trước khi lưu lại.",
                    "conflicts": conflicts,
                    "latest": {k: old.get(k, "") for k in conflicts},
                },
                409,
            )
        delta = {}
        for k, val in body.values.items():
            if len(val) > 2000 or re.search(
                r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]", val
            ):
                error(422, "Giá trị không hợp lệ hoặc dài hơn 2.000 ký tự.")
            if val == old.get(k, ""):
                continue
            delta[k] = [old.get(k, ""), val]
            if val:
                old[k] = val
            else:
                old.pop(k, None)
        if body.event:
            t.run(
                "UPDATE scan_reviews SET applied=?,revision=? WHERE event=?",
                (dumps(body.values), d["rev"] + int(bool(delta)), body.event),
            )
        if not delta:
            return {"rev": d["rev"], "saved": 0}
        receipt = save(
            t,
            d,
            u,
            "Nối dòng từ ảnh"
            if destination
            else "Duyệt kết quả AI"
            if body.source == "ai"
            else "Sửa dữ liệu",
            {"sheet": body.sheet, "cells": delta, "event": body.event},
            layout_changed=bool(destination),
        )
        return {**receipt, "destination": destination}


@app.get("/api/docs/{did}/history")
def history(did: str, u=Depends(current), db=Depends(db_for)):
    with db.tx() as t:
        entry(t, did, u, metadata=True)
        rows = t.all(
            """SELECT h.action,h.created,h.rev,h.changes,p.name FROM history h JOIN people p ON h.actor=p.id
                      WHERE doc=? ORDER BY rev DESC LIMIT 60""",
            (did,),
        )
        for r in rows:
            r["changes"] = json.loads(r["changes"])
        return rows


@app.get("/api/docs/{did}/members")
def members(did: str, u=Depends(current), db=Depends(db_for)):
    with db.tx() as t:
        d = entry(t, did, u, metadata=True)
        owner(d)
        if d["folder"]:
            error(403, "Phân quyền tại thư mục.")
        return t.all(
            """SELECT p.id,p.name,p.account,g.permission FROM people p
             LEFT JOIN grants_doc g ON g.doc=? AND g.uid=p.id
             WHERE p.enabled=1 AND p.id<>? AND p.role<>'admin' ORDER BY p.name""",
            (did, d["owner"]),
        )


class Access(Model):
    person: str
    permission: Literal["view", "edit", "none"]


@app.post("/api/docs/{did}/members")
def share(did: str, body: Access, u=Depends(current), db=Depends(db_for)):
    with db.tx(True) as t:
        d = entry(t, did, u, lock=True)
        owner(d)
        if d["folder"]:
            error(403, "Phân quyền tại thư mục.")
        person = t.one(
            "SELECT name FROM people WHERE id=? AND role='member' AND enabled=1",
            (body.person,),
        )
        if not person or body.person == d["owner"]:
            error(404, "Thành viên không hợp lệ.")
        t.run("DELETE FROM grants_doc WHERE doc=? AND uid=?", (did, body.person))
        if body.permission != "none":
            t.run(
                "INSERT INTO grants_doc VALUES(?,?,?)",
                (did, body.person, body.permission),
            )
        msg = {"edit": "Cho phép sửa", "view": "Cho phép xem", "none": "Thu hồi quyền"}[
            body.permission
        ]
        return save(t, d, u, msg + " · " + person["name"])


class Status(Model):
    closed: bool
    rev: int


@app.post("/api/docs/{did}/status")
def status(did: str, body: Status, u=Depends(current), db=Depends(db_for)):
    with db.tx(True) as t:
        d = entry(t, did, u, lock=True)
        owner(d)
        if d["rev"] != body.rev:
            error(409, "Biên bản vừa thay đổi. Hãy tải lại.")
        d["closed"] = int(body.closed)
        return save(t, d, u, "Chốt biên bản" if body.closed else "Mở lại biên bản")


class Box(Model):
    key: str = ""
    label: str = Field(min_length=1, max_length=100)
    rect: tuple[int, int, int, int]


class Positions(Model):
    sheet: int
    rev: int
    boxes: list[Box] = Field(max_length=250)


@app.post("/api/docs/{did}/positions")
def positions(did: str, body: Positions, u=Depends(current), db=Depends(db_for)):
    with db.tx(True) as t:
        d = entry(t, did, u, True, True)
        owner(d)
        s = page(d, body.sheet)
        if s["path"] != "pdf":
            error(422, "Chỉ áp dụng cho mẫu PDF.")
        if body.rev != d["rev"]:
            error(409, "Mẫu đã thay đổi. Mở lại để cập nhật.")
        boxes, hints = {}, {}
        for b in body.boxes:
            x, y, w, h = b.rect
            if (
                min(x, y) < 0
                or w < 8
                or h < 5
                or x + w > 1000
                or y + h > 1000
                or not b.label.strip()
            ):
                error(422, "Vị trí hoặc tên ô chưa hợp lệ.")
            k = b.key or "F" + uid()[:7].upper()
            if k in boxes or (b.key and k not in s["fields"]):
                error(422, "Mã ô không hợp lệ.")
            boxes[k] = b.rect
            hints[k] = b.label.strip()
        if set(d["entries"].get(str(body.sheet), {})) - set(boxes):
            error(
                409, "Không thể xóa vị trí đang chứa dữ liệu. Hãy xóa nội dung ô trước."
            )
        s.update(fields=list(boxes), boxes=boxes, hints=hints)
        return save(t, d, u, "Đặt vị trí điền trên PDF")


@app.get("/api/docs/{did}/page/{index}")
def preview(did: str, index: int, u=Depends(current), db=Depends(db_for)):
    from . import pdf_forms

    with db.tx() as t:
        d = entry(t, did, u, original=True)
    if page(d, index)["path"] != "pdf":
        error(422, "Không phải PDF.")
    return Response(pdf_forms.preview(d["original"], index), media_type="image/jpeg")


def quota(db, u):
    auth.limit(db, "ai_person" + u["id"], 25, 3600)
    auth.limit(db, "ai_team", int(os.getenv("AI_DAILY_LIMIT", "150")), 86400)


@app.post("/api/docs/{did}/detect/{index}")
def detect(did: str, index: int, u=Depends(current), db=Depends(db_for)):
    from . import pdf_forms, vision

    with db.tx() as t:
        d = entry(t, did, u, True, original=True)
    owner(d)
    if page(d, index)["path"] != "pdf":
        error(422, "Không phải PDF.")
    quota(db, u)
    with vision.GATE:
        return vision.detect(pdf_forms.preview(d["original"], index))


@app.post("/api/docs/{did}/scan")
def scan(
    did: str,
    sheet: int = Form(0),
    angle: int = Form(0),
    verify: bool = Form(False),
    by_label: bool = Form(False),
    deep: bool = Form(False),
    camera: bool = Form(False),
    compare: bool = Form(False),
    append: bool = Form(False),
    instruction: str = Form("", max_length=400),
    file: UploadFile = File(...),
    u=Depends(current),
    db=Depends(db_for),
):
    from . import continuation, forms, matching, orient, vision

    with db.tx() as t:
        d = entry(t, did, u, True, original=append)
    s = page(d, sheet)
    area = None
    if append:
        if s.get("growth"):
            s = forms.inspect_form(d["original"], d["filename"])[sheet]
        area = continuation.table(s, {})
        if not area:
            error(422, "Mẫu này không hỗ trợ nối dòng.")
        compare = True
        instruction += (
            " Đọc bảng từ dòng "
            + str(area["start"])
            + ". Giữ đúng thứ tự các bản ghi trong ảnh. Không tự cộng số dòng đã nhập. Bỏ qua các dòng không có dữ liệu."
        )

    if angle not in (0, 90, 180, 270):
        error(422, "Góc xoay không hợp lệ.")
    quota(db, u)
    if verify or by_label:
        quota(db, u)
    data = upload(file)
    name = file.filename.lower()
    kind = (
        "Tài liệu"
        if name.endswith((".pdf", ".xlsx", ".docx"))
        else "Chụp ảnh"
        if camera
        else "Tải ảnh"
    )
    event = uid()
    previous = d["entries"].get(str(sheet), {})
    deep = deep and by_label and kind != "Tài liệu" and bool(continuation.table(s, {}))
    if deep:
        quota(db, u)
    picture = None
    if kind != "Tài liệu":
        try:
            picture = orient.jpeg(orient.preview(data).rotate(-angle, expand=True))
        except Exception:
            pass
    with db.tx(True) as t:
        t.run(
            "INSERT INTO scan_events VALUES(?,?,?,?,?,?,?,?)",
            (event, did, u["id"], timestamp(), kind, sheet + 1, "Đang đọc", 0),
        )
        t.run(
            "INSERT INTO scan_reviews(event,photo,proposal) VALUES(?,?,?)",
            (event, picture, "{}"),
        )
    try:
        with vision.GATE:
            if by_label:
                result = matching.match(
                    s,
                    {} if compare else previous,
                    data,
                    name,
                    angle,
                    instruction,
                    append,
                    previous,
                    deep,
                )
            else:
                result = vision.suggest(
                    s,
                    {} if compare else previous,
                    data,
                    name,
                    angle,
                    instruction,
                    verify,
                )
        with db.tx() as t:
            entry(t, did, u, True, metadata=True)
    except Exception:
        with db.tx(True) as t:
            t.run(
                "UPDATE scan_events SET outcome=? WHERE id=?", ("Chưa đọc được", event)
            )
        raise
    result["event"] = event
    result["rows"] = s.get("rows")
    if area:
        result["append"] = True

        def valid(k):
            n = continuation.row(k)
            return n <= area["end"] and not (
                n >= area["start"] and area["numbered"] and re.fullmatch(r"A\d+", k)
            )

        result["cells"] = [x for x in result["cells"] if valid(x["key"])]
        result["missing"] = [k for k in result.get("missing", []) if valid(k)]
        previous = {
            k: v for k, v in previous.items() if continuation.row(k) < area["start"]
        }
    result["before"] = {
        k: previous[k]
        for k in previous
        if k in ({x["key"] for x in result["cells"]} | set(result.get("missing", [])))
    }
    with db.tx(True) as t:
        t.run(
            "UPDATE scan_reviews SET proposal=? WHERE event=?", (dumps(result), event)
        )
        t.run(
            "UPDATE scan_events SET outcome=?,proposed=? WHERE id=?",
            ("Đã đọc", len(result["cells"]), event),
        )
    return result


@app.get("/api/docs/{did}/download")
def download(did: str, original: bool = False, u=Depends(current), db=Depends(db_for)):
    from . import attachments, continuation, forms, pdf_forms

    with db.tx() as t:
        d = entry(t, did, u, original=True)
        evidence = attachments.entries(t, did) if not original else []
    ext = d["filename"].split(".")[-1].lower()
    mime = {
        "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "pdf": "application/pdf",
    }[ext]
    name = (
        re.sub(r'[\\/:*?"<>|\x00-\x1f]', "_", d["title"])
        + ("-mau" if original else "")
        + "."
        + ext
    )
    content = d["original"]
    if not original:
        fn = pdf_forms.render_pdf if ext == "pdf" else forms.render
        if ext == "xlsx":
            content = continuation.expanded(content, d["layout"])
        content = fn(content, d["layout"], d["entries"])
        content = attachments.attach(content, ext, db, did, evidence)
    return Response(
        content,
        media_type=mime,
        headers={
            "Content-Disposition": "attachment; filename*=UTF-8''"
            + quote(name, safe="")
        },
    )


dist = Path(__file__).resolve().parents[2] / "web" / "dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True), name="app")
