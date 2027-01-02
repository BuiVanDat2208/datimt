import io
import os
import secrets
from concurrent.futures import ThreadPoolExecutor

import openpyxl
import pytest
from app import auth, forms, pdf_forms, vision
from app.main import app
from docx import Document
from fastapi.testclient import TestClient

HEAD = {"X-DatIMT": "1"}


def ok(response):
    assert response.status_code == 200, response.text[:150]
    return response.json()


@pytest.fixture(scope="module")
def clients(tmp_path_factory):
    assert not os.getenv("DATABASE_URL") or os.getenv("TEST_EMPTY_DATABASE") == "yes", (
        "Use only an empty disposable database."
    )
    os.environ["DATIMT_DATA"] = str(tmp_path_factory.mktemp("data"))
    os.environ["LOCAL_HTTP"] = "1"
    tok = secrets.token_urlsafe(32)
    os.environ["SETUP_HASH"] = auth.digest(tok)
    with TestClient(app, headers=HEAD) as a:
        assert ok(a.get("/api/session"))["setup"]
        signup = dict(
            name="Trưởng nhóm",
            account="boss",
            password=secrets.token_hex(14),
            token=tok,
        )
        assert (
            a.post("/api/setup", json={**signup, "token": "x" * 32}).status_code == 403
        )
        ok(a.post("/api/setup", json=signup))
        assert a.post("/api/setup", json=signup).status_code == 409
        yield a, TestClient(app, headers=HEAD), TestClient(app, headers=HEAD)


def add(a, b, account):
    pwd = secrets.token_hex(10)
    user = ok(
        a.post("/api/people", json=dict(name=account, account=account, password=pwd))
    )
    ok(b.post("/api/login", json=dict(account=account, password=pwd)))
    assert b.get("/api/docs").status_code == 403
    ok(b.post("/api/password", json=dict(old=pwd, new=secrets.token_hex(13))))
    return user["id"]


def patch(c, path, values, before=None):
    return c.patch(
        path,
        json=dict(sheet=0, values=values, before=before or {k: "" for k in values}),
    )


def create(c, fn, data):
    return (
        "/api/docs/"
        + ok(
            c.post(
                "/api/docs", data={"title": "Biên bản 01"}, files={"file": (fn, data)}
            )
        )["id"]
    )


def test_security_and_concurrency(clients):
    a, b, c = clients
    assert c.get("/api/docs").status_code == 401
    assert TestClient(app).post("/api/login", json={}).status_code == 403
    pid = add(a, b, "member1")
    vid = add(a, c, "viewer")
    assert c.get("/api/people").status_code == 403
    path = (
        "/api/docs/"
        + ok(
            a.post(
                "/api/docs",
                data={"title": "Bảng vật tư", "template": "warehouse_receipt"},
            )
        )["id"]
    )
    for sub in ("", "/download", "/history", "/members"):
        assert b.get(path + sub).status_code == 404
    assert ok(b.get("/api/docs")) == []
    for key, mode in ((pid, "edit"), (vid, "view")):
        ok(a.post(path + "/members", json=dict(person=key, permission=mode)))
    assert patch(c, path, {"B3": "1"}).status_code == 403
    assert b.get(path + "/members").status_code == 403
    assert b.post(path + "/status", json=dict(rev=3, closed=True)).status_code == 403
    with ThreadPoolExecutor(10) as pool:
        futures = [
            pool.submit(patch, b if i % 2 else a, path, {"D" + str(i + 8): str(i + 1)})
            for i in range(8)
        ]
        assert all(f.result().status_code == 200 for f in futures)
        tasks = [
            pool.submit(patch, who, path, {"B3": val})
            for who, val in ((a, "A"), (b, "B"))
        ]
        assert sorted(t.result().status_code for t in tasks) == [200, 409]
    doc = ok(c.get(path))
    assert len(doc["entries"]["0"]) == 9
    assert patch(a, path, {"B3": "new", "B4": "partial"}).status_code == 409
    assert not ok(a.get(path))["entries"]["0"].get("B4")
    for key in ("F8", "A1", "A9000", "C4"):
        assert patch(b, path, {key: "100"}).status_code == 422
    ok(patch(b, path, {"B8": "0012", "B9": "=1+2", "E8": "12,05"}))
    wb = openpyxl.load_workbook(io.BytesIO(a.get(path + "/download").content))
    ws = wb.active
    assert ws["B8"].value == "0012" and ws["B9"].data_type == "s"
    assert (
        ws["E8"].value == 12.05
        and ws["F8"].data_type == "f"
        and ws["D16"].value == "=SUM(D8:D15)"
    )
    assert "A1:F1" in str(ws.merged_cells)
    assert ok(b.get(path + "/history"))[0]["changes"]["cells"]["B8"] == ["", "0012"]
    ok(a.post(path + "/status", json=dict(rev=ok(a.get(path))["rev"], closed=True)))
    assert patch(b, path, {"B5": "abc"}).status_code == 403
    ok(a.post(path + "/members", json=dict(person=pid, permission="none")))
    assert b.get(path + "/download").status_code == 404
    ok(a.patch("/api/people/" + vid, json=dict(enabled=False)))
    assert c.get(path).status_code == 401


@pytest.mark.parametrize("name", list(forms.TEMPLATES))
def test_builtins(name):
    f = forms.ROOT / "templates" / ("tpl_" + name + ".xlsx")
    sheet = forms.inspect_form(f.read_bytes(), f.name)[0]
    assert sheet["fields"] and sheet["name"]


def test_word(clients):
    d = Document()
    p = d.add_paragraph()
    p.add_run("Địa điểm: {{Địa")
    p.add_run(" điểm}} · {{Ngày}}").bold = True
    table = d.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "Tên"
    table.cell(0, 1).text = "Thông số"
    raw = io.BytesIO()
    d.save(raw)
    c = clients[0]
    path = create(c, "bieu.docx", raw.getvalue())
    fields = ok(c.get(path))["layout"][0]["fields"]
    assert len(fields) == 4
    ok(patch(c, path, dict(zip(fields, ["Hà Nội", "01/01/2027", "Đạt", "12,05"]))))
    doc = Document(io.BytesIO(c.get(path + "/download").content))
    assert doc.paragraphs[0].text == "Địa điểm: Hà Nội · 01/01/2027"
    assert doc.tables[0].cell(1, 1).text == "12,05"


