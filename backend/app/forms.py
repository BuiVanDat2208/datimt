"""Inspect trusted, bounded templates. Patch only approved cells in the original Office ZIP."""

import io
import posixpath
import re
import zipfile
from datetime import datetime
from decimal import Decimal
from pathlib import Path

import openpyxl
from fastapi import HTTPException
from lxml import etree as ET
from openpyxl.cell.cell import MergedCell
from openpyxl.utils import coordinate_to_tuple, get_column_letter
from openpyxl.worksheet.cell_range import CellRange

ROOT = Path(__file__).resolve().parents[1]
TEMPLATES = {
    "acceptance_minutes": "Biên bản nghiệm thu",
    "qc_inspection": "Phiếu kiểm tra chất lượng",
    "warehouse_receipt": "Phiếu nhập / xuất kho",
    "field_log": "Nhật ký công việc",
}
X = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
PLACE = re.compile(r"(\{\{\s*([^{}]{1,90}?)\s*\}\}|[.·_…]{3,})")
SPACE = "{http://www.w3.org/XML/1998/namespace}space"
MAX_R, MAX_C = 600, 60


def fail(message):
    raise HTTPException(422, message)


def xml(raw):
    if b"<!DOCTYPE" in raw.upper():
        fail("Không hỗ trợ tài liệu XML có DTD.")
    return ET.fromstring(
        raw, ET.XMLParser(resolve_entities=False, no_network=True, huge_tree=False)
    )


def checked(data):
    arc = zipfile.ZipFile(io.BytesIO(data))
    names = arc.namelist()
    if (
        len(names) > 1200
        or len(set(names)) != len(names)
        or sum(i.file_size for i in arc.infolist()) > 32 * 1024**2
    ):
        fail("Mẫu quá lớn hoặc có thành phần trùng tên. Hãy rút gọn tệp.")
    for name in names:
        low = name.lower()
        if any(
            x in low
            for x in (
                "vbaproject",
                "externallinks/",
                "activex/",
                "embeddings/",
                "macrosheets/",
                "connections.xml",
                "_xmlsignatures",
            )
        ):
            fail("Hãy bỏ macro, tệp nhúng, chữ ký số và kết nối ngoài khỏi mẫu.")
        if low.endswith(".rels"):
            for rel in xml(arc.read(name)):
                if rel.get("TargetMode", "").lower() == "external" and not rel.get(
                    "Type", ""
                ).endswith("/hyperlink"):
                    fail("Mẫu chứa liên kết dữ liệu bên ngoài.")
    return arc


def book_parts(arc):
    rels = {
        e.get("Id"): e.get("Target", "")
        for e in xml(arc.read("xl/_rels/workbook.xml.rels"))
    }
    book = xml(arc.read("xl/workbook.xml"))
    sheets = []
    for sheet in book.findall(X + "sheets/" + X + "sheet"):
        if sheet.get("state", "visible") != "visible":
            continue
        path = posixpath.normpath(
            posixpath.join("xl", rels[sheet.get(R + "id")])
        ).lstrip("/")
        if path.startswith("xl/worksheets/"):
            sheets.append((sheet.get("name"), path))
    return sheets


