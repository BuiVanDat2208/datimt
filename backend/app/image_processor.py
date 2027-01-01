from __future__ import annotations

import io

from PIL import Image, ImageEnhance, ImageFilter, ImageOps


def preprocess_scan_image(
    raw_bytes: bytes,
    enhance: bool = True,
    rotation_deg: int = 0,
    max_dim: int = 2400,
) -> tuple[bytes, bytes | None, tuple[int, int]]:
    """
    Normalize EXIF orientation, apply optional manual rotation, resize cleanly,
    and generate:
      1) clean_color_jpeg: true-color document photo
      2) high_contrast_jpeg (when enhance=True): sharpened high-contrast version
         to help Vision AI decipher faint, slanted, or messy Vietnamese handwriting.
    """
    img = Image.open(io.BytesIO(raw_bytes))
    img = ImageOps.exif_transpose(img)

    if img.mode != "RGB":
        img = img.convert("RGB")

    rot = rotation_deg % 360
    if rot:
        img = img.rotate(-rot, expand=True)

    w, h = img.size
    if max(w, h) > max_dim:
        scale = max_dim / float(max(w, h))
        new_size = (max(1, int(w * scale)), max(1, int(h * scale)))
        img = img.resize(new_size, Image.Resampling.LANCZOS)

    clean = ImageEnhance.Sharpness(img).enhance(1.15)
    clean_buf = io.BytesIO()
    clean.save(clean_buf, format="JPEG", quality=92, optimize=True)
    clean_bytes = clean_buf.getvalue()

    if not enhance:
        return clean_bytes, None, img.size

    gray = ImageOps.grayscale(img)
    gray = ImageOps.autocontrast(gray, cutoff=1.5)
    gray = ImageEnhance.Contrast(gray).enhance(1.45)
    gray = gray.filter(ImageFilter.UnsharpMask(radius=1.6, percent=155, threshold=2))
    enhanced_rgb = gray.convert("RGB")
    enh_buf = io.BytesIO()
    enhanced_rgb.save(enh_buf, format="JPEG", quality=90, optimize=True)
    return clean_bytes, enh_buf.getvalue(), img.size