def test_pdf(clients):
    raw = io.BytesIO()
    cv = pdf_forms.canvas.Canvas(raw, pagesize=(595, 842))
    cv.drawString(10, 790, "Name")
    cv.acroForm.textfield(name="Ten", x=150, y=790, width=240, height=24)
    cv.showPage()
    cv.drawString(10, 760, "Qty")
    cv.save()
    c = clients[0]
    path = create(c, "form.pdf", raw.getvalue())
    d = ok(c.get(path))
    assert len(d["layout"]) == 2 and d["layout"][0]["fields"] == ["F1"]
    assert c.get(path + "/page/0").content.startswith(b"\xff\xd8")
    ok(patch(c, path, {"F1": "Nguyễn Vân"}))
    ok(
        c.post(
            path + "/positions",
            json=dict(
                sheet=1,
                rev=2,
                boxes=[dict(label="Khối lượng", rect=[150, 80, 300, 32])],
            ),
        )
    )
    key = ok(c.get(path))["layout"][1]["fields"][0]
    ok(c.patch(path, json=dict(sheet=1, values={key: "12,05 kg"}, before={key: ""})))
    pdf = pdf_forms.PdfReader(io.BytesIO(c.get(path + "/download").content))
    assert "Nguyễn Vân" in pdf.pages[0].extract_text()
    assert "12,05 kg" in pdf.pages[1].extract_text()


def test_scan_review(clients, monkeypatch):
    c = clients[0]
    path = (
        "/api/docs/"
        + ok(
            c.post(
                "/api/docs",
                data={"title": "Nghiệm thu", "template": "acceptance_minutes"},
            )
        )["id"]
    )
    raw = io.BytesIO()
    vision.Image.new("RGB", (400, 320), "white").save(raw, "JPEG")

    def fake(prompt, files, schema):
        assert len(files) == 2
        return {
            "cells": [
                {"key": "B3", "value": "0009", "confidence": "low", "reason": "Mờ"},
                {"key": "A1", "value": "X"},
            ]
        }

    monkeypatch.setattr(vision, "request_ai", fake)
    proposed = ok(
        c.post(path + "/scan", files={"file": ("sample.jpg", raw.getvalue())})
    )
    assert [r["key"] for r in proposed["cells"]] == ["B3"]
    assert ok(c.get(path))["entries"] == {}
    ok(patch(c, path, {"B3": "0008"}))
    assert not ok(
        c.post(path + "/scan", files={"file": ("sample.jpg", raw.getvalue())})
    )["cells"]


def test_invalid_files(clients):
    c = clients[0]
    for name in ["test.pdf", "test.xlsx", "test.docx", "test.xlsm"]:
        assert (
            c.post(
                "/api/docs", data={"title": "Tệp thử"}, files={"file": (name, b"bad")}
            ).status_code
            == 422
        )


def test_folders_and_activity(clients, monkeypatch):
    admin = clients[0]
    worker = TestClient(app, headers=HEAD)
    stranger = TestClient(app, headers=HEAD)
    pid = add(admin, worker, "employee03")
    add(admin, stranger, "employee04")
    fid = ok(admin.post("/api/folders", json={"name": "Chung"}))["id"]
    private = ok(worker.post("/api/folders", json={"name": "Cá nhân"}))["id"]
    assert ok(stranger.get("/api/folders")) == []
    assert len(ok(admin.get("/api/folders"))) == 2
    assert worker.get("/api/activity").status_code == 403
    target = "/api/folders/" + fid + "/members"
    assert worker.get(target).status_code == 403

    def grant(perm):
        ok(admin.post(target, json={"person": pid, "permission": perm}))

    data = {"title": "Mẫu kiểm tra", "folder": fid, "template": "qc_inspection"}
    grant("view")
    assert worker.post("/api/docs", data=data).status_code == 403
    grant("edit")
    paths = [
        "/api/docs/" + ok(worker.post("/api/docs", data=data))["id"] for _ in range(3)
    ]
    mine = (
        "/api/docs/"
        + ok(worker.post("/api/docs", data={**data, "folder": private}))["id"]
    )
    assert admin.get(mine).status_code == 200 and stranger.get(mine).status_code == 404
    for path in paths:
        assert stranger.get(path).status_code == 404
        assert worker.get(path + "/members").status_code == 403
    assert len(ok(worker.get("/api/docs"))) == 4
    monkeypatch.setattr(vision, "suggest", lambda *a: {"cells": [], "note": ""})
    ok(
        worker.post(
            paths[1] + "/scan",
            data={"camera": "true"},
            files={"file": ("test.jpg", b"mock")},
        )
    )
    event = ok(admin.get("/api/activity"))[0]
    assert event["account"] == "employee03" and event["kind"] == "Chụp ảnh"
    assert any(
        d["uploader"] == "employee03" and d["scans"] == 1
        for d in ok(admin.get("/api/docs"))
    )
    version = ok(worker.get(paths[0]))["rev"]
    assert (
        ok(worker.get("/api/home")) == ok(worker.get("/api/session?home=true"))["home"]
    )
    assert len(ok(worker.get("/api/home"))["docs"]) == 4
    assert ok(stranger.get("/api/session?home=true"))["home"] == dict(
        folders=[], docs=[]
    )
    grant("view")
    assert ok(worker.get(paths[0] + "?since=" + str(version))) == {
        "same": True,
        "permission": "view",
        "closed": 0,
    }
    assert patch(worker, paths[0], {"B3": "1"}).status_code == 403
    grant("none")
    assert len(ok(worker.get("/api/docs"))) == 1
    assert worker.get(paths[0] + "/download").status_code == 404
    assert (
        worker.post(
            "/api/docs", data={"title": "Copy", "reuse": paths[0].split("/")[-1]}
        ).status_code
        == 404
    )


def test_second_read_conflict(monkeypatch):
    sheet = {
        "name": "VRV",
        "fixed": {"A1": "VRV/VRF", "L6": "Dòng điện (A)"},
        "hints": {},
        "fields": ["J8", "J14", "G9", "A14"],
    }
    monkeypatch.setattr(vision, "source_parts", lambda *a: [])
    values = iter(["14,2", "19,2"])

    def request(*a):
        return {
            "cells": [
                {"key": "J8", "value": next(values), "confidence": "high"},
                {"key": "G9", "value": "3", "confidence": "high"},
                {"key": "J14", "value": "Tên"},
                {"key": "A14", "value": "Tên"},
            ]
        }

    monkeypatch.setattr(vision, "request_ai", request)
    r = vision.suggest(sheet, {}, b"", "", 0, "", True)
    assert len(r["cells"]) == 2
    assert all(c["confidence"] != "high" for c in r["cells"])
    assert "19,2" in r["cells"][0]["reason"]


