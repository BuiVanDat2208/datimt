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
        page.on(
            "console",
            lambda e: (
                errors.append(e.text)
                if "Content Security Policy" in e.text or "deprecated" in e.text
                else None
            ),
        )
        page.on(
            "response",
            lambda r: errors.append(str(r.status) + r.url) if r.status == 404 else None,
        )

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
        assert [c for c in calls if c != "notices"] == ["session?home=true"], calls

        # Exercise reload, safe-area layout and the automatic banner with a real employee session.
        def post(path, body):
            response = page.request.post(
                url + "/api/" + path, headers={"X-DatIMT": "1"}, data=body
            )
            assert response.ok, (path, response.status)
            return response.json()

        pwd = secrets.token_hex(14)
        person = post(
            "people", dict(name="Test Worker", account="mobile39", password=pwd)
        )
        project = post("projects", dict(name="Test Project", location="12 Test Street"))
        post(
            "folders/" + project["id"] + "/members",
            dict(person=person["id"], permission="edit"),
        )
        admin = page.context.cookies()
        page.context.clear_cookies()
        post("login", dict(account="mobile39", password=pwd))
        post("password", dict(old=pwd, new=secrets.token_hex(16)))
        page.set_viewport_size({"width": 390, "height": 844})
        page.reload()
        page.locator(".banner39").wait_for()
        assert "Phân công" in page.locator(".banner39").inner_text()
        button("Ẩn thông báo").click()
        # Use real HTML audio, recording only play calls and requested vibration.
        page.evaluate("""() => {
          window.playCount = 0;
          window.vibes = [];
          Object.defineProperty(navigator, "vibrate", {value: pattern => {
            window.vibes.push(pattern); return true;
          }});
          const play = HTMLMediaElement.prototype.play;
          HTMLMediaElement.prototype.play = function () {
            if (this.src.endsWith('/imt_return.wav')) window.playCount++;
            return play.call(this);
          };
          window.deadline = Date.now() + 850;
          window.schedule = list => window.dispatchEvent(new CustomEvent('imt-due', {
            detail: list.map(id => ({id, due: window.deadline}))
          }));
          window.schedule(['one','two']);
        }""")
        assert page.evaluate("window.playCount") == 0
        button("Tắt lượt này").wait_for()
        assert page.evaluate("window.vibes[0].length") == 11
        button("Tắt lượt này").click()
        page.evaluate("window.schedule(['one','two'])")
        page.wait_for_timeout(350)
        assert page.evaluate("window.playCount") == 1
        assert page.evaluate("window.vibes.at(-1)") == 0
        button("Nghe lời nhắc").click()
        button("Tắt lượt này").wait_for()
        page.evaluate("window.schedule([])")
        page.locator(".return391").wait_for(state="detached")
        assert page.evaluate("window.vibes.at(-1)") == 0
        print("Spoken reminder, grouped deadlines, vibration, silence and return passed", flush=True)
        for width, height in [
            (320, 640),
            (375, 812),
            (390, 844),
            (430, 932),
            (768, 1024),
            (896, 414),
            (1280, 820),
        ]:
            page.set_viewport_size(dict(width=width, height=height))
            page.wait_for_timeout(150)
            box = page.locator("nav").bounding_box()
            assert box and (
                abs(box["y"] + box["height"] - height) < 2
                if width <= 930
                else box["y"] < 110
            ), box
            assert page.evaluate("document.documentElement.scrollWidth") <= width
            assert page.locator("nav button").count() == 5
            assert page.locator("nav button").evaluate_all(
                "els=>els.every(e=>e.scrollWidth<=e.clientWidth+1)"
            )
        page.set_viewport_size(dict(width=390, height=844))
        button("Dự án").click()
        page.locator(".project38").first.click()
        button("Báo cáo").click()
        button("Lập báo cáo").wait_for()
        page.reload()
        button("Lập báo cáo").wait_for()
        assert "Test Project" in page.locator("main").inner_text()
        assert not page.locator(".banner39").count()
        page.locator(".tabs38").get_by_text("Thu chi").click()
        button("Lập phiếu").wait_for()
        page.reload()
        button("Lập phiếu").wait_for()
        assert page.locator(".tabs38 [aria-pressed=true]").inner_text() == "Thu chi"
        button("Kho").click()
        page.get_by_label("Lọc theo dự án").select_option(project["id"])
        page.locator(".ops37 .panel").first.wait_for()
        page.reload()
        page.get_by_label("Lọc theo dự án").wait_for()
        assert page.get_by_label("Lọc theo dự án").input_value() == project["id"]
        button("Chấm công").click()
        page.locator(".clockpage select").first.select_option(project["id"])
        page.get_by_text("12 Test Street", exact=True).wait_for()
        button("Ra ca").click()
        page.locator(".inside39 input").first.check()
        page.reload()
        page.get_by_text("12 Test Street", exact=True).wait_for()
        assert page.locator(".clockpage select").first.input_value() == project["id"]
        assert page.locator(".clockpage .switch32 .on").inner_text() == "Ra ca"
        button("B2").click()
        page.evaluate(
            """()=>Object.defineProperty(navigator,'geolocation',{value:undefined})"""
        )
        import io
        from PIL import Image

        buf = io.BytesIO()
        Image.new("RGB", (480, 360), "navy").save(buf, "JPEG")
        page.locator(".clockpage input[type=file]").set_input_files(
            dict(name="test.jpg", mimeType="image/jpeg", buffer=buf.getvalue())
        )
        page.locator(".check39").wait_for()
        assert "B2" in page.locator(".place36").inner_text()
        assert "0.000000" not in page.locator(".place36").inner_text()
        assert button("Gửi duyệt").is_disabled()
        button("Bỏ ảnh").click()
        button("Chụp nhóm và lấy vị trí").wait_for()
        page.context.clear_cookies()
        page.context.add_cookies(admin)
        page.reload()
        button("Tạo biên bản").wait_for()
        assert not page.locator(".clockpage").count()
        button("Nhật ký tải lên").click()
        button("Giả lập 20 dự án").click()
        page.get_by_label("Trang nhật ký").select_option("80")
        page.get_by_text("#BC-1-1", exact=True).wait_for()
        page.evaluate("window.scrollTo(0,540)")
        page.wait_for_timeout(300)
        page.reload()
        page.get_by_text("#BC-1-1", exact=True).wait_for()
        page.wait_for_function("Math.abs(window.scrollY-540)<3")
        page.get_by_role("button", name="Tất cả biên bản").first.click()
        print(
            "Employee reload, dock, notifications, basement and account isolation passed",
            flush=True,
        )

        button("Tạo biên bản").click()
        button("Phiếu nhập / xuất kho").click()
        button("Tạo và mở biên bản").click()
        button("Bảng Excel").click()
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
            p.startswith(("/assets/", "/imt_return.wav", "/index.html", "/icon-", "/manifest.webmanifest"))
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
            IMT_OPS_KEY_V1=os.urandom(32).hex(),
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
