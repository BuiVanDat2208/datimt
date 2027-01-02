from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import threading
import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from . import workspace

router = APIRouter(prefix="/api")
COOKIE = "datimt_session"
TTL = 7 * 86400
CPU = threading.BoundedSemaphore(2)


def now():
    return int(time.time())


def uid():
    return secrets.token_hex(12)


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def error(code, msg):
    raise HTTPException(code, msg)


def password(s, salt=None):
    with CPU:
        salt = salt or secrets.token_hex(16)
        return (
            salt
            + ":"
            + hashlib.scrypt(
                s.encode(),
                salt=bytes.fromhex(salt),
                n=32768,
                r=8,
                p=3,
                dklen=32,
                maxmem=64 * 1024**2,
            ).hex()
        )


def verifies(s, encoded):
    return hmac.compare_digest(password(s, encoded.split(":")[0]), encoded)


def limit(db, key, count, interval):
    timestamp = now()
    with db.tx(True) as t:
        t.run("DELETE FROM limits WHERE until_ts<=?", (timestamp,))
        row = t.one(
            """INSERT INTO limits(bucket,hits,until_ts) VALUES(?,1,?)
                     ON CONFLICT(bucket) DO UPDATE SET hits=limits.hits+1 RETURNING hits""",
            (digest(key), timestamp + interval),
        )
    if row["hits"] > count:
        error(429, "Có quá nhiều lượt thử. Vui lòng chờ rồi thử lại.")


def db_for(req: Request):
    return req.app.state.db


def lookup(req: Request):
    if not req.cookies.get(COOKIE):
        return None
    with db_for(req).tx() as t:
        return t.one(
            """SELECT p.id,p.name,p.account,CASE WHEN EXISTS(SELECT 1 FROM supervisors m WHERE m.uid=p.id) THEN 'manager' ELSE p.role END AS role,p.reset FROM people p JOIN sessions s ON s.uid=p.id
                        WHERE s.digest=? AND s.expires>? AND p.enabled=1""",
            (digest(req.cookies.get(COOKIE, "")), now()),
        )


def current(req: Request):
    user = lookup(req)
    if not user:
        error(401, "Vui lòng đăng nhập lại.")
    if user["reset"]:
        error(403, "Cần đổi mật khẩu tạm trước khi tiếp tục.")
    return user


def admin(u=Depends(current)):
    if u["role"] != "admin":
        error(403, "Chỉ quản trị viên được phép thực hiện.")
    return u


def manager(u=Depends(current)):
    if u["role"] not in ("admin", "manager"):
        error(403, "Cần quyền quản lý.")
    return u


def audit(t, target, u, action):
    t.run(
        "INSERT INTO op_history VALUES(?,?,?,?,?)",
        (uid(), target, u["id"], action, int(time.time() * 1000)),
    )


def set_access(t, pid, role, u):
    if role == "manager":
        t.run(
            "INSERT INTO supervisors VALUES(?,?,?) ON CONFLICT DO NOTHING",
            (pid, u["id"], int(time.time() * 1000)),
        )
    else:
        t.run("DELETE FROM supervisors WHERE uid=?", (pid,))
    audit(t, pid, u, "role." + role)


def issue(req, resp, t, user):
    if t.one("SELECT uid FROM supervisors WHERE uid=?", (user["id"],)):
        user = {**user, "role": "manager"}
    session = secrets.token_urlsafe(36)
    t.run("DELETE FROM sessions WHERE expires<=?", (now(),))
    t.run(
        "INSERT INTO sessions VALUES(?,?,?)", (digest(session), user["id"], now() + TTL)
    )
    resp.set_cookie(
        COOKIE,
        session,
        max_age=TTL,
        httponly=True,
        samesite="strict",
        secure=os.getenv("LOCAL_HTTP") != "1" or bool(os.getenv("RENDER")),
        path="/",
    )
    return {k: user[k] for k in ("id", "account", "name", "role", "reset")}


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Credentials(Model):
    account: str = Field(pattern=r"^[A-Za-z0-9_.-]{3,48}$")
    password: str = Field(min_length=1, max_length=128)


class NewUser(Credentials):
    name: str = Field(min_length=1, max_length=70)
    password: str = Field(min_length=10, max_length=128)


class First(NewUser):
    token: str = Field(min_length=25, max_length=160)


class Change(Model):
    old: str = Field(max_length=128)
    new: str = Field(min_length=10, max_length=128)


class Invite(NewUser):
    role: Literal["member", "manager"] = "member"


class UserEdit(Model):
    role: Literal["member", "manager"] | None = None
    enabled: bool | None = None
    password: str | None = Field(default=None, min_length=10, max_length=128)


def add(t, person, role):
    if not person.name.strip() or not person.password.strip():
        error(422, "Họ tên và mật khẩu không được để trống.")
    row = t.one(
        """INSERT INTO people(id,account,name,pwd,role,reset) VALUES(?,?,?,?,?,?)
        ON CONFLICT DO NOTHING RETURNING id,account,name,role,reset""",
        (
            uid(),
            person.account.lower(),
            person.name.strip(),
            password(person.password),
            role,
            int(role != "admin"),
        ),
    )
    if not row:
        error(409, "Tài khoản đã tồn tại hoặc quản trị viên đã được tạo.")
    return row


