import pytest
from app import matching
from fastapi import HTTPException


def sheet():
    return dict(
        path="xl/worksheets/sheet1.xml",
        name="Kiểm tra",
        fixed={
            "A1": "STT",
            "B1": "Tầng",
            "C1": "Nhiệt độ cấp sau (°C)",
            "D1": "Tên thiết bị",
            "E1": "Nhiệt độ cấp trước (°C)",
            "F1": "Dòng điện (A)",
            "A2": "1",
            "A3": "2",
        },
        fields=[c + str(n) for n in (2, 3) for c in "BCDEF"],
        rows=3,
        cols=6,
        spans={},
        hints={},
    )


def record(*items, device="X-01", n=1):
    return dict(
        rows=[
            dict(
                record=n,
                identity=device,
                fields=[
                    dict(source=src, target=t, value=v, certain=True)
                    for src, t, v in (("Mã thiết bị", "B", device), *items)
                ],
            )
        ]
    )


def scan(monkeypatch, first, second=None, existing=None, template=None):
    responses = iter((first, second or first))

    def read(*args):
        r = next(responses)
        if isinstance(r, Exception):
            raise r
        return r

    monkeypatch.setattr(matching, "read", read)
    return matching.match(template or sheet(), {}, b"", "t.jpg", 0, "", False, existing)


def test_column_order_independent(monkeypatch):
    r = scan(
        monkeypatch,
        record(
            ("Nhiệt độ cấp trước (°C)", "C", "21,5"),
            ("Nhiệt độ cấp sau (°C)", "E", "12,1"),
            ("Tầng", "B", "4"),
            ("Dòng điện (A)", "F", "0,50"),
        ),
    )
    assert {x["key"]: x["value"] for x in r["cells"]} == {
        "D2": "X-01",
        "B2": "4",
        "C2": "12,1",
        "E2": "21,5",
        "F2": "0,50",
    }
    assert all(x["confidence"] == "high" for x in r["cells"])


@pytest.mark.parametrize(
    "problem",
    [
        ("Nhiệt độ cấp (°C)", "C", "16"),
        ("Dòng điện (mA)", "F", "500"),
        ("Dòng điện (A)", "F", "1,2,3"),
        ("Điện áp (V)", "F", "220"),
    ],
)
def test_wrong_units_and_ambiguous_fields(monkeypatch, problem):
    r = scan(monkeypatch, record(problem))
    assert r["unmatched"] and len(r["cells"]) == 1 and problem[1] + "2" in r["missing"]


def test_disagreement(monkeypatch):
    r = scan(
        monkeypatch,
        record(("Dòng điện (A)", "F", "0,51")),
        record(("Dòng điện (A)", "F", "0,57")),
    )
    assert (
        r["cells"][1]["alternative"] == "0,57" and r["cells"][1]["confidence"] == "low"
    )


def test_second_read_failure(monkeypatch):
    r = scan(monkeypatch, record(), HTTPException(429))
    assert all(x["confidence"] == "low" for x in r["cells"])


def test_device_join(monkeypatch):
    r = scan(
        monkeypatch, record(("Tầng", "B", "3")), existing={"D2": "X-02", "D3": "X-01"}
    )
    assert {x["key"] for x in r["cells"]} == {"B3", "D3"}
    r = scan(monkeypatch, record(("Tầng", "B", "3")), existing={"D2": "OTHER"})
    assert all(x["confidence"] == "low" for x in r["cells"])


@pytest.mark.parametrize("path", ["pdf", "word/document.xml"])
def test_named_fields(monkeypatch, path):
    t = dict(
        name="K",
        path=path,
        fixed={},
        fields=["X1", "X2", "X3"],
        hints={"X1": "Tầng", "X2": "Dòng điện (A)", "X3": "Chữ ký"},
    )
    inp = dict(
        rows=[
            dict(
                record=0,
                identity="",
                fields=[
                    dict(
                        source="Dòng điện (A)", value="0,01", target="X1", certain=True
                    ),
                    dict(source="Chữ ký", value="abc", target="X3", certain=True),
                ],
            )
        ]
    )
    r = scan(monkeypatch, inp, template=t)
    assert [x["key"] for x in r["cells"]] == ["X2"]
    assert r["missing"] == ["X1"] and r["unmatched"]


def test_merged_header(monkeypatch):
    s = sheet()
    s.update(
        spans={"A1": [2, 1], "B1": [2, 1], "D1": [2, 1], "F1": [2, 1]},
        fields=[c + str(n) for n in [3, 4] for c in "BCDEF"],
        rows=4,
    )
    s["fixed"].update(
        C1="SAU BẢO TRÌ",
        C2="Nhiệt độ cấp (°C)",
        E1="TRƯỚC BẢO TRÌ",
        E2="Nhiệt độ cấp (°C)",
    )
    del s["fixed"]["A2"]
    s["fixed"].update(A3="1", A4="2")
    result = scan(
        monkeypatch, record(("Nhiệt độ cấp trước (°C)", "C", "22,9")), template=s
    )
    assert {x["key"] for x in result["cells"]} == {"D3", "E3"}


def test_two_temperatures(monkeypatch):
    result = scan(monkeypatch, record(("Nhiệt độ hồi trước (°C)", "E", "22,9")))
    assert result["cells"][1]["confidence"] == "low"


def test_no_stt_and_alias(monkeypatch):
    s = sheet()
    for i in range(1, 4):
        s["fixed"].pop("A" + str(i))
    r = scan(monkeypatch, record(("Cường độ dòng điện (A)", "C", "0,50")), template=s)
    assert any(x["key"] == "F2" and x["value"] == "0,50" for x in r["cells"])


def test_column_alignment():
    from app.column_reader import unpack

    response = dict(
        identities=["A", "B", "C"],
        columns=[
            dict(
                group="Sau",
                source="Dòng điện (A)",
                values=["1", "", "3"],
                target="F",
                uncertain=[3],
            )
        ],
    )
    rows = unpack(response)["rows"]
    assert rows[2]["fields"] == [] and rows[3]["fields"][0]["certain"] is False
    response["columns"][0]["values"].pop()
    with pytest.raises(HTTPException):
        unpack(response)


def test_closeup_disagreement(monkeypatch):
    one = record(("Dòng điện (A)", "F", "0,5"))
    monkeypatch.setattr(matching, "read", lambda *args: one)
    monkeypatch.setattr(
        matching.detail_reader,
        "inspect",
        lambda *args: record(("Dòng điện (A)", "F", "0,6")),
    )
    cell = matching.match(sheet(), {}, b"", "a.jpg", 0, "", deep=True)["cells"][1]
    assert (
        cell["value"] == "0,5"
        and cell["options"] == ["0,6"]
        and cell["confidence"] == "low"
    )