def inspect_excel(data, arc):
    parts = book_parts(arc)
    if not 1 <= len(parts) <= 12:
        fail("Cần từ 1 đến 12 trang tính hiển thị.")
    # Bound expansion before openpyxl materializes merged cells, styles and rows.
    for name in arc.namelist():
        if not name.startswith("xl/worksheets/") or not name.endswith(".xml"):
            continue
        tree = xml(arc.read(name))
        merges = tree.findall(".//" + X + "mergeCell")
        if len(merges) > 1500 or len(tree.findall(".//" + X + "c")) > 60000:
            fail("Trang tính quá lớn. Hãy tải riêng phần mẫu cần điền.")
        if (
            sum(
                CellRange(m.get("ref")).size["rows"]
                * CellRange(m.get("ref")).size["columns"]
                for m in merges
            )
            > 60000
        ):
            fail("Vùng gộp ô quá lớn.")
        for formula in tree.iter(X + "f"):
            if re.search(
                r"(?i)(WEBSERVICE|DDE|HYPERLINK|RTD|IMAGE)\s*\(|\|.+!",
                formula.text or "",
            ):
                fail("Hãy gỡ công thức có kết nối ngoài trước khi tải lên.")
    wb = openpyxl.load_workbook(io.BytesIO(data), keep_links=False)
    result = []
    for title, path in parts:
        ws = wb[title]
        if ws.protection.sheet:
            fail("Hãy mở khóa trang tính trước khi dùng làm mẫu.")
        if ws.max_row > MAX_R or ws.max_column > MAX_C:
            fail(
                f"Trang {title} vượt {MAX_R} hàng hoặc {MAX_C} cột. Hãy xóa các hàng, cột dư định dạng."
            )
        rows = max(ws.max_row, 20 if ws.max_row < 6 else ws.max_row)
        cols = max(ws.max_column, 4)
        spans = {
            get_column_letter(m.min_col) + str(m.min_row): [
                m.size["rows"],
                m.size["columns"],
            ]
            for m in ws.merged_cells.ranges
        }
        hidden_rows = {i for i, d in ws.row_dimensions.items() if d.hidden}
        hidden_cols = {
            i
            for d in ws.column_dimensions.values()
            if d.hidden
            for i in range(d.min or 1, (d.max or 1) + 1)
        }
        fixed, blanks, hints, formulas, skip = {}, [], {}, [], []
        for row in ws.iter_rows(max_row=rows, max_col=cols):
            for c in row:
                k = c.coordinate
                if (
                    c.row in hidden_rows
                    or c.column in hidden_cols
                    or isinstance(c, MergedCell)
                ):
                    skip.append(k)
                elif c.data_type == "f":
                    fixed[k] = "ƒx"
                    formulas.append(k)
                elif c.value is None or not str(c.value).strip():
                    blanks.append(k)
                elif match := PLACE.search(str(c.value)):
                    blanks.append(k)
                    hints[k] = match.group(2) or str(c.value)[:150]
                elif isinstance(c.value, datetime):
                    fixed[k] = c.value.strftime("%d/%m/%Y")
                else:
                    fixed[k] = str(c.value)[:500]
        result.append(
            dict(
                name=title,
                path=path,
                rows=rows,
                cols=cols,
                spans=spans,
                skip=skip,
                fields=blanks,
                hints=hints,
                fixed=fixed,
                formulas=formulas,
            )
        )
    if sum(s["rows"] * s["cols"] for s in result) > 40000:
        fail("Tổng số ô quá lớn. Hãy tách mẫu thành các tệp nhỏ hơn.")
    return result


def word_text(node):
    return "".join(t.text or "" for t in node.iter(W + "t"))


def word_targets(tree):
    for i, p in enumerate(tree.iter(W + "p")):
        content = word_text(p)
        for j, m in enumerate(PLACE.finditer(content)):
            yield f"P{i + 1}_{j + 1}", p, m.group(2) or content[:120], j
    for i, tc in enumerate(tree.iter(W + "tc")):
        if (
            not word_text(tc).strip()
            and tc.find(W + "p") is not None
            and tc.find(".//" + W + "drawing") is None
            and tc.find(W + "tbl") is None
        ):
            yield f"T{i + 1}", tc.find(W + "p"), "", None


def inspect_word(arc):
    tree = xml(arc.read("word/document.xml"))
    targets = list(word_targets(tree))
    if len(targets) > 3000:
        fail("Mẫu Word có quá nhiều trường.")
    if not targets:
        fail(
            "Chưa thấy ô trống. Thêm ô bảng trống hoặc {{Tên trường}} vào thân tệp Word."
        )
    hints = {k: h for k, p, h, j in targets}
    context = []
    keys = {p.getparent(): k for k, p, h, j in targets if j is None}
    inline = {}
    for k, p, h, j in targets:
        if j is not None:
            inline.setdefault(p, []).append(k)
    for table_num, table in enumerate(tree.iter(W + "tbl"), 1):
        heads = []
        for rownum, row in enumerate(table.findall(W + "tr"), 1):
            values = []
            for col, tc in enumerate(row.findall(W + "tc")):
                if tc in keys:
                    key = keys[tc]
                    label = next(
                        (v for v in reversed(values) if v and not v.startswith("[")), ""
                    )
                    header = heads[col] if col < len(heads) else ""
                    hints[key] = " · ".join(
                        x
                        for x in (
                            f"Bảng {table_num}, dòng {rownum}",
                            header or label or f"Cột {col + 1}",
                        )
                        if x
                    )
                    values.append("[" + key + "]")
                else:
                    values.append(word_text(tc)[:160])
            if rownum == 1:
                heads = values
            context.append(values)
    for p, keys_here in inline.items():
        context.append([word_text(p)[:180], *keys_here])
    return [
        dict(
            name="Biên bản Word",
            path="word/document.xml",
            fields=list(hints),
            hints=hints,
            context=context,
            rows=0,
            cols=0,
            fixed={},
            spans={},
            skip=[],
            formulas=[],
        )
    ]


def inspect_form(data, filename):
    try:
        with checked(data) as arc:
            if filename.lower().endswith(".xlsx"):
                return inspect_excel(data, arc)
            if filename.lower().endswith(".docx"):
                return inspect_word(arc)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            422,
            "Không đọc được mẫu. Kiểm tra định dạng, mật khẩu hoặc lưu lại tệp bằng Office.",
        ) from exc
    fail("Hãy dùng mẫu Excel .xlsx hoặc Word .docx.")


