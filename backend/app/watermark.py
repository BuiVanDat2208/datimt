"""Render a labelled copy on demand, leaving the stored team photo untouched."""

import io
import math
import unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FONT = Path(__file__).resolve().parents[1] / "fonts" / "DatIMT.ttf"
VN = timezone(timedelta(hours=7))


def lines(row):
    instant = datetime.fromtimestamp(row["created"] / 1000, VN)
    month = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()[instant.month - 1]
    clock = instant.strftime(f"%d {month} %Y at %H:%M:%S")
    site = " ".join(unicodedata.normalize("NFC", row["site"]).split())
    coords = "Không có định vị · Nhân viên khai báo"
    if row.get("lat") is not None:
        coords = f"{row['lat']:.6f}, {row['lng']:.6f}   ±{math.ceil(row['accuracy'])} m"
        if row.get("reference_age"):
            coords = f"Điểm tham chiếu trước {row['reference_age']} giây · " + coords
        elif row["accuracy"] > 100:
            coords = "Sai số lớn · " + coords
    address = row.get("address")
    if address:
        address = (
            "Địa chỉ dự án · "
            if row.get("address_source") == "project"
            else "Tự khai · "
        ) + address
    return [
        x
        for x in (
            clock,
            row.get("city"),
            row.get("ward"),
            row.get("country"),
            site,
            address,
            "Khu vực tự khai · " + row["zone"] if row.get("zone") else "",
            coords,
        )
        if x
    ]


def photo_copy(photo, row):
    with Image.open(io.BytesIO(photo)) as source:
        image = source.convert("RGB")
    w, h = image.size
    if w < 640 or h < 360:
        ratio = min(1600 / max(w, h), max(640 / w, 360 / h))
        image = image.resize((max(1, round(w * ratio)), max(1, round(h * ratio))))
        w, h = image.size
    size = max(9, int(min(w * 0.037, h * 0.047)))
    font = ImageFont.truetype(str(FONT), size)
    small = ImageFont.truetype(str(FONT), max(8, round(size * 0.68)))
    labels = lines(row)
    margin = max(5, size // 2)
    rendered = []
    for i, line in enumerate(labels):
        f = small if i == len(labels) - 1 else font
        chunk = ""
        for c in line:
            if chunk and f.getlength(chunk + c) > w - margin * 2:
                rendered.append((chunk, f))
                chunk = ""
            chunk += c
        rendered.append((chunk, f))
    height = sum(round(f.size * 1.37) for _, f in rendered) + 2 * margin
    if height > h * 0.60:
        extended = Image.new("RGB", (w, h + height), (15, 26, 51))
        extended.paste(image)
        image = extended
        h = image.height
    else:
        shade = Image.new("RGBA", (w, height), (0, 0, 0, 0))
        pen = ImageDraw.Draw(shade)
        for y in range(height):
            pen.line(
                (0, y, w, y), fill=(5, 15, 32, int(150 * min(1, y / (size * 1.6))))
            )
        image.paste(shade, (0, h - height), shade)
    draw = ImageDraw.Draw(image)
    y = h - height + margin
    for line, f in rendered:
        draw.text(
            (w - margin, y),
            line,
            anchor="ra",
            fill="white",
            font=f,
            stroke_width=max(1, round(size * 0.036)),
            stroke_fill="#182336",
        )
        y += round(f.size * 1.37)
    out = io.BytesIO()
    image.save(out, "JPEG", quality=91)
    return out.getvalue()