@router.get("/session")
def session(req: Request, home: bool = False, db=Depends(db_for)):
    # A missing or expired cookie must never expose workspace data.
    with db.tx() as t:
        row = t.one(
            """SELECT NOT EXISTS(SELECT 1 FROM people WHERE role='admin') AS setup,
            p.id, p.name, p.account, CASE WHEN EXISTS(SELECT 1 FROM supervisors m WHERE m.uid=p.id) THEN 'manager' ELSE p.role END AS role, p.reset
            FROM (SELECT 1 AS item) boot
            LEFT JOIN sessions s ON s.digest=? AND s.expires>?
            LEFT JOIN people p ON p.id=s.uid AND p.enabled=1""",
            (digest(req.cookies.get(COOKIE, "")), now()),
        )
        setup = bool(row.pop("setup"))
        user = row if row["id"] else None
        result = dict(user=user, setup=setup, ai=bool(os.getenv("GEMINI_API_KEY")))
        if user and not user["reset"]:
            result["reminders"] = t.all(
                "SELECT id,due FROM tickets WHERE actor=? AND state='out' ORDER BY due",
                (user["id"],),
            )
        if home and user and not user["reset"]:
            result["home"] = workspace.snapshot(t, user)
        return result


@router.post("/setup")
def setup(body: First, req: Request, resp: Response, db=Depends(db_for)):
    expected = os.getenv("SETUP_HASH", "")
    if not expected or not hmac.compare_digest(expected, digest(body.token)):
        error(403, "Mã kích hoạt quản trị không hợp lệ.")
    with db.tx(True) as t:
        return issue(req, resp, t, add(t, body, "admin"))


@router.post("/login")
def login(body: Credentials, req: Request, resp: Response, db=Depends(db_for)):
    account = body.account.lower()
    limit(db, "login:" + account, 18, 300)
    limit(db, "ip:" + (req.client.host if req.client else "unknown"), 180, 300)
    with db.tx() as t:
        user = t.one("SELECT * FROM people WHERE account=? AND enabled=1", (account,))
    ok = verifies(body.password, user["pwd"] if user else "0" * 32 + ":" + "0" * 64)
    if not ok or not user:
        error(401, "Tên đăng nhập hoặc mật khẩu không đúng.")
    with db.tx(True) as t:
        valid = t.one(
            "SELECT * FROM people WHERE id=? AND enabled=1 AND pwd=?",
            (user["id"], user["pwd"]),
            lock=True,
        )
        if not valid:
            error(401, "Thông tin đăng nhập đã thay đổi.")
        t.run("DELETE FROM limits WHERE bucket=?", (digest("login:" + account),))
        return issue(req, resp, t, valid)


@router.post("/password")
def change(body: Change, req: Request, resp: Response, db=Depends(db_for)):
    user = lookup(req)
    if not user:
        error(401, "Vui lòng đăng nhập.")
    limit(db, "change:" + user["id"], 10, 300)
    if not body.new.strip() or body.new == body.old:
        error(422, "Cần chọn mật khẩu mới khác mật khẩu cũ.")
    with db.tx(True) as t:
        row = t.one(
            "SELECT pwd FROM people WHERE id=? AND enabled=1", (user["id"],), lock=True
        )
        if not row or not verifies(body.old, row["pwd"]):
            error(403, "Mật khẩu hiện tại không đúng.")
        t.run(
            "UPDATE people SET pwd=?,reset=0 WHERE id=?",
            (password(body.new), user["id"]),
        )
        t.run("DELETE FROM sessions WHERE uid=?", (user["id"],))
        return issue(req, resp, t, {**user, "reset": 0})


@router.post("/logout")
def logout(req: Request, resp: Response, db=Depends(db_for)):
    with db.tx(True) as t:
        t.run(
            "DELETE FROM sessions WHERE digest=?",
            (digest(req.cookies.get(COOKIE, "")),),
        )
    resp.delete_cookie(COOKIE, path="/")
    return {"ok": True}


@router.get("/people")
def people(user=Depends(admin), db=Depends(db_for)):
    with db.tx() as t:
        return t.all(
            "SELECT id,name,account,CASE WHEN EXISTS(SELECT 1 FROM supervisors m WHERE m.uid=people.id) THEN 'manager' ELSE role END AS role,enabled,reset FROM people ORDER BY role, name"
        )


@router.post("/people")
def create_person(body: Invite, user=Depends(admin), db=Depends(db_for)):
    with db.tx(True) as t:
        person = add(t, body, "member")
        set_access(t, person["id"], body.role, user)
        return {**person, "role": body.role}


@router.patch("/people/{pid}")
def update_person(pid: str, body: UserEdit, user=Depends(admin), db=Depends(db_for)):
    with db.tx(True) as t:
        if not t.one(
            "SELECT id FROM people WHERE id=? AND role='member'", (pid,), lock=True
        ):
            error(404, "Không tìm thấy thành viên.")
        if body.role is not None:
            set_access(t, pid, body.role, user)
        if body.enabled is not None:
            t.run("UPDATE people SET enabled=? WHERE id=?", (int(body.enabled), pid))
        if body.password:
            if not body.password.strip():
                error(422, "Mật khẩu không được để trống.")
            t.run(
                "UPDATE people SET pwd=?,reset=1 WHERE id=?",
                (password(body.password), pid),
            )
        t.run("DELETE FROM sessions WHERE uid=?", (pid,))
    return {"ok": True}