def set_text(node, text):
    node.text = text
    node.set(SPACE, "preserve")


def fill_word(tree, values):
    mapping = {}
    for key, p, label, j in word_targets(tree):
        if key not in values:
            continue
        if j is None:
            set_text(ET.SubElement(ET.SubElement(p, W + "r"), W + "t"), values[key])
        else:
            mapping.setdefault(p, {})[j] = values[key]
    for p, sub in mapping.items():
        runs = list(p.iter(W + "t"))
        combined = word_text(p)
        ranges = []
        off = 0
        for t in runs:
            ranges.append((off, off + len(t.text or ""), t))
            off = ranges[-1][1]
        for j, m in reversed(list(enumerate(PLACE.finditer(combined)))):
            if j not in sub:
                continue
            for start, end, t in ranges:
                if start >= m.end() or end <= m.start():
                    continue
                val = t.text or ""
                set_text(
                    t,
                    val[: max(0, m.start() - start)]
                    + (sub[j] if start <= m.start() < end else "")
                    + val[m.end() - start :],
                )


def insert_sorted(parent, element, number, index):
    for i, node in enumerate(parent):
        if node.tag != element.tag or index(node) > number:
            parent.insert(i, element)
            return
    parent.append(element)


def fill_sheet(tree, values, original):
    data = tree.find(X + "sheetData")
    rows = {int(r.get("r")): r for r in data.findall(X + "row")}
    coords = {c.get("r"): c for c in data.iter(X + "c")}
    for k, val in values.items():
        r, c = coordinate_to_tuple(k)
        if r not in rows:
            rows[r] = ET.Element(X + "row", r=str(r))
            insert_sorted(data, rows[r], r, lambda v: int(v.get("r")))
        cell = coords.get(k)
        if cell is None:
            cell = ET.Element(X + "c", r=k)
            insert_sorted(
                rows[r], cell, c, lambda v: coordinate_to_tuple(v.get("r"))[1]
            )
        if cell.find(X + "f") is not None:
            fail("Không thể sửa công thức trong mẫu.")
        for el in list(cell):
            if el.tag in {X + "v", X + "is"}:
                cell.remove(el)
        existing = original[k]
        if existing.value and PLACE.search(str(existing.value)):
            val = PLACE.sub(lambda _: val, str(existing.value), count=1)
        # Keep leading zeros, identifiers, long codes and formula-like input as literal strings.
        if (
            existing.number_format != "@"
            and re.fullmatch(r"-?(?:0|[1-9]\d*)(?:[.,]\d+)?", val)
            and len(val) <= 15
        ):
            cell.set("t", "n")
            ET.SubElement(cell, X + "v").text = str(Decimal(val.replace(",", ".")))
        else:
            cell.set("t", "inlineStr")
            set_text(ET.SubElement(ET.SubElement(cell, X + "is"), X + "t"), val)
    dim = tree.find(X + "dimension")
    if dim is not None and coords is not None:
        refs = [coordinate_to_tuple(k) for k in set(coords) | set(values)]
        if refs:
            dim.set(
                "ref",
                "A1:"
                + get_column_letter(max(c for r, c in refs))
                + str(max(r for r, c in refs)),
            )
    # Force Office to refresh calculated values when opening.
    for cell in data.iter(X + "c"):
        if cell.find(X + "f") is not None and cell.find(X + "v") is not None:
            cell.remove(cell.find(X + "v"))


def render(data, layout, entries):
    if not entries:
        return data
    replacements = {}
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(data)) as arc, zipfile.ZipFile(out, "w") as dst:
        word = layout[0]["path"] == "word/document.xml"
        if not word:
            book = openpyxl.load_workbook(io.BytesIO(data), keep_links=False)
            wb = xml(arc.read("xl/workbook.xml"))
            calc = wb.find(X + "calcPr")
            if calc is not None:
                calc.set("fullCalcOnLoad", "1")
                calc.set("calcMode", "auto")
                replacements["xl/workbook.xml"] = wb
        for i, sheet in enumerate(layout):
            vals = entries.get(str(i), {})
            if not vals:
                continue
            if set(vals) - set(sheet["fields"]):
                fail("Vị trí điền không hợp lệ.")
            tree = xml(arc.read(sheet["path"]))
            if word:
                fill_word(tree, vals)
            else:
                fill_sheet(tree, vals, book[sheet["name"]])
            replacements[sheet["path"]] = tree
        for name in arc.namelist():
            data_out = (
                ET.tostring(
                    replacements[name],
                    encoding="UTF-8",
                    xml_declaration=True,
                    standalone=True,
                )
                if name in replacements
                else arc.read(name)
            )
            dst.writestr(name, data_out, compress_type=zipfile.ZIP_DEFLATED)
    return out.getvalue()
