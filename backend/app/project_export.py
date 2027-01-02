"""Render the exact same saved report to spreadsheets and paginated PDF."""

import io
from datetime import datetime

from .fieldwork import local

KINDS = {
    "expense": "Chi mua vật tư",
    "income": "Thu tiền",
    "advance": "Tạm ứng",
    "refund": "Hoàn ứng",
}
STATES = {
    "pending": "Chờ duyệt",
    "accepted": "Đã duyệt",
    "rejected": "Từ chối",
    "out": "Đang mượn",
    "returning": "Chờ nhận lại",
    "returned": "Đã trả",
}


def sections(report):
    p = report["project"]
    t = report["totals"]
    start, end = report["start"], report["end"]
    day = lambda s: datetime.strptime(s, "%Y-%m-%d").strftime("%d/%m/%Y")
    period = (
        (day(start) if start else "Đầu dự án")
        + " – "
        + (day(end) if end else local(report["created"]))
    )
    summary = [
        ["Phạm vi", "Cá nhân" if report["personal"] else "Toàn dự án"],
        ["Người lập", report["author"]],
        ["Kỳ báo cáo", period],
        ["Địa điểm", p["location"] or "—"],
        ["Đã thu", t["income"]],
        ["Đã chi", t["expense"]],
        ["Thu trừ chi", t["income"] - t["expense"]],
        ["Đã tạm ứng", t["advance"]],
        ["Đã hoàn ứng", t["refund"]],
        ["Ứng trừ chi và hoàn", t["advance"] - t["expense"] - t["refund"]],
        ["Chờ duyệt", str(t["pending"]) + " phiếu tài chính"],
        [
            "Chưa nhập lại kho",
            f"{t['borrowed']} phiếu, gồm {t['overdue']} quá hạn và {t['waiting']} chờ nhận lại",
        ],
        ["Đã trả", str(t["returned"]) + " phiếu mượn trong kỳ"],
    ]
    if p.get("budget"):
        summary.append(["Ngân sách cả dự án", p["budget"]])
    summary.extend(
        [
            [
                "Cách tính",
                "Lọc theo ngày lập phiếu, giờ Việt Nam. Tổng tiền chỉ tính phiếu đã duyệt tại lúc lập báo cáo. Không cộng tạm ứng vào chi phí.",
            ],
            [
                "Phạm vi kho",
                "Gồm phiếu mượn trong kỳ và mọi phiếu chưa nhập lại kho tại lúc lập báo cáo, kể cả ngoài kỳ.",
            ],
        ]
    )
    for i in range(0, len(report["note"]), 250):
        summary.append(
            ["Ghi chú" if not i else "Tiếp theo", report["note"][i : i + 250]]
        )
    money, lines, loans = [], [], []
    for r in report["items"]:
        ref = r["id"][-8:].upper()
        state = STATES[r["state"]]
        created = local(r["created"])
        if r["kind"] == "loan":
            if r["state"] == "out" and r["due"] < report["created"]:
                state = "Quá hạn"
            loans.append(
                [
                    created,
                    r["author"],
                    r["name"],
                    str(r["qty"]) + " " + r["unit"],
                    r["note"],
                    local(r["due"]),
                    state,
                    local(r["reviewed"]) if r["state"] == "returned" else "—",
                    r["reviewer"] or "—",
                ]
            )
        else:
            kind = KINDS[r["kind"]]
            money.append(
                [
                    ref,
                    created,
                    r["author"],
                    kind,
                    r["note"],
                    r["amount"],
                    state,
                    r["reviewer"] or "—",
                ]
            )
            for item in r["items"]:
                lines.append(
                    [
                        ref,
                        kind,
                        item["name"],
                        item["qty"],
                        item["price"],
                        item["qty"] * item["price"],
                        state,
                    ]
                )
    return [
        ("Tổng quan", ["Hạng mục", "Thông tin và số tiền (đồng)"], [27, 83], summary),
        (
            "Thu chi",
            [
                "Mã",
                "Ngày lập",
                "Người lập",
                "Loại",
                "Diễn giải",
                "Số tiền",
                "Trạng thái",
                "Người duyệt",
            ],
            [14, 21, 23, 19, 42, 22, 16, 22],
            money,
        ),
        (
            "Chi tiết",
            [
                "Mã phiếu",
                "Loại",
                "Vật tư / nội dung",
                "SL",
                "Đơn giá",
                "Thành tiền",
                "Trạng thái",
            ],
            [15, 18, 47, 10, 21, 22, 17],
            lines,
        ),
        (
            "Mượn trả",
            [
                "Ngày mượn",
                "Người mượn",
                "Vật dụng",
                "SL",
                "Mục đích",
                "Hạn trả",
                "Trạng thái",
                "Ngày nhận lại",
                "Người duyệt",
            ],
            [20, 19, 25, 11, 31, 20, 17, 20, 18],
            loans,
        ),
    ]


