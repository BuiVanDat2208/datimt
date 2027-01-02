"""Photo evidence, group timesheets and review. Store no biometric templates."""

import io
import json
import re
import time
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    Request,
    Response,
    UploadFile,
)
from PIL import Image, ImageOps
from pydantic import Field

from . import auth, crew, location, notices
from .auth import Model, current, db_for, error, uid

VN = timezone(timedelta(hours=7))
router = APIRouter(prefix="/api")


def now():
    return int(time.time() * 1000)


def local(ms):
    return datetime.fromtimestamp(ms / 1000, VN).strftime("%d/%m/%Y %H:%M")


def clean(v, limit=500):
    value = v.strip()
    if len(value) > limit or re.search(r"[\x00-\x08\x0b-\x1f\ufffe\uffff]", value):
        error(422, "Vui lòng kiểm tra độ dài và ký tự nhập.")
    return value


def jpeg(file, limit=1500):
    data = file.file.read(12 * 1024**2 + 1)
    if len(data) > 12 * 1024**2:
        error(413, "Ảnh vượt quá 12 MB.")
    try:
        with Image.open(io.BytesIO(data)) as src:
            if (
                src.format not in ("JPEG", "PNG", "WEBP")
                or src.width * src.height > 18000000
            ):
                raise ValueError()
            img = ImageOps.exif_transpose(src).convert("RGB")
        img.thumbnail((limit, limit))
        out = io.BytesIO()
        img.info.clear()
        img.save(out, "JPEG", quality=84, optimize=True)
        return out.getvalue()
    except Exception:
        error(422, "Không đọc được ảnh. Hãy dùng JPG, PNG hoặc WebP dưới 18 megapixel.")


def shift_projects(t, u):
    from .operations import projects

    return projects(t, u)


def project_address(t, project):
    from .vault import read

    row = t.one("SELECT profile FROM project_info WHERE project=?", (project,))
    return read("project:" + project, row["profile"])["location"] if row else ""


def team(t, u, project):
    from .operations import lead

    if project:
        if project not in {p["id"] for p in shift_projects(t, u)}:
            error(404, "Dự án không còn được phân công.")
        return t.all(
            """SELECT p.id,p.name FROM people p WHERE p.enabled=1 AND
        (p.id=? OR EXISTS (SELECT 1 FROM folder_members m WHERE m.uid=p.id AND m.folder=? AND m.permission='edit'))
        ORDER BY p.name,p.id""",
            (u["id"], project),
        )
    if lead(u):
        return t.all("SELECT id,name FROM people WHERE enabled=1 ORDER BY name,id")
    if shift_projects(t, u):
        return [dict(id=u["id"], name=u["name"])]
    return t.all(
        """SELECT p.id,p.name FROM people p WHERE p.enabled=1 AND p.role='member'
      AND NOT EXISTS(SELECT 1 FROM supervisors s WHERE s.uid=p.id)
      AND (p.id=? OR NOT EXISTS(SELECT 1 FROM folder_members m WHERE m.uid=p.id))
      ORDER BY p.name,p.id""",
        (u["id"],),
    )


@router.get("/attendance/roster")
def roster(
    project: str = "",
    with_projects: bool = False,
    u=Depends(current),
    db=Depends(db_for),
):
    with db.tx() as t:
        rows = team(t, u, project)
        if not with_projects:
            return rows
        return dict(
            rows=rows,
            projects=shift_projects(t, u),
            address=project_address(t, project) if project else "",
        )