def test_scan_evidence_permissions_and_revision(clients, monkeypatch):
    a = clients[0]
    worker = TestClient(app, headers=HEAD)
    add(a, worker, "evidenceuser")
    path = (
        "/api/docs/"
        + ok(
            worker.post(
                "/api/docs", data={"title": "Review", "template": "acceptance_minutes"}
            )
        )["id"]
    )
    raw = io.BytesIO()
    vision.Image.new("RGB", (200, 350), "white").save(raw, "JPEG")
    ok(patch(worker, path, {"B3": "old"}))
    monkeypatch.setattr(
        vision,
        "request_ai",
        lambda *args: {"cells": [{"key": "B3", "value": "19,2", "confidence": "high"}]},
    )
    scan = ok(
        worker.post(
            path + "/scan",
            data={"compare": "true", "angle": "270"},
            files={"file": ("scan.jpg", raw.getvalue())},
        )
    )
    assert scan["before"] == {"B3": "old"}
    link = "/api/activity/" + scan["event"]
    assert (
        worker.get(link).status_code == worker.get(link + "/photo").status_code == 403
    )
    assert vision.Image.open(io.BytesIO(a.get(link + "/photo").content)).size == (
        350,
        200,
    )
    body = dict(
        event=scan["event"],
        source="ai",
        sheet=0,
        before=scan["before"],
        values={"B3": "14,2"},
    )
    assert a.patch(path, json=body).status_code == 409
    assert ok(worker.patch(path, json=body))["saved"] == 1
    assert worker.patch(path, json=body).status_code == 409
    ok(patch(a, path, {"B3": "14,3"}, {"B3": "14,2"}))
    evidence = ok(a.get(link))
    assert evidence["proposal"]["cells"][0]["value"] == "19,2"
    assert evidence["applied"]["B3"] == "14,2"
    assert evidence["current"]["B3"] == "14,3"
    assert ok(worker.get(path + "/history"))[1]["changes"]["event"] == scan["event"]


@pytest.mark.parametrize("name", list(forms.TEMPLATES))
def test_append_multiple_images(clients, monkeypatch, name):
    a = clients[0]
    path = (
        "/api/docs/"
        + ok(a.post("/api/docs", data={"title": "Append", "template": name}))["id"]
    )
    meta = ok(a.get(path))
    area = meta["layout"][0]["table"]
    start = area["start"]
    count = area["end"] - start + 1
    original = a.get(path + "/download?original=true").content

    def read(*args):
        return {
            "cells": [
                dict(
                    key=f"B{start + i}", value=f"item {i}", confidence="high", reason=""
                )
                for i in range(count)
            ],
            "note": "",
        }

    monkeypatch.setattr(vision, "suggest", read)

    def prepare():
        data = ok(
            a.post(
                path + "/scan",
                data={"append": "true"},
                files={"file": ("source.jpg", b"test")},
            )
        )
        values = {x["key"]: x["value"] for x in data["cells"]}
        return dict(
            values=values,
            source="ai",
            sheet=0,
            event=data["event"],
            before={k: "" for k in values},
        )

    requests = [prepare() for _ in range(2)]
    for i, body in enumerate(requests):
        receipt = ok(a.patch(path, json=body))
        assert receipt["destination"] == [
            start + count * i,
            start + count * (i + 1) - 1,
        ]
        assert a.patch(path, json=body).status_code == 409
    event = ok(a.get("/api/activity/" + requests[1]["event"]))
    assert event["applied"]["B" + str(start + count)] == "item 0"
    assert event["proposal"]["cells"][0]["key"] == "B" + str(start + count)
    assert a.get(path + "/download?original=true").content == original
    book = openpyxl.load_workbook(io.BytesIO(a.get(path + "/download").content)).active
    assert (
        book["B" + str(start)].value == book["B" + str(start + count)].value == "item 0"
    )
    if name == "warehouse_receipt":
        assert book["F24"].value == "=SUM(F8:F23)"
        assert "D23" in book["F23"].value
    if name == "qc_inspection":
        assert book["A26"].value == "Nhận xét thêm:"
    doc = ok(a.get(path))
    extra = ok(a.post(path + "/row", json={"sheet": 0, "rev": doc["rev"]}))
    assert extra["row"] == start + 2 * count
    assert (
        a.post(path + "/row", json={"sheet": 0, "rev": doc["rev"]}).status_code == 409
    )


def test_cross_layout_confirm(clients, monkeypatch):
    a = clients[0]
    path = (
        "/api/docs/"
        + ok(
            a.post(
                "/api/docs", data={"title": "Check", "template": "warehouse_receipt"}
            )
        )["id"]
    )
    from app import matching

    monkeypatch.setattr(
        matching,
        "read",
        lambda *args: dict(
            rows=[
                dict(
                    record=1,
                    identity="",
                    fields=[
                        dict(source="Số lượng", target="E", value="3", certain=True)
                    ],
                )
            ]
        ),
    )
    scan = ok(
        a.post(
            path + "/scan",
            data={"by_label": "true", "append": "true"},
            files={"file": ("scan.jpg", b"test")},
        )
    )
    assert scan["cells"][0]["key"] == "D8"
    patch_body = dict(
        sheet=0, event=scan["event"], source="ai", before={"D8": ""}, values={"D8": "3"}
    )
    assert a.patch(path, json=patch_body).status_code == 422
    assert ok(a.get(path))["entries"] == {}
    ok(a.patch(path, json={**patch_body, "reviewed": True}))
    assert ok(a.get(path))["entries"]["0"]["D8"] == "3"


def sample_photo():
    raw = io.BytesIO()
    info = vision.Image.Exif()
    info[270] = "gps-marker-private"
    vision.Image.new("RGB", (360, 240), "navy").save(raw, "JPEG", exif=info)
    return {"file": ("source.jpg", raw.getvalue(), "image/jpeg")}


