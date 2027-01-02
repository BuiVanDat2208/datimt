"""Loopback-only smoke/load exercise with a disposable, empty database."""

import asyncio
import io
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
from collections import Counter
from urllib.parse import urlsplit

import httpx
import openpyxl
from app import auth
from app.db import Database

N = int(os.environ.get("IMT_TEST_USERS", "50"))
if N not in (50, 100):
    raise ValueError("IMT_TEST_USERS must be 50 or 100")
PASSWORD = secrets.token_urlsafe(24)
TOKENS = [secrets.token_urlsafe(36) for _ in range(N)]


def seed():
    url = os.getenv("DATABASE_URL")
    if url and (
        os.getenv("TEST_EMPTY_DATABASE") != "yes"
        or urlsplit(url).hostname != "127.0.0.1"
        or "?" in url
    ):
        raise RuntimeError("Use a disposable local PostgreSQL database only")
    db = Database()
    try:
        with db.tx(True) as t:
            if t.one("SELECT id FROM people LIMIT 1"):
                raise RuntimeError("Database is not empty")
            password = auth.password(PASSWORD)
            for i, token in enumerate(TOKENS):
                t.run(
                    "INSERT INTO people(id,name,account,role,pwd) VALUES(?,?,?,?,?)",
                    (
                        str(i),
                        f"Member {i}",
                        f"load{i}",
                        "member" if i else "admin",
                        password,
                    ),
                )
                t.run(
                    "INSERT INTO sessions VALUES(?,?,?)",
                    (auth.digest(token), str(i), auth.now() + 900),
                )
            t.run("INSERT INTO folders VALUES('shared','Example','0',0)")
            for i in range(1, N):
                t.run("INSERT INTO folder_members VALUES('shared',?,'edit')", (str(i),))
    finally:
        db.close()


async def exercise(client):
    async def request(i, path, method="GET", **kw):
        r = await client.request(
            method,
            "/api/" + path,
            headers={"Cookie": auth.COOKIE + "=" + TOKENS[i], "X-DatIMT": "1"},
            **kw,
        )
        if r.status_code not in (200, 409):
            raise AssertionError((path, r.status_code))
        return r

    for _ in range(150):
        try:
            ver = (await request(0, "health")).json()["version"]
            break
        except httpx.ConnectError:
            await asyncio.sleep(0.1)
    else:
        raise RuntimeError("Startup failed")
    w = openpyxl.Workbook()
    s = w.active
    s.append(["STT", "Số đo", "Ghi chú"])
    for i in range(1, N + 1):
        s.append([i, None, None])
    buf = io.BytesIO()
    w.save(buf)
    res = await request(
        0,
        "docs",
        "POST",
        files={"file": ("test.xlsx", buf.getvalue())},
        data={"title": "Test", "folder": "shared"},
    )
    path = "docs/" + res.json()["id"]

    async def home(i):
        if ver == "3.4":
            session = (await request(i, "session")).json()
            folders, docs = await asyncio.gather(
                request(i, "folders"), request(i, "docs")
            )
            data = dict(folders=folders.json(), docs=docs.json())
        else:
            session = (await request(i, "session?home=true")).json()
            data = session["home"]
        assert (
            session["user"]["id"] == str(i)
            and len(data["docs"]) == len(data["folders"]) == 1
        )
        return 200

    async def poll(i):
        r = await request(i, path + "?since=1")
        assert r.json().get("same")
        return r.status_code

    async def save(i, key):
        return (
            await request(
                i,
                path,
                "PATCH",
                json={"sheet": 0, "values": {key: str(i)}, "before": {key: ""}},
            )
        ).status_code

    async def batch(label, fn, n, expected):
        async def timed(i):
            start = time.monotonic()
            code = await fn(i)
            return code, time.monotonic() - start

        out = await asyncio.gather(*(timed(i) for i in range(n)))
        codes = Counter(x[0] for x in out)
        times = sorted(x[1] for x in out)
        print(
            ver,
            label,
            n,
            dict(codes),
            "p95_ms",
            round(times[(n * 95 + 99) // 100 - 1] * 1000),
            "max_ms",
            round(times[-1] * 1000),
            flush=True,
        )
        assert codes == expected

    for n in sorted({1, 10, 50, N}):
        await batch("home", home, n, {200: n})
    await batch("poll", poll, N, {200: N})

    async def sections(i):
        route = [
            "projects",
            "ops/board?mode=stock",
            "ops/board?mode=money",
            "attendance",
            "notices",
        ][i % 5]
        result = await request(i, route)
        assert result.json() is not None
        return result.status_code

    await batch("projects-stock-money-clock-notices", sections, N, {200: N})
    await batch("different", lambda i: save(i, f"B{i + 2}"), N, {200: N})
    await batch("same", lambda i: save(i, "C2"), N, {200: 1, 409: N - 1})
    doc = (await request(0, path)).json()
    entries = doc["entries"]["0"]
    assert doc["rev"] == N + 2 and len(entries) == N + 1
    assert all(entries[f"B{i + 2}"] == str(i) for i in range(N))
    assert entries["C2"] in {str(i) for i in range(N)}
    print("Verified revision and all saved cells")

    async def login(i):
        r = await request(
            i, "login", "POST", json={"account": f"load{i}", "password": PASSWORD}
        )
        assert r.json()["id"] == str(i)
        return r.status_code

    await asyncio.gather(
        batch("login", login, min(N, 50), {200: min(N, 50)}),
        batch("home-during-login", home, N, {200: N}),
    )
    db = Database()
    try:
        with db.tx(True) as t:
            for i in range(99):
                t.run(
                    """INSERT INTO documents (id,title,owner,filename,original,layout,modified,editor)
                    SELECT ?,?,owner,filename,original,layout,modified,editor FROM documents WHERE id=?""",
                    (str(i), f"Example {i}", path[5:]),
                )
                t.run("INSERT INTO document_folder VALUES(?, 'shared')", (str(i),))
    finally:
        db.close()

    async def larger(i):
        res = await request(i, "home")
        assert len(res.json()["docs"]) == 100
        return res.status_code

    await batch("100-documents", larger, N, {200: N})


async def run():
    with tempfile.TemporaryDirectory() as root, socket.socket() as sock:
        os.environ.update(DATIMT_DATA=root, LOCAL_HTTP="1")
        os.environ.pop("GEMINI_API_KEY", None)
        seed()
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        p = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "app.main:app",
                "--fd",
                str(sock.fileno()),
                "--no-access-log",
            ],
            pass_fds=(sock.fileno(),),
        )
        try:
            async with httpx.AsyncClient(
                base_url=f"http://127.0.0.1:{port}",
                timeout=45,
                trust_env=False,
                limits=httpx.Limits(max_connections=240, max_keepalive_connections=110),
            ) as client:
                await exercise(client)
        finally:
            p.terminate()
            p.wait(timeout=20)


if __name__ == "__main__":
    asyncio.run(run())