@router.post("/attendance/capture")
def capture(
    request: Request,
    file: UploadFile = File(...),
    action: Literal["in", "out"] = Form(...),
    site: str = Form(..., max_length=120),
    project: str = Form("", max_length=24),
    lat: float | None = Form(None, ge=-90, le=90),
    lng: float | None = Form(None, ge=-180, le=180),
    accuracy: float | None = Form(None, gt=0, le=100000),
    zone: str = Form("", max_length=90),
    address: str = Form("", max_length=180),
    indoor: bool = Form(False),
    reference_age: int = Form(0, ge=0, le=900),
    u=Depends(current),
    db=Depends(db_for),
):
    from .main import quota

    project_name = ""
    registered = ""
    zone = clean(zone, 90)
    address = clean(address, 180)
    if project:
        with db.tx() as t:
            project_name = next(
                (p["name"] for p in shift_projects(t, u) if p["id"] == project), ""
            )
            if not project_name:
                error(404, "Dự án không được phân công.")
            registered = project_address(t, project)
    stamp = request.state.received
    site = clean(site, 120)
    if not site:
        error(422, "Nhập tên công trình.")
    auth.limit(db, "clock" + u["id"], 18, 3600)
    has_fix = lat is not None and lng is not None and accuracy is not None
    if not has_fix and any(x is not None for x in (lat, lng, accuracy)):
        error(422, "Thiếu thông tin định vị.")
    if reference_age and not has_fix:
        error(422, "Thiếu điểm tham chiếu.")
    fallback = not has_fix or reference_age > 0
    if fallback and not (indoor and project and zone and (registered or address)):
        error(
            422,
            "Chưa có vị trí mới. Chọn dự án, nhập địa chỉ và tầng hoặc khu vực để quản lý xác minh.",
        )
    if indoor and not zone:
        error(422, "Nhập tầng hoặc khu vực đang làm việc.")
    image = jpeg(file, 1920)
    if min(Image.open(io.BytesIO(image)).size) < 100:
        error(422, "Ảnh quá nhỏ. Hãy chụp rõ cả nhóm.")
    info = location.lookup(lat, lng, accuracy) if has_fix else {}
    if fallback:
        info["gps_note"] = (
            "Điểm trước khi xuống hầm, không phải vị trí hiện tại."
            if has_fix
            else "Không có tín hiệu vị trí. Nhân viên tự khai địa điểm."
        )
    elif accuracy > 100:
        info["gps_note"] = "Sai số lớn. Kiểm tra địa chỉ công trình trước khi duyệt."
    info.update(
        zone=zone,
        address=registered or address,
        address_source="project" if registered else "staff",
        reference_age=reference_age,
        needs_location_check=bool(fallback or accuracy > 100),
    )
    check = crew.count_people(image, lambda: quota(db, u))
    n, hint = check.pop("ai_count"), check.pop("ai_note")
    info.update(check, project=project, project_name=project_name)
    eid = uid()
    with db.tx(True) as t:
        t.run(
            "DELETE FROM attendance WHERE state='draft' AND created<?",
            (stamp - 3600000,),
        )
        t.run(
            """INSERT INTO attendance(id,actor,created,action,site,lat,lng,accuracy,photo,ai_count,ai_note) VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
            (eid, u["id"], stamp, action, site, lat, lng, accuracy, image, n, hint),
        )
        t.run(
            "INSERT INTO attendance_context(attendance_id,details) VALUES(?,?)",
            (eid, json.dumps(info, ensure_ascii=False)),
        )
    return dict(
        **info,
        id=eid,
        created=stamp,
        ai_count=n,
        ai_note=hint,
        lat=lat,
        lng=lng,
        accuracy=accuracy,
        action=action,
        site=site,
    )


class Members(Model):
    ids: list[str] = Field(min_length=1, max_length=300)
    confirm_location: bool = False
    note: str = Field(default="", max_length=500)


@router.post("/attendance/{eid}/submit")
def submit(eid: str, body: Members, u=Depends(current), db=Depends(db_for)):
    with db.tx(True) as t:
        a = t.one(
            "SELECT actor,created,state,ai_count FROM attendance WHERE id=? AND actor=?",
            (eid, u["id"]),
            lock=True,
        )
        if not a:
            error(404, "Không tìm thấy ảnh của bạn.")
        if a["state"] != "draft" or a["created"] < now() - 3600000:
            error(409, "Ảnh đã gửi hoặc đã hết hạn. Kiểm tra lịch sử.")
        details = t.one(
            "SELECT details FROM attendance_context WHERE attendance_id=?", (eid,)
        )
        context = json.loads(details["details"]) if details else {}
        if context.get("needs_location_check") and not body.confirm_location:
            error(422, "Xác nhận vị trí thực tế trước khi gửi.")
        project = context.get("project", "")
        ids = body.ids
        if not set(ids).issubset({p["id"] for p in team(t, u, project)}):
            error(422, "Hãy chọn nhân viên trong dự án của bạn.")
        if len(set(ids)) != len(ids):
            error(422, "Danh sách có tên trùng.")
        note = clean(body.note)
        if a["ai_count"] != len(ids) and not note:
            error(422, "Ghi lý do số người khác kết quả AI hoặc AI chưa đếm được.")
        people = t.all(
            "SELECT id,name FROM people WHERE enabled=1 AND id IN ("
            + ",".join("?" for _ in ids)
            + ") ORDER BY name,id",
            tuple(ids),
        )
        if len(people) != len(ids):
            error(422, "Có tài khoản không còn hoạt động.")
        t.run(
            "UPDATE attendance SET state='pending',submitted=?,members=?,note=? WHERE id=?",
            (now(), json.dumps(people, ensure_ascii=False), note, eid),
        )
        notices.leaders(t, u["id"], "check")
    return {"id": eid, "state": "pending"}


@router.post("/attendance/{eid}/discard")
def discard(eid: str, u=Depends(current), db=Depends(db_for)):
    with db.tx(True) as t:
        t.run(
            "DELETE FROM attendance WHERE id=? AND actor=? AND state='draft'",
            (eid, u["id"]),
        )
    return {"ok": True}


class Decision(Model):
    state: Literal["approved", "rejected"]
    note: str = Field(default="", max_length=500)


@router.post("/attendance/{eid}/review")
def review(eid: str, body: Decision, u=Depends(auth.manager), db=Depends(db_for)):
    note = clean(body.note)
    if body.state == "rejected" and not note:
        error(422, "Cần ghi lý do từ chối.")
    with db.tx(True) as t:
        a = t.one("SELECT actor,state FROM attendance WHERE id=?", (eid,), lock=True)
        if not a or a["state"] != "pending":
            error(409, "Phiếu không còn chờ duyệt.")
        if body.state == "approved":
            details = t.one(
                "SELECT details FROM attendance_context WHERE attendance_id=?", (eid,)
            )
            if details and json.loads(details["details"]).get("needs_location_check"):
                if a["actor"] == u["id"]:
                    error(403, "Nhờ quản lý khác xác minh vị trí của bạn.")
                if not note:
                    error(422, "Ghi cách đã xác minh vị trí trước khi duyệt.")
        t.run(
            "UPDATE attendance SET state=?,reviewer=?,reviewed=?,decision=? WHERE id=?",
            (body.state, u["id"], now(), note, eid),
        )
        notices.notify(t, a["actor"], "checked")
    return {"state": body.state}


@router.get("/attendance")
def records(day: str = "", offset: int = 0, u=Depends(current), db=Depends(db_for)):
    clause = "a.state <> 'draft'"
    args = []
    if u["role"] not in ("admin", "manager"):
        clause += " AND a.actor=?"
        args.append(u["id"])
    if day:
        try:
            start = int(
                datetime.strptime(day, "%Y-%m-%d").replace(tzinfo=VN).timestamp() * 1000
            )
        except ValueError:
            error(422, "Ngày không hợp lệ.")
        clause += " AND a.created>=? AND a.created<?"
        args += [start, start + 86400000]
    with db.tx() as t:
        rows = t.all(
            """SELECT c.details,a.id,a.created,a.action,a.site,a.lat,a.lng,a.accuracy,a.ai_count,a.ai_note,a.state,a.members,a.note,a.submitted,a.reviewed,a.decision,p.name AS author,q.name AS manager FROM attendance a LEFT JOIN attendance_context c ON c.attendance_id=a.id JOIN people p ON p.id=a.actor LEFT JOIN people q ON q.id=a.reviewer WHERE """
            + clause
            + " ORDER BY a.created DESC,a.id DESC LIMIT 51 OFFSET ?",
            (*args, max(0, offset)),
        )
    for a in rows:
        a["members"] = json.loads(a["members"])
        a.update(json.loads(a.pop("details") or "{}"))
    return dict(rows=rows[:50], more=len(rows) > 50)


@router.get("/attendance/{eid}/photo")
def clock_photo(eid: str, stamp: bool = False, u=Depends(current), db=Depends(db_for)):
    with db.tx() as t:
        a = t.one(
            """SELECT a.photo,a.created,a.site,a.lat,a.lng,a.accuracy,c.details
              FROM attendance a LEFT JOIN attendance_context c ON c.attendance_id=a.id
              WHERE a.id=? AND (a.actor=? OR (? IN ('admin','manager') AND a.state<>'draft'))""",
            (eid, u["id"], u["role"]),
        )
    if not a:
        error(404, "Không có quyền xem ảnh.")
    payload = bytes(a.pop("photo"))
    if stamp:
        from .watermark import photo_copy

        a.update(json.loads(a.pop("details") or "{}"))
        payload = photo_copy(payload, a)
    return Response(payload, media_type="image/jpeg")


@router.get("/docs/{did}/faults")
def faults(did: str, u=Depends(current), db=Depends(db_for)):
    from .main import entry

    with db.tx() as t:
        entry(t, did, u, metadata=True)
        return t.all(
            "SELECT f.id,f.created,f.page_no,f.sheet_name,f.line_no,f.machine,f.note,p.name AS author FROM fault_reports f JOIN people p ON f.actor=p.id WHERE f.doc=? ORDER BY f.created DESC",
            (did,),
        )


@router.get("/docs/{did}/faults/{fid}/photo")
def fault_photo(did: str, fid: str, u=Depends(current), db=Depends(db_for)):
    from .main import entry

    with db.tx() as t:
        entry(t, did, u, metadata=True)
        row = t.one("SELECT photo FROM fault_reports WHERE doc=? AND id=?", (did, fid))
        if not row:
            error(404, "Không tìm thấy ảnh.")
        return Response(bytes(row["photo"]), media_type="image/jpeg")


@router.post("/docs/{did}/faults")
def add_fault(
    did: str,
    file: UploadFile = File(...),
    sheet: int = Form(...),
    line: int = Form(0, ge=0),
    machine: str = Form(..., max_length=120),
    note: str = Form(..., max_length=500),
    rev: int = Form(...),
    u=Depends(current),
    db=Depends(db_for),
):
    from . import matching
    from .main import entry, page, save

    machine = clean(machine, 120)
    note = clean(note)
    if not machine or not note:
        error(422, "Nhập mã máy và mô tả lỗi.")
    with db.tx() as t:
        entry(t, did, u, True, metadata=True)
    auth.limit(db, "fault" + u["id"], 60, 3600)
    image = jpeg(file, 1380)
    with db.tx(True) as t:
        d = entry(t, did, u, True, True)
        if rev != d["rev"]:
            error(409, "Biên bản đã thay đổi. Hãy kiểm tra lại dòng máy.")
        s = page(d, sheet)
        changes = {}
        if line:
            area, cols, _ = matching.catalog(s, {}, False)
            if not area or not area["start"] <= line <= area["end"]:
                error(422, "Dòng không thuộc bảng.")
            vals = d["entries"].setdefault(str(sheet), {})
            device = next(
                (c for c, label in cols.items() if matching.concept(label) == "device"),
                None,
            )
            code = vals.get(str(device) + str(line)) if device else None
            if code and code != machine:
                error(409, "Mã máy khác dữ liệu trên dòng đã chọn.")
            comments = [
                c
                for c, title in cols.items()
                if re.search(
                    r"\b(ghi chu|mo ta loi|su co|khuyen cao)\b", matching.fold(title)
                )
            ]
            if len(comments) == 1:
                k = comments[0] + str(line)
                old = vals.get(k, "")
                new = (old + "\n" if old else "") + note
                if len(new) <= 2000:
                    vals[k] = new
                    changes[k] = [old, new]
        fid = uid()
        t.run(
            "INSERT INTO fault_reports(id,doc,actor,created,page_no,sheet_name,line_no,machine,note,photo) VALUES(?,?,?,?,?,?,?,?,?,?)",
            (
                fid,
                did,
                u["id"],
                now(),
                sheet + 1,
                s["name"],
                line,
                machine,
                note,
                image,
            ),
        )
        receipt = save(
            t,
            d,
            u,
            "Ghi nhận lỗi máy",
            dict(fault=fid, sheet=sheet, machine=machine, note=note, cells=changes),
        )
        return {**receipt, "id": fid}
