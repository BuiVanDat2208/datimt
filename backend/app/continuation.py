"""Append approved readings to a repeating Excel table, keeping the template immutable."""

import io
import re
import zipfile
from copy import deepcopy

from lxml import etree as ET
from openpyxl.formula.translate import Translator

from .forms import X, checked, fail, inspect_form, xml


def row(k):
    return int(re.search(r"\d+$", k)[0])


def at(k, n):
    return re.sub(r"\d+$", str(n), k)


def header_without_numbering(s):
    """Recognize a single contiguous header above two identical blank rows."""
    by_row = {}
    for key, title in s["fixed"].items():
        if not title.strip() or title == "ƒx" or title.strip().isdigit():
            continue
        if s["spans"].get(key, [1, 1])[1] != 1:
            continue
        by_row.setdefault(row(key), set()).add(re.sub(r"\d+$", "", key))
    fields = set(s["fields"])
    candidates = [
        n
        for n, cols in by_row.items()
        if len(cols) >= 3
        and all(c + str(r) in fields for c in cols for r in (n + 1, n + 2))
    ]
    return candidates[0] if len(candidates) == 1 else None


def table(s, values):
    if not s["path"].startswith("xl/"):
        return None
    f = s["fixed"]
    if "VRV/VRF" in f.get("A1", "") and f.get("L6") == "Dòng điện (A)":
        start = 8
    elif f.get("A3") == "Ngày" and f.get("D3") == "Nội dung / Thông số chính":
        start = 4
    else:
        head = next(
            (
                row(k)
                for k, v in f.items()
                if re.fullmatch(r"A\d+", k)
                and v.strip().upper() in {"STT", "SỐ TT", "TT"}
            ),
            None,
        )
        if head:
            start = head + s["spans"].get(f"A{head}", [1, 1])[0]
        else:
            head = header_without_numbering(s)
            if not head:
                return None
            start = head + 1
    fields = set(s["fields"])
    columns = [re.sub(r"\d+$", "", k) for k in s["fields"] if row(k) == start]
    if len(columns) < 2:
        return None
    end = start - 1
    while end < s["rows"] and all(c + str(end + 1) in fields for c in columns):
        end += 1
    if end < start + 1:
        return None
    if any(r > 1 and start <= row(k) <= end for k, (r, c) in s["spans"].items()):
        return None
    last = max(
        [start - 1]
        + [row(k) for k, v in values.items() if v and start <= row(k) <= end]
    )
    return dict(
        start=start,
        end=end,
        next=last + 1,
        columns=columns,
        numbered=f.get("A" + str(start)) == "1"
        or f.get("A" + str(start - 1)) == "STT"
        or any(
            f.get(f"A{n}", "").strip().upper() in {"STT", "SỐ TT", "TT"}
            and n + s["spans"].get(f"A{n}", [1, 1])[0] == start
            for n in range(1, start)
        ),
    )


def shift(k, end, n):
    return at(k, row(k) + n) if row(k) > end else k


def grow_xml(tree, end, n, start, warehouse):
    data = tree.find(X + "sheetData")
    src = None
    for node in list(data):
        r = int(node.get("r"))
        if r == end:
            src = node
        if r <= end:
            continue
        node.set("r", str(r + n))
        for cell in node.findall(X + "c"):
            cell.set("r", shift(cell.get("r"), end, n))
            fx = cell.find(X + "f")
            if fx is not None:
                if not warehouse or not re.fullmatch(
                    r"SUM\(([DF])8:(?:\1)" + str(end) + r"\)", fx.text or ""
                ):
                    fail(
                        "Không thể tự mở rộng công thức cuối bảng. Hãy dùng mẫu có thêm dòng."
                    )
                fx.text = fx.text[: -len(str(end)) - 1] + str(end + n) + ")"
    if src is None:
        src = ET.SubElement(data, X + "row", r=str(end))
        ET.SubElement(src, X + "c", r="A" + str(end))
    for i in range(1, n + 1):
        clone = deepcopy(src)
        clone.set("r", str(end + i))
        for cell in clone.findall(X + "c"):
            k = cell.get("r")
            dest = at(k, end + i)
            cell.set("r", dest)
            fx = cell.find(X + "f")
            if fx is not None:
                if not warehouse:
                    fail("Không thể tự sao chép công thức của mẫu này.")
                fx.text = Translator("=" + fx.text, origin=k).translate_formula(dest)[
                    1:
                ]
                if cell.find(X + "v") is not None:
                    cell.remove(cell.find(X + "v"))
            elif (
                k == "A" + str(end)
                and cell.findtext(X + "v") == str(end - start + 1)
                and cell.get("t", "n") == "n"
            ):
                cell.find(X + "v").text = str(end + i - start + 1)
        data.insert(data.index(src) + i, clone)
    merges = tree.find(X + "mergeCells")
    if merges is not None:
        for m in list(merges):
            a, b = m.get("ref").split(":")
            if row(a) == row(b) == end:
                for i in range(1, n + 1):
                    ET.SubElement(
                        merges,
                        X + "mergeCell",
                        ref=at(a, end + i) + ":" + at(b, end + i),
                    )
            elif row(a) > end:
                m.set("ref", shift(a, end, n) + ":" + shift(b, end, n))
        merges.set("count", str(len(merges)))
    for d in tree.iter(X + "dataValidation"):

        def adjust(m):
            k = m[0]
            if row(k) == end and m.start() and m.string[m.start() - 1] == ":":
                return at(k, end + n)
            return shift(k, end, n)

        d.set("sqref", re.sub(r"[A-Z]+\d+", adjust, d.get("sqref", "")))
    dim = tree.find(X + "dimension")
    if dim is not None:
        dim.set(
            "ref",
            re.sub(
                r"[A-Z]+\d+",
                lambda m: at(m[0], row(m[0]) + n) if row(m[0]) >= end else m[0],
                dim.get("ref"),
            ),
        )
    setup = tree.find(X + "pageSetup")
    if setup is not None:
        setup.set("fitToHeight", "0")


