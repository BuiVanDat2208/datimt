"""Offline point-in-polygon lookup. No employee GPS is sent to a map provider."""

import json
import math
import zipfile
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "boundaries"


@lru_cache(maxsize=1)
def index():
    return json.loads((ROOT / "index.json").read_text(encoding="utf8"))


def contains(rings, x, y):
    # Even/odd rule includes polygon holes. Evaluate distance to all edges in metres.
    inside = False
    closest = float("inf")
    scale = 111320 * math.cos(math.radians(y))
    for ring in rings:
        x0, y0 = ring[-1]
        for x1, y1 in ring:
            if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
                inside = not inside
            a, b = (x0 - x) * scale, (y0 - y) * 110574
            u, v = (x1 - x0) * scale, (y1 - y0) * 110574
            fraction = max(0, min(1, -(a * u + b * v) / (u * u + v * v or 1)))
            closest = min(closest, (a + fraction * u) ** 2 + (b + fraction * v) ** 2)
            x0, y0 = x1, y1
    return inside, math.sqrt(closest)


def lookup(lat, lng, accuracy):
    result = {"city": "", "ward": "", "country": "", "gps_note": ""}
    if not 0 < accuracy <= 100:
        result["gps_note"] = "GPS chưa đủ chính xác. Hãy ra nơi thoáng và chụp lại."
        return result
    try:
        matches = []
        with zipfile.ZipFile(ROOT / "geo.zip") as z:
            for x1, y1, x2, y2, key, city, ward in index():
                if x1 <= lng <= x2 and y1 <= lat <= y2:
                    inside, dist = contains(json.loads(z.read(key)), lng, lat)
                    if inside:
                        matches.append((city, ward, dist))
    except (OSError, ValueError, KeyError, zipfile.BadZipFile):
        result["gps_note"] = "Bản đồ chưa sẵn sàng. Kiểm tra tọa độ và công trình."
        return result
    if len(matches) != 1 or matches[0][2] <= accuracy + 3:
        result["gps_note"] = (
            "Vị trí gần ranh giới hoặc chưa xác định được xã, phường. Kiểm tra lại."
        )
        return result
    city, ward, _ = matches[0]
    result.update(city=city, ward=ward, country="Việt Nam")
    if accuracy > 35:
        result["gps_note"] = "Sai số GPS trên 35 m. Kiểm tra vị trí trước khi duyệt."
    return result
