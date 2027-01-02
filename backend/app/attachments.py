"""Attach a fault appendix to a filled export. The uploaded template stays immutable."""

import io
import textwrap

from PIL import Image

from .fieldwork import local


def entries(t, did):
    return t.all(
        """SELECT f.id,f.machine,f.line_no,f.sheet_name,f.created,f.note,p.name AS author
        FROM fault_reports f JOIN people p ON p.id=f.actor WHERE f.doc=? ORDER BY f.created""",
        (did,),
    )


def thumbnail(db, did, item):
    with db.tx() as t:
        data = t.one(
            "SELECT photo FROM fault_reports WHERE id=? AND doc=?", (item["id"], did)
        )
    with Image.open(io.BytesIO(data["photo"])) as image:
        image.thumbnail((800, 640))
        out = io.BytesIO()
        image.save(out, "JPEG", quality=83)
        out.seek(0)
        return out, image.size


def line(f):
    return f["sheet_name"] + (f" · Dòng {f['line_no']}" if f["line_no"] else "")


def attach(data, ext, db, did, items):
    if not items:
        return data
    target = io.BytesIO()
    if ext == "xlsx":
        from openpyxl import load_workbook
        from openpyxl.drawing.image import Image as Picture
        from openpyxl.styles import Alignment, Font, PatternFill

        book = load_workbook(io.BytesIO(data))
        sheet = book.create_sheet("Ảnh lỗi máy")
        sheet.freeze_panes = "A2"
        sheet.sheet_view.showGridLines = False
        sheet.sheet_properties.pageSetUpPr.fitToPage = True
        sheet.page_setup.orientation = "landscape"
        sheet.page_setup.fitToWidth = 1
        sheet.page_setup.fitToHeight = 0
        for c, w in zip("ABCDEF", [21, 22, 25, 22, 52, 42]):
            sheet.column_dimensions[c].width = w

        def write(row, values):
            sheet.row_dimensions[row].height = 32 if row == 1 else 205
            for j, value in enumerate(values, 1):
                cell = sheet.cell(row, j)
                cell.value = str(value)
                cell.data_type = "s"
                cell.fill = PatternFill(
                    "solid",
                    fgColor="243970"
                    if row == 1
                    else ("EDF3FB" if row % 2 == 0 else "FFFFFF"),
                )
                cell.font = Font(
                    name="Calibri",
                    size=11,
                    bold=row == 1 or j == 1,
                    color="FFFFFF" if row == 1 else "172952",
                )
                cell.alignment = Alignment(vertical="center", wrap_text=True, indent=1)

        write(
            1,
            [
                "Máy",
                "Vị trí trong biên bản",
                "Người gửi",
                "Giờ Việt Nam",
                "Mô tả lỗi",
                "Ảnh hiện trường",
            ],
        )
        for i, f in enumerate(items, 2):
            write(
                i,
                [
                    f["machine"],
                    line(f),
                    f["author"],
                    local(f["created"]),
                    f["note"],
                    "",
                ],
            )
            buf, (w, h) = thumbnail(db, did, f)
            pic = Picture(buf)
            scale = min(265 / w, 248 / h)
            pic.width = w * scale
            pic.height = h * scale
            sheet.add_image(pic, "F" + str(i))
        book.save(target)
    elif ext == "docx":
        from docx import Document
        from docx.shared import Inches

        book = Document(io.BytesIO(data))
        for f in items:
            book.add_page_break()
            book.add_heading("Lỗi máy · " + f["machine"], 1)
            book.add_paragraph(
                line(f) + "\n" + local(f["created"]) + " · " + f["author"]
            )
            book.add_paragraph(f["note"])
            buf, (w, h) = thumbnail(db, did, f)
            book.add_picture(buf, width=Inches(min(5.3, 3.9 * w / h)))
        book.save(target)
    else:
        from pypdf import PdfReader, PdfWriter
        from reportlab.lib.utils import ImageReader
        from reportlab.pdfgen.canvas import Canvas

        appendix = io.BytesIO()
        page = Canvas(appendix, pagesize=(595, 842))
        for f in items:
            page.setFillColorRGB(0.12, 0.20, 0.42)
            page.setFont("DatIMT", 16)
            page.drawString(36, 798, "PHỤ LỤC  /  ẢNH LỖI MÁY")
            page.setFont("DatIMT", 10)
            y = 762
            for val in [
                f["machine"],
                line(f),
                local(f["created"]) + " · " + f["author"],
                f["note"],
            ]:
                for part in textwrap.wrap(val, width=50):
                    page.drawString(36, y, part)
                    y -= 15
                y -= 6
            buf, _ = thumbnail(db, did, f)
            page.drawImage(
                ImageReader(buf),
                36,
                35,
                523,
                max(110, y - 60),
                preserveAspectRatio=True,
            )
            page.showPage()
        page.save()
        writer = PdfWriter()
        writer.append(PdfReader(io.BytesIO(data)))
        writer.append(PdfReader(appendix))
        writer.write(target)
    return target.getvalue()
