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
