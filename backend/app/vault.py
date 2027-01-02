"""AEAD for new business fields and evidence. Secrets live outside PostgreSQL."""

import json
import os

from .auth import error


def cipher():
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    try:
        key = bytes.fromhex(os.environ["IMT_OPS_KEY_V1"])
        if len(key) != 32:
            raise ValueError
        return AESGCM(key)
    except (KeyError, ValueError):
        error(503, "Chưa cấu hình khóa bảo vệ dữ liệu kho và thu chi.")


def seal(tag, value):
    raw = (
        value
        if isinstance(value, bytes)
        else json.dumps(value, ensure_ascii=False).encode()
    )
    nonce = os.urandom(12)
    return nonce + cipher().encrypt(nonce, raw, ("imt:v1:" + tag).encode())


def read(tag, value, binary=False):
    from cryptography.exceptions import InvalidTag

    data = bytes(value)
    try:
        raw = cipher().decrypt(data[:12], data[12:], ("imt:v1:" + tag).encode())
        return raw if binary else json.loads(raw)
    except (InvalidTag, ValueError):
        error(503, "Không xác minh được dữ liệu. Hãy báo quản trị kiểm tra khóa.")
