"""Smoke test the built site against a disposable SQLite instance and no external AI."""

import hashlib
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright


def run_browser(url, token):
    with sync_playwright() as pw:
        args = {}
        if os.getenv("CHROME_BIN"):
            args["executable_path"] = os.environ["CHROME_BIN"]
        browser = pw.chromium.launch(**args)
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.set_default_timeout(15000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))

        def button(text):
            return page.get_by_role("button", name=text, exact=True).first

        def fits():
            for width in (320, 390, 768, 1280):
                page.set_viewport_size({"width": width, "height": 844})
                assert page.evaluate("document.documentElement.scrollWidth") <= width, (
                    width
                )

        page.goto(url + "/#activate=" + token)
        page.evaluate("async()=>{await navigator.serviceWorker.ready}")
        page.locator("[name=name]").fill("Admin Demo")
        page.locator("[name=account]").fill("test_admin")
        page.locator("[name=password]").fill(secrets.token_hex(15))
        button("Kích hoạt").click()
        button("Tạo biên bản").wait_for()
        fits()
        calls = []
        page.on(
            "request",
            lambda r: (
                calls.append(r.url.split("/api/")[-1]) if "/api/" in r.url else None
            ),
        )
        page.reload()
        button("Tạo biên bản").wait_for()
        assert calls == ["session?home=true"], calls
        button("Tạo biên bản").click()
        button("Phiếu nhập / xuất kho").click()
        button("Tạo và mở biên bản").click()
        button("Xuất tệp").wait_for()
        page.locator('[title^="B3 ·"]').first.click()
        page.get_by_label("Nội dung ô").fill("0001")
        writes = []

        def fail_once(route):
            if route.request.method == "PATCH":
                writes.append(1)
                route.fulfill(status=503, json={"detail": "Demo busy"})
            else:
                route.continue_()

        page.route("**/api/docs/*", fail_once)
        button("Lưu ô").click()
        page.get_by_text("Demo busy").wait_for()
        page.wait_for_timeout(1300)
        assert len(writes) == 1
        assert page.get_by_label("Nội dung ô").input_value() == "0001"
        page.unroute("**/api/docs/*")
        button("Lưu ô").click()
        page.locator('[title^="B3 ·"]').filter(has_text="0001").wait_for()
        print("Save interrupted, no silent replay, manual retry saved")
        page.context.set_offline(True)
        page.reload(wait_until="domcontentloaded")
        page.get_by_text("Đang chờ kết nối mạng").wait_for()
        assert "0001" not in page.locator("body").inner_text()
        page.context.set_offline(False)
        button("Xuất tệp").wait_for()
        page.locator('[title^="B3 ·"]').filter(has_text="0001").wait_for()
        fits()
        button("Chấm công").click()
        page.get_by_placeholder("Tên công trình hoặc địa điểm").wait_for()
        fits()
        button("Thành viên").click()
        page.get_by_text("Admin Demo", exact=True).last.wait_for()
        fits()
        button("Tài khoản").click()
        button("Đăng xuất").click()
        button("Đăng nhập").wait_for()
        paths = page.evaluate(
            "async()=> (await Promise.all((await caches.keys()).map(async k=>(await (await caches.open(k)).keys()).map(r=>new URL(r.url).pathname)))).flat()"
        )
        assert len(paths) >= 5 and all(
            p.startswith(("/assets/", "/index.html", "/icon-", "/manifest.webmanifest"))
            for p in paths
        )
        assert not errors, errors
        browser.close()
        print("Boot, mobile layouts, offline recovery, logout and cache checks passed")


def main():
    if not Path("web/dist/index.html").exists():
        raise SystemExit("Build web/dist and run from repository root")
    with tempfile.TemporaryDirectory() as root, socket.socket() as sock:
        token = secrets.token_urlsafe(32)
        env = os.environ.copy()
        for k in ("DATABASE_URL", "GEMINI_API_KEY", "RENDER", "REQUIRE_POSTGRES"):
            env.pop(k, None)
        env.update(
            DATIMT_DATA=root,
            LOCAL_HTTP="1",
            SETUP_HASH=hashlib.sha256(token.encode()).hexdigest(),
        )
        sock.bind(("127.0.0.1", 0))
        url = f"http://127.0.0.1:{sock.getsockname()[1]}"
        server = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "app.main:app",
                "--fd",
                str(sock.fileno()),
                "--no-access-log",
            ],
            env=env,
            pass_fds=(sock.fileno(),),
        )
        try:
            http = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            for _ in range(150):
                try:
                    with http.open(url + "/api/health", timeout=1) as res:
                        assert res.status == 200
                    break
                except OSError:
                    time.sleep(0.1)
            else:
                raise RuntimeError("Startup failed")
            run_browser(url, token)
        finally:
            server.terminate()
            server.wait(timeout=15)


if __name__ == "__main__":
    main()