def test_group_time(clients, monkeypatch):
    a = clients[0]
    b, c = TestClient(app, headers=HEAD), TestClient(app, headers=HEAD)
    pid = add(a, b, "fieldone")
    other = add(a, c, "fieldtwo")

    def fake(prompt, files, schema):
        assert len(files) == 1 and files[0][0] == "image/jpeg"
        assert not vision.Image.open(io.BytesIO(files[0][1])).getexif()
        assert "11.2222" not in prompt and "example_site" not in prompt
        return {
            "count": 2,
            "uncertain": False,
            "points": [{"x": 220, "y": 410}, {"x": 600, "y": 420}],
        }

    monkeypatch.setattr(vision, "request_ai", fake)
    meta = {
        "site": "example_site",
        "action": "in",
        "lat": "11.2222",
        "lng": "106.1234",
        "accuracy": 14,
    }
    path = "/api/attendance"
    assert (
        b.post(
            path + "/capture", data={**meta, "lat": 99}, files=sample_photo()
        ).status_code
        == 422
    )
    draft = ok(b.post(path + "/capture", data=meta, files=sample_photo()))
    assert draft["ai_count"] == 2 and draft["counts"] == [2, 2]
    assert draft["points"] == [[220, 410], [600, 420]]
    url = path + "/" + draft["id"]
    assert c.get(url + "/photo").status_code == 404
    assert c.get(url + "/photo?stamp=true").status_code == 404
    assert a.get(url + "/photo?stamp=true").status_code == 404
    original = b.get(url + "/photo").content
    stamped = b.get(url + "/photo?stamp=true")
    assert stamped.status_code == 200 and stamped.content != original
    assert stamped.headers["cache-control"] == "private, no-store"
    assert original == b.get(url + "/photo").content
    assert not vision.Image.open(io.BytesIO(stamped.content)).getexif()
    assert a.get(url + "/photo").status_code == 404
    assert a.get(path).json()["rows"] == []
    assert c.post(url + "/submit", json=dict(ids=[pid, other])).status_code == 404
    for ids in ([pid], [pid, pid], [pid, "bad"]):
        assert b.post(url + "/submit", json=dict(ids=ids)).status_code == 422
    ok(b.post(url + "/submit", json=dict(ids=[pid, other])))
    assert b.post(url + "/submit", json=dict(ids=[pid, other])).status_code == 409
    assert b.post(url + "/review", json=dict(state="approved")).status_code == 403
    assert a.get(url + "/photo").status_code == 200
    assert a.post(url + "/review", json=dict(state="rejected")).status_code == 422
    ok(a.post(url + "/review", json=dict(state="approved")))
    assert (
        a.post(url + "/review", json=dict(state="rejected", note="late")).status_code
        == 409
    )
    item = ok(b.get(path))["rows"][0]
    assert item["state"] == "approved" and len(item["members"]) == 2 and item["manager"]
    assert c.get(url + "/photo").status_code == 404
    assert c.get(path).json()["rows"] == []
    draft = ok(b.post(path + "/capture", data=meta, files=sample_photo()))
    url = path + "/" + draft["id"]
    ok(b.post(url + "/discard", json={}))
    assert b.get(url + "/photo").status_code == 404


@pytest.mark.parametrize("ext", ["xlsx", "docx", "pdf"])
def test_fault_sheet(clients, ext):
    a = clients[0]
    buf = io.BytesIO()
    if ext == "xlsx":
        w = openpyxl.Workbook()
        sh = w.active
        sh.append(["Mã máy", "Tầng", "Ghi chú"])
        for n in range(2, 6):
            for i in [1, 2, 3]:
                sh.cell(n, i).number_format = "@"
        w.save(buf)
    elif ext == "docx":
        w = Document()
        w.add_paragraph("{{Thiết bị}}")
        w.save(buf)
    else:
        cv = pdf_forms.canvas.Canvas(buf)
        cv.drawString(40, 50, "Equipment")
        cv.showPage()
        cv.save()
    path = create(a, "sample." + ext, buf.getvalue())
    if ext == "xlsx":
        ok(patch(a, path, {"A2": "FC-02", "C2": "Định kỳ"}))
    doc = ok(a.get(path))
    meta = dict(
        machine="FC-02",
        sheet=0,
        line=2 if ext == "xlsx" else 0,
        note="Rò nước tại van",
        rev=doc["rev"],
    )
    assert (
        a.post(
            path + "/faults", data={**meta, "rev": 0}, files=sample_photo()
        ).status_code
        == 409
    )
    if ext == "xlsx":
        assert (
            a.post(
                path + "/faults",
                data={**meta, "machine": "WRONG"},
                files=sample_photo(),
            ).status_code
            == 409
        )
    result = ok(a.post(path + "/faults", data=meta, files=sample_photo()))
    link = path + "/faults/" + result["id"] + "/photo"
    assert a.get(link).content.startswith(b"\xff\xd8")
    assert ok(a.get(path + "/faults"))[0]["note"] == meta["note"]
    assert ok(a.get(path))["faults"] == 1
    assert a.get(path + "/download?original=true").content == buf.getvalue()
    out = io.BytesIO(a.get(path + "/download").content)
    if ext == "xlsx":
        result = openpyxl.load_workbook(out)
        assert result.active["C2"].value == "Định kỳ\n" + meta["note"]
        assert (
            len(result.worksheets[-1]._images) == 1
            and result.worksheets[-1]["E2"].value == meta["note"]
        )
        b = TestClient(app, headers=HEAD)
        bid = add(a, b, "newview")
        assert b.get(link).status_code == 404
        ok(a.post(path + "/members", json={"person": bid, "permission": "view"}))
        assert b.get(link).status_code == 200
        assert (
            b.post(path + "/faults", data=meta, files=sample_photo()).status_code == 403
        )
    elif ext == "docx":
        doc = Document(out)
        assert len(doc.inline_shapes) == 1 and any(
            meta["note"] == p.text for p in doc.paragraphs
        )
    else:
        pages = pdf_forms.PdfReader(out).pages
        assert len(pages) == 2 and meta["note"] in pages[-1].extract_text()


def test_bootstrap_is_private(clients):
    admin = clients[0]
    guest = TestClient(app, headers=HEAD)
    assert "home" not in ok(guest.get("/api/session?home=true"))
    assert guest.get("/api/home").status_code == 401
    response = admin.get("/api/session?home=true")
    assert "no-store" in response.headers["cache-control"]
    snap = ok(response)["home"]
    assert snap["docs"] == ok(admin.get("/api/docs"))
    assert snap["folders"] == ok(admin.get("/api/folders"))
    assert "home" not in ok(admin.get("/api/session"))
    assert all("original" not in d and "entries" not in d for d in snap["docs"])


def test_reset_and_logout_do_not_expose_workspace(clients):
    admin = clients[0]
    employee = TestClient(app, headers=HEAD)
    pw = secrets.token_hex(12)
    ok(
        admin.post(
            "/api/people", json=dict(name="Tmp", account="onboarding", password=pw)
        )
    )
    ok(employee.post("/api/login", json=dict(account="onboarding", password=pw)))
    assert "home" not in ok(employee.get("/api/session?home=true"))
    assert employee.get("/api/home").status_code == 403
    ok(employee.post("/api/password", json={"old": pw, "new": secrets.token_hex(12)}))
    assert ok(employee.get("/api/session?home=true"))["home"] == {
        "folders": [],
        "docs": [],
    }
    ok(employee.post("/api/logout", json={}))
    assert "home" not in ok(employee.get("/api/session?home=true"))