def spreadsheet(report):
    import math

    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    wb.remove(wb.active)
    for title, cols, widths, rows in sections(report):
        sheet = wb.create_sheet(title)
        sheet.sheet_view.showGridLines = False
        sheet.freeze_panes = "A5"
        sheet.sheet_properties.pageSetUpPr.fitToPage = True
        sheet.page_setup.orientation = "landscape"
        sheet.page_setup.paperSize = sheet.PAPERSIZE_A4
        sheet.page_setup.fitToWidth = 1
        sheet.page_setup.fitToHeight = 0
        sheet.print_title_rows = "1:4"
        for j, width in enumerate(widths, 1):
            sheet.column_dimensions[get_column_letter(j)].width = width

        def put(i, j, value, fill, color, bold=False, size=11):
            c = sheet.cell(i, j, value)
            if isinstance(value, str):
                c.data_type = "s"
            elif isinstance(value, int):
                c.number_format = "#,##0;[Red](#,##0);0"
            c.fill = PatternFill("solid", fgColor=fill)
            c.alignment = Alignment(vertical="center", wrap_text=True, indent=1)
            c.font = Font(name="Calibri", size=size, bold=bold, color=color)

        for i, value in enumerate(
            [
                "IMT MANAGEMENT   /   " + title.upper(),
                report["project"]["name"],
                local(report["created"])
                + "   •   "
                + report["author"]
                + "   •   Đơn vị tiền tệ VND",
            ],
            1,
        ):
            sheet.merge_cells(
                start_row=i, start_column=1, end_row=i, end_column=len(cols)
            )
            put(
                i,
                1,
                value,
                "122D6C" if i < 3 else "E6EFFF",
                "FFFFFF" if i < 3 else "274479",
                True,
                15 if i == 2 else 11,
            )
            sheet.row_dimensions[i].height = 42 if i == 2 else 26
        for j, v in enumerate(cols, 1):
            put(4, j, v, "1B57B9", "FFFFFF", True)
        sheet.row_dimensions[4].height = 32
        for i, row in enumerate(rows, 5):
            h = 1
            for j, (v, w) in enumerate(zip(row, widths), 1):
                put(
                    i,
                    j,
                    v,
                    "F0F5FE" if i % 2 else "FFFFFF",
                    "162E56",
                    j == 1 or isinstance(v, int),
                )
                h = max(
                    h,
                    sum(
                        max(1, math.ceil(len(x) / (w * 0.83)))
                        for x in str(v).splitlines()
                    ),
                )
            sheet.row_dimensions[i].height = min(400, 14 + 16 * h)
        if title != "Tổng quan" and rows:
            sheet.auto_filter.ref = f"A4:{get_column_letter(len(cols))}{4 + len(rows)}"
        if not rows:
            put(5, 1, "Không có phiếu", "FFFFFF", "536680")
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def pdf(report):
    from xml.sax.saxutils import escape

    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.platypus import (
        LongTable,
        PageBreak,
        Paragraph,
        SimpleDocTemplate,
        Spacer,
        TableStyle,
    )

    from . import pdf_forms  # registers the bundled Vietnamese typeface

    del pdf_forms
    out = io.BytesIO()
    w, h = landscape(A4)
    doc = SimpleDocTemplate(
        out,
        pagesize=(w, h),
        leftMargin=34,
        rightMargin=34,
        topMargin=55,
        bottomMargin=39,
        title="Báo cáo dự án IMT",
    )

    def frame(c, _):
        c.setFillColor(colors.HexColor("#112D6B"))
        c.rect(0, h - 37, w, 37, fill=1, stroke=0)
        c.setFillColor(colors.white)
        c.setFont("DatIMT", 11)
        c.drawString(36, h - 24, "IMT MANAGEMENT     /     BÁO CÁO DỰ ÁN")
        c.drawRightString(w - 36, h - 24, local(report["created"]) + "   •   VND")
        c.setFillColor(colors.HexColor("#526385"))
        c.setFont("DatIMT", 9)
        c.drawString(
            36,
            20,
            "Nội bộ   •   " + ("Cá nhân" if report["personal"] else "Toàn dự án"),
        )
        c.drawRightString(w - 36, 20, "Trang " + str(c.getPageNumber()))

    def para(v, size=9, color="#13305F"):
        numeric = isinstance(v, int)
        label = f"{v:,}".replace(",", ".") if numeric else str(v)
        return Paragraph(
            escape(label).replace("\n", "<br/>"),
            ParagraphStyle(
                "IMT",
                fontName="DatIMT",
                fontSize=size,
                leading=size * 1.35,
                textColor=colors.HexColor(color),
                alignment=2 if numeric else 0,
            ),
        )

    story = []
    for title, cols, widths, rows in sections(report):
        if story:
            story.append(PageBreak())
        story.extend(
            [
                para(title.upper(), 10, "#1461CE"),
                Spacer(1, 5),
                para(report["project"]["name"], 16),
                Spacer(1, 14),
            ]
        )
        if not rows:
            story.append(para("Không có phiếu trong kỳ.", 11))
            continue
        grid = [[para(v, 9, "#FFFFFF") for v in cols]] + [
            [para(v) for v in row] for row in rows
        ]
        table = LongTable(
            grid,
            colWidths=[(doc.width - 12) * n / sum(widths) for n in widths],
            repeatRows=1,
            splitInRow=1,
        )
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2057AA")),
                    (
                        "ROWBACKGROUNDS",
                        (0, 1),
                        (-1, -1),
                        [colors.HexColor("#F1F6FF"), colors.white],
                    ),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(table)
    doc.build(story, onFirstPage=frame, onLaterPages=frame)
    return out.getvalue()


def generate(report, fmt):
    return pdf(report) if fmt == "pdf" else spreadsheet(report)