def expanded(raw, layout):
    changes = {s["path"]: s["growth"] for s in layout if s.get("growth")}
    if not changes:
        return raw
    buf = io.BytesIO()
    with checked(raw) as arc, zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as out:
        for name in arc.namelist():
            content = arc.read(name)
            if name in changes:
                tree = xml(content)
                grow_xml(tree, **changes[name])
                content = ET.tostring(tree, encoding="UTF-8", xml_declaration=True)
            out.writestr(name, content)
    return buf.getvalue()


def extend(doc, index, area, count):
    s = doc["layout"][index]
    if count <= 0:
        return
    if s["rows"] + count > 600:
        fail("Đã đạt giới hạn 600 hàng. Hãy tạo biên bản mới.")
    warehouse = (
        s["fixed"].get("F7") == "Thành tiền" and s["fixed"].get("D7") == "Số lượng"
    )
    if s["formulas"] and not warehouse:
        fail(
            "Mẫu có công thức riêng. Hãy dùng mẫu có thêm dòng trống để giữ công thức."
        )
    g = s.setdefault(
        "growth", dict(start=area["start"], end=area["end"], n=0, warehouse=warehouse)
    )
    g["n"] += count
    new = inspect_form(expanded(doc["original"], doc["layout"]), doc["filename"])[index]
    new["growth"] = g
    vals = doc["entries"].get(str(index), {})
    doc["entries"][str(index)] = {
        shift(k, area["end"], count): v for k, v in vals.items()
    }
    doc["layout"][index] = new
    newarea = table(new, doc["entries"][str(index)])
    if not newarea or newarea["end"] != area["end"] + count:
        fail("Không thể nối dòng an toàn cho mẫu này.")


def append(doc, index, values, proposal):
    s = doc["layout"][index]
    current = doc["entries"].get(str(index), {})
    area = table(s, current)
    if not area:
        fail("Trang này chưa có bảng lặp phù hợp.")
    start, end, first = area["start"], area["end"], area["next"]

    def detail(k):
        return start <= row(k) <= end and not (
            area["numbered"] and k.startswith("A") and k[1:].isdigit()
        )

    rows = sorted({row(k) for k, v in values.items() if v.strip() and detail(k)})
    if not rows:
        fail("Chọn ít nhất một dòng có số liệu để nối tiếp.")
    targets = {r: first + i for i, r in enumerate(rows)}
    extend(doc, index, area, first + len(rows) - 1 - end)

    def address(k):
        return at(k, targets[row(k)]) if row(k) in targets else k

    result = {
        address(k): v
        for k, v in values.items()
        if v.strip() and (detail(k) or (row(k) < start and not current.get(k)))
    }
    dest = doc["layout"][index]
    if area["numbered"]:
        for r in targets.values():
            if "A" + str(r) in dest["fields"]:
                result["A" + str(r)] = str(r - start + 1)
    if set(result) - set(dest["fields"]) or any(
        doc["entries"][str(index)].get(k) for k in result
    ):
        fail("Không thể nối mà không ảnh hưởng ô cũ.")
    proposal["cells"] = [
        {**x, "sourceKey": x["key"], "key": address(x["key"])}
        for x in proposal["cells"]
        if row(x["key"]) < start or row(x["key"]) in targets
    ]
    proposal["missing"] = [
        address(k) for k in proposal.get("missing", []) if row(k) in targets
    ]
    proposal["destination"] = [first, first + len(rows) - 1]
    return result