def test_heavy_queue_allows_other_requests():
    import asyncio
    from types import SimpleNamespace

    from app.capacity import Capacity

    async def check():
        cap = Capacity()
        hold = asyncio.Event()
        reached = asyncio.Event()
        current = 0
        peak = 0

        async def task(req):
            nonlocal current, peak
            current += 1
            peak = max(current, peak)
            if current == 2:
                reached.set()
            await hold.wait()
            current -= 1
            return 200

        req = SimpleNamespace(
            method="POST", url=SimpleNamespace(path="/api/docs/demo/scan")
        )
        jobs = [asyncio.create_task(cap.dispatch(req, task)) for _ in range(50)]
        await asyncio.wait_for(reached.wait(), timeout=2)
        get = SimpleNamespace(method="GET", url=SimpleNamespace(path="/api/home"))
        assert (
            await asyncio.wait_for(
                cap.dispatch(get, lambda _: asyncio.sleep(0, result=200)), timeout=1
            )
            == 200
        )
        hold.set()
        assert await asyncio.gather(*jobs) == [200] * 50
        assert peak == 2

    asyncio.run(check())


def test_crew_disagreement():
    from app.crew import reconcile

    a = {"count": 1, "uncertain": False}
    b = {"count": 1, "uncertain": False, "points": [dict(x=123, y=345)]}
    assert reconcile(a, b)["ai_count"] == 1
    for rejected in [
        None,
        {**b, "count": 3},
        {**b, "uncertain": True},
        {**b, "points": []},
        {**b, "points": [{"x": 1234, "y": 1}]},
    ]:
        assert reconcile(a, rejected)["ai_count"] is None
        assert reconcile(a, rejected)["ai_note"]


def test_time_and_stamp():
    from datetime import datetime, timezone

    from app.watermark import lines

    t = int(datetime(2026, 12, 31, 9, 31, 49, tzinfo=timezone.utc).timestamp() * 1000)
    text = lines(
        dict(
            site="Tòa mẫu",
            city="Thành phố Hà Nội",
            ward="Xã Gia Lâm",
            country="Việt Nam",
            lat=20.99,
            lng=105.946,
            accuracy=5.7,
            created=t,
        )
    )
    assert text[:5] == [
        "31 Dec 2026 at 16:31:49",
        "Thành phố Hà Nội",
        "Xã Gia Lâm",
        "Việt Nam",
        "Tòa mẫu",
    ]
    assert "±6 m" in text[5]


def test_location_boundaries():
    from app import location

    poly = [
        [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]],
        [[0.1, 0.1], [0.2, 0.1], [0.2, 0.2], [0.1, 0.2], [0.1, 0.1]],
    ]
    assert not location.contains(poly, 0.15, 0.15)[0]
    assert location.contains(poly, 0.5, 0.5)[0]
    assert location.contains(poly, 0.00001, 0.5)[1] < 2
    assert not location.lookup(20.99, 105.946, 101)["ward"]
    if (location.ROOT / "index.json").exists():
        good = location.lookup(20.99, 105.946, 10)
        assert good["ward"] == "Xã Gia Lâm" and good["city"] == "Thành phố Hà Nội"
        assert not location.lookup(0, 0, 2)["country"]


def test_startup_recovery(monkeypatch):
    import asyncio
    from types import SimpleNamespace

    from app import main

    calls = []

    def db():
        calls.append(1)
        if len(calls) == 1:
            raise RuntimeError()
        return "ok"

    monkeypatch.setattr(main, "Database", db)
    state = SimpleNamespace(db=None, startup=None)

    async def run():
        assert not await main.ready(state)
        assert state.db is None
        assert all(await asyncio.gather(*(main.ready(state) for _ in range(100))))
        assert state.db == "ok" and len(calls) == 2

    asyncio.run(run())


@pytest.fixture(scope="module")
def ops(clients):
    a = clients[0]
    m, b, c = [TestClient(app, headers=HEAD) for _ in range(3)]
    os.environ["IMT_OPS_KEY_V1"] = secrets.token_hex(32)
    pw = secrets.token_hex(13)
    manager = ok(
        a.post(
            "/api/people",
            json=dict(account="super37", name="Manager", password=pw, role="manager"),
        )
    )
    assert manager["role"] == "manager"
    assert (
        ok(m.post("/api/login", json=dict(account="super37", password=pw)))["role"]
        == "manager"
    )
    assert (
        ok(m.post("/api/password", json=dict(old=pw, new=secrets.token_hex(13))))[
            "role"
        ]
        == "manager"
    )
    assert ok(m.get("/api/session"))["user"]["role"] == "manager"
    p = add(a, b, "tech37")
    q = add(a, c, "other37")
    one = ok(m.post("/api/folders", json=dict(name="Project A37")))["id"]
    two = ok(a.post("/api/folders", json=dict(name="Project B37")))["id"]
    for fid, pid in [(one, p), (two, q)]:
        ok(
            m.post(
                f"/api/folders/{fid}/members", json=dict(person=pid, permission="edit")
            )
        )
    return a, m, b, c, one, two, p, q


def test_manager_scope(ops):
    a, m, b, c, one, two, p, q = ops
    assert m.get("/api/people").status_code == 403
    assert m.patch("/api/people/" + q, json=dict(role="manager")).status_code == 403
    assert (
        b.post(
            "/api/people",
            json=dict(name="x", account="abc", password="abc" * 5, role="manager"),
        ).status_code
        == 403
    )
    assert a.patch("/api/people/" + p, json=dict(role="admin")).status_code == 422
    assert b.get("/api/folders/" + two + "/members").status_code == 403
    assert m.get("/api/attendance").status_code == 200
    personal = ok(b.post("/api/folders", json=dict(name="Private37")))["id"]
    assert personal not in {r["id"] for r in ok(m.get("/api/folders"))}
    assert m.get("/api/folders/" + personal + "/members").status_code == 403
    assert {one, two} <= {r["id"] for r in ok(m.get("/api/folders"))}
    assert [one] == [
        r["id"] for r in ok(b.get("/api/ops/board?mode=money"))["projects"]
    ]
    assert b.get("/api/ops/board?mode=money&project=" + two).status_code == 404
    assert m.get("/api/activity").status_code == 403
    assert [x["id"] for x in ok(b.get("/api/attendance/roster?project=" + one))] == [p]
    assert b.get("/api/attendance/roster?project=" + two).status_code == 404
    assert q not in {x["id"] for x in ok(b.get("/api/attendance/roster"))}


