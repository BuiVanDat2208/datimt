"""Build a local spatial index during image creation, never at service startup."""

import hashlib
import json
import shutil
import sys
import time
import urllib.request
import zipfile
from pathlib import Path

BASE = Path(__file__).resolve().parent
SHA = "c809677283b48cf40bd4fac82a1482c89cd57d635e8f4c8bf612698e7bd92f47"
URL = (
    "https://raw.githubusercontent.com/thanglequoc/vietnamese-provinces-database/"
    "8b78ba5118715e1fa81769286724db79346abf52/dataset-generation-scripts/resources/gis/geojson_11Mar2026.zip"
)


def build(source, dest):
    with source.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != SHA:
            raise ValueError("Boundary archive checksum mismatch")
    names = json.loads((BASE / "names.json").read_text(encoding="utf8"))
    dest.mkdir(exist_ok=True, parents=True)
    index = []
    with (
        zipfile.ZipFile(source) as z,
        zipfile.ZipFile(
            dest / "geo.zip", "w", compression=zipfile.ZIP_DEFLATED, compresslevel=1
        ) as out,
    ):
        for file in z.namelist():
            if "/wards/" not in file or not file.endswith(".geojson"):
                continue
            _, province, _, ward = file.split("/")
            key = province.split("_")[0] + "." + ward.split("_")[0]
            city, town = names.pop(key)
            features = json.loads(z.read(file))["features"]
            polygons = []
            for f in features:
                g = f["geometry"]
                if g["type"] not in ("Polygon", "MultiPolygon"):
                    raise ValueError(key)
                polygons.extend(
                    g["coordinates"]
                    if g["type"] == "MultiPolygon"
                    else [g["coordinates"]]
                )
            for i, poly in enumerate(polygons):
                x, y = zip(*poly[0])
                name = key + "." + str(i)
                out.writestr(name, json.dumps(poly, separators=(",", ":")))
                index.append([min(x), min(y), max(x), max(y), name, city, town])
    if names:
        raise ValueError("Incomplete boundary data")
    (dest / "index.json").write_text(
        json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf8"
    )
    shutil.copy(BASE / "LICENSE", dest / "LICENSE")
    print("Local map built:", len(index), "polygons")


if __name__ == "__main__":
    source = Path(sys.argv[1])
    if not source.exists():
        temp = source.with_suffix(".part")
        for attempt in range(3):
            try:
                with urllib.request.urlopen(URL, timeout=120) as r, temp.open("wb") as f:
                    shutil.copyfileobj(r, f)
                with temp.open("rb") as f:
                    if hashlib.file_digest(f, "sha256").hexdigest() != SHA:
                        raise OSError("Boundary archive checksum mismatch")
                temp.replace(source)
                break
            except OSError:
                temp.unlink(missing_ok=True)
                if attempt == 2:
                    raise
                time.sleep(2 ** (attempt + 1))
    build(source, Path(sys.argv[2]))
