"""Detect the printed reading direction separately from camera EXIF."""

import io
import os
import re
import subprocess
import threading

from PIL import Image, ImageOps

gate = threading.BoundedSemaphore(1)


def preview(raw):
    with Image.open(io.BytesIO(raw)) as source:
        if (
            source.format not in ("JPEG", "WEBP", "PNG")
            or source.width * source.height > 18000000
        ):
            raise ValueError
        img = ImageOps.exif_transpose(source).convert("RGB")
        img.thumbnail((2100, 2100))
        return img


def jpeg(img):
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=86, optimize=True)
    return buf.getvalue()


def detect(raw):
    with gate:
        img = preview(raw)
        img.thumbnail((1200, 1200))
        scores = []
        for angle in [0, 90, 180, 270]:
            buf = io.BytesIO()
            img.rotate(-angle, expand=True).save(buf, format="PNG")
            proc = subprocess.run(
                ["tesseract", "stdin", "stdout", "--psm", "11", "tsv"],
                input=buf.getvalue(),
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                timeout=7,
                env={**os.environ, "OMP_THREAD_LIMIT": "1"},
            )
            score = 0
            for row in proc.stdout.decode("utf8", "replace").splitlines()[1:]:
                fields = row.split("\t")
                if len(fields) != 12 or float(fields[10]) < 45:
                    continue
                word = fields[-1].upper()
                if re.fullmatch("[A-Z0-9]{2,}", word):
                    score += min(len(word), 10)
                    if word in {
                        "BIEN",
                        "BAN",
                        "BAO",
                        "DUONG",
                        "THUAT",
                        "NGAY",
                        "NG",
                        "OK",
                        "IMT",
                        "FCU",
                        "VRV",
                        "TEN",
                        "THI",
                        "TRI",
                        "CONG",
                        "THONG",
                        "XAC",
                        "NHAN",
                    }:
                        score += 8
            scores.append((score, angle))
        scores.sort(reverse=True)
        ok = scores[0][0] >= 16 and scores[0][0] > 1.15 * scores[1][0]
        return {"angle": scores[0][1] if ok else 0, "certain": ok}