def test_project_ledger(ops):
    import json

    a, m, b, c, one, two, p, q = ops
    path = "/api/ops/"

    def board(user=m):
        return ok(user.get(path + "board?mode=money&project=" + one))

    def money(kind="expense", project=one):
        return dict(
            id=auth.uid(),
            project=project,
            note="PRIVATE-123",
            kind=kind,
            lines=json.dumps(
                [
                    dict(name="T1", qty=2, price=35000),
                    dict(name="T2", qty=1, price=5000),
                ]
            ),
        )

    assert b.post(path + "money", data=money()).status_code == 422
    assert (
        b.post(
            path + "money", data=money(project=two), files=sample_photo()
        ).status_code
        == 404
    )
    req = money()
    assert (
        b.post(
            path + "money",
            data={**req, "lines": '[{"name":"x","qty":-2,"price":1}]'},
            files=sample_photo(),
        ).status_code
        == 422
    )
    tid = ok(b.post(path + "money", data=req, files=sample_photo()))["id"]
    assert b.post(path + "money", data=req, files=sample_photo()).status_code == 409
    assert board()["rows"][0]["amount"] == 75000
    assert board()["rows"][0]["state"] == "pending"

    def report():
        return next(t for t in board()["summary"] if t["id"] == one)

    assert report()["expense"] == 0
    url = path + tid
    key = ok(b.get(url + "/history"))["images"][0]["id"]
    assert c.get(url + "/history").status_code == 404
    assert c.get(url + "/photo/" + key).status_code == 404
    assert b.post(url + "/review", json=dict(accept=True)).status_code == 403
    photo = m.get(url + "/photo/" + key)
    assert (
        photo.status_code == 200
        and not vision.Image.open(io.BytesIO(photo.content)).getexif()
    )
    assert photo.headers["cache-control"] == "private, no-store"
    assert TestClient(app).get(url + "/photo/" + key).status_code == 401
    with app.state.db.tx() as t:
        data = bytes(t.one("SELECT details FROM tickets WHERE id=?", (tid,))["details"])
        img = bytes(t.one("SELECT photo FROM op_images WHERE id=?", (key,))["photo"])
        assert b"PRIVATE-123" not in data and img != photo.content
    ok(m.post(url + "/review", json=dict(accept=True)))
    assert (
        a.post(url + "/review", json=dict(accept=False, note="late")).status_code == 409
    )
    for kind in ("advance", "income", "refund", "expense"):
        oid = ok(
            b.post(
                path + "money",
                data=money(kind),
                files=sample_photo() if kind != "advance" else None,
            )
        )["id"]
        ok(
            a.post(
                path + oid + "/review",
                json=dict(accept=kind != "expense", note="checked"),
            )
        )
    assert all(report()[k] == 75000 for k in ("expense", "advance", "income", "refund"))
    assert report()["pending"] == 0
    for perm in ("view", "none", "edit"):
        ok(m.post(f"/api/folders/{one}/members", json=dict(person=p, permission=perm)))
        assert b.get(url + "/photo/" + key).status_code == (
            200 if perm == "edit" else 404
        )
    oid = ok(m.post(path + "money", data=money("advance")))["id"]
    assert m.post(path + oid + "/review", json=dict(accept=True)).status_code == 403
    ok(a.post(path + oid + "/review", json=dict(accept=False, note="cancel")))


def test_office_checkout(ops):
    from app.fieldwork import now

    a, m, b, c, *_ = ops
    path = "/api/ops/"
    req = dict(name="Khoan-37", stock=1, unit="cái")
    assert b.post(path + "assets", json=req).status_code == 403
    aid = ok(m.post(path + "assets", json=req))["id"]

    def stock():
        return next(
            r for r in ok(m.get(path + "board?mode=stock"))["assets"] if r["id"] == aid
        )["left"]

    def borrow(who):
        return who.post(
            path + "loan",
            data=dict(
                asset=aid, qty=1, id=auth.uid(), due=now() + 3600000, note="Maintenance"
            ),
            files=sample_photo(),
        )

    assert (
        b.post(
            path + "loan",
            data=dict(asset=aid, id=auth.uid(), qty=1, due=now() + 99999, note="X"),
        ).status_code
        == 422
    )
    with ThreadPoolExecutor(2) as ex:
        results = list(ex.map(borrow, [b, c]))
    assert sorted(r.status_code for r in results) == [200, 409]
    if results[0].status_code != 200:
        b, c = c, b
    assert stock() == 0
    tid = ok(b.get(path + "reminders"))[0]["id"]
    assert not ok(c.get(path + "reminders"))
    url = path + tid
    assert c.post(url + "/return", files=sample_photo()).status_code == 409
    ok(b.post(url + "/return", files=sample_photo()))
    assert stock() == 0 and not ok(b.get(path + "reminders"))
    ok(m.post(url + "/review", json=dict(accept=False, note="incomplete")))
    assert stock() == 0 and ok(b.get(path + "reminders"))
    ok(b.post(url + "/return", files=sample_photo()))
    ok(m.post(url + "/review", json=dict(accept=True)))
    assert stock() == 1 and not ok(b.get(path + "reminders"))
    assert len(ok(m.get(url + "/history"))["images"]) == 3
    assert len(ok(m.get(url + "/history"))["events"]) == 5


