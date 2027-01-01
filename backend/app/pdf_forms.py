"""Geometry uses thousandths of displayed page width/height, from top-left."""

import io
import re
from threading import Lock

import pypdfium2 as pdfium
from fastapi import HTTPException
from pypdf import PdfReader, PdfWriter
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

from .forms import ROOT, fail

pdfmetrics.registerFont(TTFont("DatIMT", str(ROOT / "fonts" / "DatIMT.ttf")))
lock = Lock()


def read_pdf(data):
    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted or not 1 <= len(reader.pages) <= 20:
        fail("PDF cần mở được không cần mật khẩu và có tối đa 20 trang.")
    root = reader.root_object
    if any(k in root for k in ("/AA", "/OpenAction")) or re.search(
        rb"/(JavaScript|JS|EmbeddedFile|RichMedia|Launch|XFA)\b", data
    ):
        fail("Mẫu có nội dung động. Hãy in lại thành PDF phẳng.")
    return reader


def inspect_pdf(data):
    try:
        result = []
        for i, p in enumerate(read_pdf(data).pages):
            w, h = map(float, (p.cropbox.width, p.cropbox.height))
            if min(w, h) < 30 or max(w, h) > 4000:
                fail("Kích thước trang PDF không được hỗ trợ.")
            x0, y0 = float(p.cropbox.left), float(p.cropbox.bottom)
            boxes, hints = {}, {}
            for a in p.get("/Annots", []) if not p.rotation else []:
                obj = a.get_object()
                parent = obj["/Parent"] if "/Parent" in obj else obj
                if (
                    obj.get("/Subtype") != "/Widget"
                    or parent.get("/FT") != "/Tx"
                    or parent.get("/V")
                ):
                    continue
                x, y, X, Y = map(float, obj["/Rect"])
                key = "F" + str(len(boxes) + 1)
                boxes[key] = [
                    round((x - x0) / w * 1000),
                    round((h - Y + y0) / h * 1000),
                    round((X - x) / w * 1000),
                    round((Y - y) / h * 1000),
                ]
                hints[key] = str(parent.get("/TU") or parent.get("/T") or key)[:100]
            result.append(
                dict(
                    name=f"Trang {i + 1}",
                    path="pdf",
                    fields=list(hints),
                    hints=hints,
                    boxes=boxes,
                    rows=0,
                    cols=0,
                    fixed={},
                    spans={},
                    skip=[],
                    formulas=[],
                )
            )
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(422, "Không đọc được PDF. Hãy kiểm tra lại tệp.") from e


def preview(data, i):
    with lock, pdfium.PdfDocument(data) as pdf:
        if i < 0 or i >= len(pdf):
            fail("Sai số trang PDF.")
        page = pdf[i]
        bmp = page.render(scale=1750 / max(page.get_size()), draw_annots=True)
        out = io.BytesIO()
        bmp.to_pil().convert("RGB").save(out, format="JPEG", quality=88)
        return out.getvalue()


def wrapped(val, width, height):
    for size in range(12, 4, -1):
        lines = []
        for text in val.splitlines():
            line = ""
            for char in text:
                if pdfmetrics.stringWidth(line + char, "DatIMT", size) > width:
                    if not line:
                        break
                    lines.append(line)
                    line = ""
                line += char
            lines.append(line)
        if len(lines) * size * 1.1 <= height and all(
            pdfmetrics.stringWidth(c, "DatIMT", size) <= width for c in val
        ):
            return size, lines
    return 0, []


def render_pdf(data, layout, entries):
    writer = PdfWriter()
    for idx, source in enumerate(read_pdf(data).pages):
        page = writer.add_page(source)
        sheet = layout[idx]
        vals = entries.get(str(idx), {})
        if page.rotation:
            page.transfer_rotation_to_content()
        w, h = float(page.cropbox.width), float(page.cropbox.height)
        # Output is a printable, flattened copy. Do not let a widget cover the text.
        if "/Annots" in page:
            annots = page["/Annots"]
            for item in list(annots):
                widget = item.get_object()
                target = widget["/Parent"] if "/Parent" in widget else widget
                if (
                    widget.get("/Subtype") == "/Widget"
                    and target.get("/FT") == "/Tx"
                    and not target.get("/V")
                ):
                    annots.remove(item)
        if vals:
            overlay = io.BytesIO()
            cv = canvas.Canvas(overlay, pagesize=(w, h))
            for k, val in vals.items():
                x, y, bw, bh = sheet["boxes"][k]
                x, y, bw, bh = (
                    x * w / 1000,
                    h - y * h / 1000,
                    bw * w / 1000,
                    bh * h / 1000,
                )
                size, lines = wrapped(val, bw - 2, bh)
                if not size:
                    fail(
                        f"Trang {idx + 1}, ô {k} quá nhỏ. Hãy rút ngắn nội dung hoặc tăng kích thước ô."
                    )
                cv.setFont("DatIMT", size)
                cv.setFillColorRGB(0.02, 0.15, 0.33)
                for n, line in enumerate(lines):
                    cv.drawString(
                        x + 1,
                        y
                        - (bh - len(lines) * size * 1.1) / 2
                        - (n + 0.92) * size * 1.1,
                        line,
                    )
            cv.save()
            page.merge_translated_page(
                PdfReader(overlay).pages[0],
                float(page.cropbox.left),
                float(page.cropbox.bottom),
                expand=False,
            )
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()