def test_project_dashboard_and_report(ops, monkeypatch):
    import json
    from app import fieldwork
    from pypdf import PdfReader

    a, m, b, c, one, two, p, q = ops
    profile = dict(name="Tòa M1 · Hà Nội", budget=12_000_000, location="Xã Gia Lâm")
    assert b.post("/api/projects", json=profile).status_code == 403
    pid = ok(m.post("/api/projects", json=profile))["id"]
    assert a.post("/api/projects", json=profile).status_code == 409
    path = "/api/projects/" + pid
    member = f"/api/folders/{pid}/members"
    assert b.get(path).status_code == 404
    ok(m.post(member, json=dict(person=p, permission="edit")))
    assert "budget" not in ok(b.get(path))["project"]
    assert ok(m.get(path))["project"]["budget"] == 12000000
    assert c.get(path).status_code == 404
    assert c.get(path + "/reports").status_code == 404
    assert c.post(path + "/reports", json={}).status_code == 404
    assert pid not in [x["id"] for x in ok(c.get("/api/projects"))]
    aid = ok(
        m.post("/api/ops/assets", json=dict(name="Khoan 38", stock=4, unit="chiếc"))
    )["id"]

    def take(who, proj):
        return who.post(
            "/api/ops/loan",
            data=dict(
                id=auth.uid(),
                asset=aid,
                note="Sửa điện",
                qty=1,
                due=fieldwork.now() + 3600000,
                project=proj,
            ),
            files=sample_photo(),
        )

    assert take(c, pid).status_code == 404
    loan = ok(take(b, pid))["id"]
    old = ok(take(b, ""))["id"]
    target = "/api/ops/" + old + "/link"
    assert b.post(target, json=dict(project=pid)).status_code == 403
    ok(m.post(target, json=dict(project=pid)))
    assert m.post(target, json=dict(project=one)).status_code == 409
    scoped = "/api/ops/board?mode=stock&project=" + pid
    assert len(ok(b.get(scoped))["rows"]) == 2
    assert c.get(scoped).status_code == 404
    assert not ok(a.get("/api/ops/board?mode=stock&project=" + two))["rows"]
    tx = ok(
        b.post(
            "/api/ops/money",
            data=dict(
                id=auth.uid(),
                project=pid,
                kind="expense",
                note="=SUM(5,5)",
                lines=json.dumps(
                    [
                        dict(name="Dây điện", qty=2, price=55000),
                        dict(name="Ốc vít", qty=2, price=1000),
                    ]
                ),
            ),
            files=sample_photo(),
        )
    )
    assert ok(a.get(path))["totals"]["expense"] == 0
    ok(m.post("/api/ops/" + tx["id"] + "/review", json=dict(accept=True)))
    assert ok(a.get(path))["totals"]["expense"] == 112000
    assert (
        a.post(
            path + "/reports", json={"start": "2027-03-01", "end": "2027-02-01"}
        ).status_code
        == 422
    )
    empty = ok(m.post(path + "/reports", json=dict(end="2000-01-01")))
    assert empty["totals"]["expense"] == 0 and empty["totals"]["borrowed"] == 2
    snap = ok(m.post(path + "/reports", json=dict(note="Kiểm tra & nghiệm thu")))
    url = "/api/project-reports/" + snap["id"]
    personal = ok(b.post(path + "/reports", json={}))
    assert len(ok(b.get(path + "/reports"))["rows"]) == 1
    assert len(ok(m.get(path + "/reports"))["rows"]) == 3
    for who in [b, c]:
        assert who.get(url + "/xlsx").status_code == 404
        assert who.get(url + "/pdf").status_code == 404
    ok(b.post("/api/ops/" + loan + "/return", files=sample_photo()))
    ok(a.post("/api/ops/" + loan + "/review", json=dict(accept=True)))
    assert ok(a.get(path))["totals"]["borrowed"] == 1
    ok(a.patch(path, json={**profile, "name": "Tên sau khi đổi"}))
    x = a.get(url + "/xlsx")
    assert x.headers["cache-control"] == "private, no-store"
    book = openpyxl.load_workbook(io.BytesIO(x.content))
    assert (
        len(book.worksheets) == 4 and book.worksheets[0]["A2"].value == profile["name"]
    )
    assert (
        book["Thu chi"]["E5"].data_type == "s" and book["Thu chi"]["F5"].value == 112000
    )
    assert book["Mượn trả"]["G5"].value == "Đang mượn"
    assert len(PdfReader(io.BytesIO(m.get(url + "/pdf").content)).pages) >= 4
    ok(a.post(member, json=dict(person=p, permission="none")))
    assert b.get("/api/project-reports/" + personal["id"] + "/xlsx").status_code == 404
    assert b.get(scoped).status_code == 404
    ok(b.post("/api/ops/" + old + "/return", files=sample_photo()))


def test_notice_permissions(ops, monkeypatch):
    from app import notices
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives import serialization as s
    import base64, requests

    a, m, b, c, one, two, p, q = ops
    key = ec.generate_private_key(ec.SECP256R1())
    encode = lambda x: base64.urlsafe_b64encode(x).decode().rstrip("=")
    monkeypatch.setenv(
        "IMT_WEB_PUSH_KEY",
        encode(
            key.private_bytes(s.Encoding.DER, s.PrivateFormat.PKCS8, s.NoEncryption())
        ),
    )
    private = ec.generate_private_key(ec.SECP256R1())
    body = dict(
        endpoint="https://fcm.googleapis.com/test-only",
        p256dh=encode(
            private.public_key().public_bytes(
                s.Encoding.X962, s.PublicFormat.UncompressedPoint
            )
        ),
        auth=encode(secrets.token_bytes(16)),
    )
    assert (
        b.post(
            "/api/notices/enable",
            json={**body, "endpoint": "https://example.org/not-supported"},
        ).status_code
        == 422
    )
    ok(b.post("/api/notices/enable", json=body))
    assert (
        ok(b.get("/api/notices"))["linked"] and not ok(c.get("/api/notices"))["linked"]
    )
    assert len(ok(b.get("/api/notices"))["publicKey"]) == 87
    sent = []

    def fake(self, url, **kwargs):
        sent.append(kwargs["data"])
        result = requests.Response()
        result._content = b""
        result.status_code = 201
        return result

    monkeypatch.setattr(requests.Session, "post", fake)
    ok(b.post("/api/notices/test", json={}))
    assert len(sent) == 1 and b"IMT Management" not in sent[0]
    with app.state.db.tx(True) as t:
        notices.notify(t, p, "assignment")
    notices.dispatch(app.state.db)
    assert len(sent) >= 2
    ok(b.post("/api/notices/seen", json={}))
    assert all(x["seen"] for x in ok(b.get("/api/notices"))["rows"])
    ok(b.post("/api/notices/disable", json={}))
    assert not ok(b.get("/api/notices"))["linked"]


def test_journal_2000(ops):
    a, m, b, c, one, two, p, q = ops
    assert b.get("/api/journal?demo=true").status_code == 403
    assert b.get("/api/journal/teams").status_code == 403
    assert (
        b.post("/api/journal/teams", json={"actors": [p], "team": "A"}).status_code
        == 403
    )

    def demo(**args):
        return ok(m.get("/api/journal", params={"demo": True, **args}))

    d = demo()
    assert d["total"] == 2000 and len(d["rows"]) == 25
    assert len({g["pid"] for g in d["groups"]}) == 20
    assert len({g["actor"] for g in d["groups"]}) == 100
    assert demo(team="Tổ 1")["total"] == 400
    assert demo(project="p1")["total"] == 100
    assert demo(actor="nv1")["total"] == 20
    assert demo(project="p1", actor="nv1")["total"] == 5
    assert demo(project="p1", actor="nv21")["total"] == 0
    assert demo(page=80)["rows"][-1]["id"] == "BC-1-1"
    assert demo(q="BC-20-100")["total"] == 1
    assert demo(q="%")["total"] == 0
    assert m.get("/api/journal?start=2027-02-30").status_code == 422
    assert not ok(m.get("/api/journal?actor=nv1"))["total"]
    created = ok(m.get("/api/journal?category=project&project=" + one))["rows"][0]
    assert created["account"] == "super37"
    ok(m.post("/api/journal/teams", json={"actors": [p, q], "team": "Tổ lạnh"}))
    assert (
        len([r for r in ok(m.get("/api/journal/teams")) if r["team"] == "Tổ lạnh"]) == 2
    )
    import time

    with app.state.db.tx(True) as t:
        personal = auth.uid()
        t.run("INSERT INTO folders VALUES(?,?,?,?)", (personal, "Private test", p, 1))
        for fid in [personal, one]:
            doc = auth.uid()
            t.run(
                "INSERT INTO documents VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                (doc, "test", p, "x.xlsx", b"data", "{}", "{}", 1, 0, 0, p),
            )
            t.run("INSERT INTO document_folder VALUES(?,?)", (doc, fid))
            eid = auth.uid()
            t.run(
                "INSERT INTO scan_events VALUES(?,?,?,?,?,?,?,?)",
                (eid, doc, p, int(time.time() * 1000), "sheet", 1, "OK", 1),
            )
            t.run(
                "INSERT INTO scan_reviews VALUES(?,?,?,?,?)",
                (eid, b"test", "{}", None, None),
            )
            if fid == personal:
                secret = eid
    ok(a.post("/api/journal/teams", json={"actors": [p], "team": "Tổ điện"}))
    args = {"actor": p, "category": "scan", "team": "Tổ lạnh"}
    assert len(ok(a.get("/api/journal", params=args))["rows"]) == 2
    match = ok(m.get("/api/journal", params=args))["rows"]
    assert len(match) == 1 and match[0]["id"] == eid
    for path in ["", "/photo"]:
        assert m.get("/api/activity/" + secret + path).status_code == 404
        assert m.get("/api/activity/" + eid + path).status_code == 200
        assert b.get("/api/activity/" + eid + path).status_code == 403


def test_indoor_location(ops, monkeypatch):
    from app import crew, watermark

    a, m, b, c, one, two, p, q = ops
    monkeypatch.setattr(
        crew, "count_people", lambda *args: dict(ai_count=1, ai_note="")
    )
    loc = "Số 12, phố thử nghiệm, Hà Nội"
    ok(m.patch("/api/projects/" + one, json=dict(name="Project A37", location=loc)))
    assert (
        ok(b.get("/api/attendance/roster?with_projects=true&project=" + one))["address"]
        == loc
    )

    def capture(client=b, **params):
        body = dict(
            site="Trạm lạnh",
            action="in",
            project=one,
            indoor=True,
            zone="B2",
            address="Wrong",
        )
        return client.post(
            "/api/attendance/capture", data={**body, **params}, files=sample_photo()
        )

    assert capture(c).status_code == 404
    for values in [
        dict(project=""),
        dict(indoor=False),
        dict(lat=12),
        dict(zone=""),
        dict(reference_age=18),
    ]:
        assert capture(**values).status_code == 422
    r = ok(capture())
    assert r["address"] == loc and r["lat"] is None and r["zone"] == "B2"
    assert r["needs_location_check"] and "Không có định vị" in watermark.lines(r)[-1]
    url = "/api/attendance/" + r["id"]
    assert b.get(url + "/photo?stamp=true").status_code == 200
    assert b.post(url + "/submit", json=dict(ids=[p])).status_code == 422
    ok(b.post(url + "/submit", json=dict(ids=[p], confirm_location=True)))
    assert a.post(url + "/review", json=dict(state="approved")).status_code == 422
    ok(
        a.post(
            url + "/review", json=dict(state="approved", note="Đã kiểm tra với trực ca")
        )
    )
    fix = dict(lat=20.99, lng=105.946, accuracy=8)
    assert capture(**fix, reference_age=901).status_code == 422
    old = ok(capture(**fix, reference_age=150))
    assert old["needs_location_check"] and "tham chiếu" in watermark.lines(old)[-1]
    assert not ok(capture(**fix))["needs_location_check"]
    assert ok(capture(lat=20, lng=105, accuracy=145))["needs_location_check"]


def test_spoken_alarm_only_for_overdue_borrower(ops):
    from app import notices
    from app.fieldwork import now

    _, manager, borrower, other, *_ = ops
    path = "/api/ops/"
    asset = ok(manager.post(path + "assets", json=dict(name="Drill", stock=2, unit="cái")))
    tid = auth.uid()
    ok(borrower.post(
        path + "loan",
        data=dict(asset=asset["id"], qty=1, id=tid, due=now() + 60000, note="Test"),
        files=sample_photo(),
    ))

    def due(client):
        return [r for r in ok(client.get("/api/notices"))["rows"] if r.get("due")]

    notices.dispatch(app.state.db, deadlines=True)
    assert not due(borrower)
    with app.state.db.tx(True) as t:
        t.run("UPDATE tickets SET due=? WHERE id=?", (now() - 1000, tid))
    notices.dispatch(app.state.db, deadlines=True)
    notices.dispatch(app.state.db, deadlines=True)
    rows = due(borrower)
    assert len(rows) == 1 and rows[0]["tab"] == "stock"
    assert "Trả đồ về kho" in rows[0]["body"]
    assert not due(other) and not due(manager)
    ok(borrower.post(path + tid + "/return", files=sample_photo()))
    assert not ok(borrower.get(path + "reminders"))


def test_role_revocation(ops):
    a, m, b, c, one, two, p, q = ops
    ok(a.patch("/api/people/" + p, json=dict(role="manager")))
    assert b.get("/api/home").status_code == 401
    pid = ok(m.get("/api/session"))["user"]["id"]
    ok(a.patch("/api/people/" + pid, json=dict(role="member")))
    assert m.get("/api/attendance").status_code == 401
    ok(a.patch("/api/people/" + p, json=dict(role="member")))


def test_vault_configuration(monkeypatch):
    from app.vault import read, seal
    from fastapi import HTTPException

    monkeypatch.setenv("IMT_OPS_KEY_V1", secrets.token_hex(32))
    first = seal("stock:test", {"name": "sample"})
    assert read("stock:test", first) == {"name": "sample"}
    assert first != seal("stock:test", {"name": "sample"})
    with pytest.raises(HTTPException):
        read("stock:different", first)
    monkeypatch.delenv("IMT_OPS_KEY_V1")
    with pytest.raises(HTTPException):
        seal("stock:test", {})
