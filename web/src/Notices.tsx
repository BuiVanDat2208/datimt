import { playReturnSound } from "./ReturnAlarm";
import { createPortal } from "react-dom";
import { useState, useEffect, useRef } from "react";
import {
  Bell,
  BellRing,
  ChevronRight,
  X,
  Settings,
  CheckCheck,
  Send,
  Smartphone,
} from "lucide-react";
import { api, date, Modal, useJob, Warn } from "./shared";
import { useRefresh } from "./connection";
type Notice = {
  id: string;
  title: string;
  body: string;
  tab: string;
  created: number;
  seen: number;
  kind: string;
};
type Feed = { publicKey: string; linked: boolean; rows: Notice[] };
function keyBytes(key: string) {
  const b = atob(
    (key + "=".repeat((4 - (key.length % 4)) % 4))
      .replace(/-/g, "+")
      .replace(/_/g, "/"),
  );
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
export default function Notices({
  jump,
  userId,
}: {
  userId: string;
  jump: (t: string) => void;
}) {
  const [open, toggle] = useState(false),
    [feed, set] = useState<Feed>(),
    [notice, show] = useState<Notice>(),
    [status, info] = useState("");
  const recentKey = "imt.notice." + userId;
  const previous = useRef(""),
    generation = useRef(0);
  const { run, err, busy, setErr } = useJob();
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const native = !!(
    (window as any).DatIMTNative ||
    (window as any).webkit?.messageHandlers?.DatIMTNative
  );
  const androidBridge = (window as any).DatIMTNative;
  const iosBridge = (window as any).webkit?.messageHandlers?.IMTAlerts;
  function device(action: string) {
    if (androidBridge?.alerts) androidBridge.alerts(action);
    else iosBridge?.postMessage(action);
  }
  const installed =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as any).standalone;
  const supported =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window &&
    (!ios || installed) &&
    !native;
  const unread = feed?.rows.filter((r) => !r.seen).length || 0;
  async function load() {
    const n = ++generation.current;
    const data: Feed = await api("notices");
    if (generation.current !== n) return;
    set(data);
    if (document.hidden) return;
    const first = data.rows.find((r) => !r.seen);
    if (!first) {
      show(undefined);
      return;
    }
    let last = previous.current;
    try {
      last = last || sessionStorage.getItem(recentKey) || "";
    } catch {}
    if (
      !open &&
      first.id !== last &&
      (!last ||
        data.rows.findIndex((r) => r.id === last) < 0 ||
        data.rows.indexOf(first) < data.rows.findIndex((r) => r.id === last))
    ) {
      show(first);
    }
    previous.current = first.id;
    try {
      sessionStorage.setItem(recentKey, first.id);
    } catch {}
  }
  useEffect(() => {
    const t = setTimeout(() => void load().catch(() => {}), 650);
    return () => {
      clearTimeout(t);
      generation.current++;
    };
  }, []);
  useEffect(() => {
    const pushed = (e: MessageEvent) => {
      if (e.data?.type === "imt-refresh" && !document.hidden)
        void load().catch(() => {});
    };
    navigator.serviceWorker?.addEventListener("message", pushed);
    return () =>
      navigator.serviceWorker?.removeEventListener("message", pushed);
  }, [open]);
  useRefresh(async () => {
    if (!busy) await load().catch(() => {});
  }, 15000);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => show(undefined), 6000);
    return () => clearTimeout(t);
  }, [notice]);
  async function enable() {
    if ((await Notification.requestPermission()) !== "granted")
      throw Error(
        "Chưa được cấp phép. Hãy bật thông báo cho IMT trong cài đặt của thiết bị.",
      );
    const sw = await navigator.serviceWorker.ready;
    let sub = await sw.pushManager.getSubscription();
    if (!sub)
      sub = await sw.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(feed!.publicKey),
      });
    await api("notices/enable", {
      endpoint: sub.endpoint,
      ...sub.toJSON().keys,
    });
    await load();
    info("Đã bật thông báo cho phiên đăng nhập này.");
  }
  async function disable() {
    await api("notices/disable", {});
    const sw = await navigator.serviceWorker.ready;
    await (await sw.pushManager.getSubscription())?.unsubscribe();
    await load();
    info("Đã tắt thông báo đẩy trên thiết bị này.");
  }
  function go(r: Notice) {
    toggle(false);
    show(undefined);
    jump(r.tab);
    if (!r.seen)
      void api("notices/seen/" + r.id, {})
        .then(load)
        .catch(() => {});
  }
  return (
    <>
      <button
        className="icon bell38"
        aria-label="Thông báo"
        onClick={() => {
          toggle(true);
          show(undefined);
          info("");
          setErr("");
          run(load);
        }}
      >
        <Bell />
        {unread > 0 && <em>{unread > 9 ? "9+" : unread}</em>}
      </button>
      {notice &&
        createPortal(
          <div
            key={notice.id}
            className="banner39"
            role="status"
            aria-live="polite"
          >
            <button className="content39" onClick={() => go(notice)}>
              <img src="/icon-192.png" alt="" />
              <span>
                <span className="meta39">
                  IMT Management{" "}
                  <time>
                    {new Date(notice.created).toLocaleTimeString("vi-VN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </span>
                <b>{notice.title}</b>
                <small>{notice.body}</small>
              </span>
            </button>
            <button
              className="dismiss39"
              aria-label="Ẩn thông báo"
              onClick={() => show(undefined)}
            >
              <X />
            </button>
          </div>,
          document.body,
        )}
      {open &&
        createPortal(
          <Modal title="Thông báo" close={() => toggle(false)}>
            <div className="push38 stack">
              <b className="row">
                <Smartphone />
                Nhận trên điện thoại
              </b>
              {supported && feed?.publicKey ? (
                <>
                  <small>
                    Nhận tin khi đóng web trong thời gian còn đăng nhập. Không
                    hiện số tiền, ảnh hay vị trí.
                  </small>
                  {feed.linked ? (
                    <div className="row wrap">
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            info("");
                            await api("notices/test", {});
                            info(
                              "Dịch vụ đẩy đã nhận yêu cầu. Hãy kiểm tra thông báo trên máy.",
                            );
                          })
                        }
                      >
                        <Send />
                        Gửi thử
                      </button>
                      <button disabled={busy} onClick={() => run(disable)}>
                        Tắt thông báo
                      </button>
                    </div>
                  ) : (
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => run(enable)}
                    >
                      <BellRing />
                      Bật thông báo
                    </button>
                  )}
                </>
              ) : (
                <small>
                  {native
                    ? "Bản cài nhắc trả đồ trên máy. Để nhận cả tin dự án khi đóng ứng dụng, bật thông báo trong bản web trên màn hình chính."
                    : ios && !installed
                      ? "Mở bằng Safari trên iOS 16.4 trở lên, chọn Chia sẻ → Thêm vào Màn hình chính. Mở biểu tượng IMT vừa thêm rồi bấm chuông để bật thông báo."
                      : !supported
                        ? "Vui lòng mở bằng trình duyệt hỗ trợ Web Push."
                        : feed
                          ? "Thông báo đẩy chưa sẵn sàng."
                          : "Đang kiểm tra thiết bị…"}
                </small>
              )}
              {(androidBridge?.alerts || iosBridge) && (
                <div className="row wrap">
                  <button className="primary" onClick={() => device("test")}>
                    <BellRing />
                    Gửi thử trên máy
                  </button>
                  <button onClick={() => device("settings")}>
                    <Settings />
                    Cài đặt thông báo
                  </button>
                </div>
              )}
              <button
                onClick={() => {
                  toggle(false);
                  show({
                    id: "preview",
                    created: Date.now(),
                    seen: 1,
                    kind: "test",
                    tab: "projects",
                    title: "Phân công dự án",
                    body: "Thông báo mẫu · Chạm để mở Dự án.",
                  });
                }}
              >
                Xem thử biểu ngữ
              </button>
              {!native && (
                <>
                  <button onClick={async () => {
                    const ok = await playReturnSound();
                    info(ok ? "Đang phát thử lời nhắc." : "Trình duyệt chưa cho phép phát âm thanh.");
                  }}>
                    <BellRing />
                    Nghe thử nhắc trả đồ
                  </button>
                  <small>Web chỉ đọc khi đang mở và được phép phát âm thanh. Khi đóng web, máy dùng âm báo hệ thống.</small>
                </>
              )}
              {status && <small role="status">{status}</small>}
              <Warn text={err} />
            </div>
            <div className="apart">
              <b>Gần đây</b>
              {unread > 0 && (
                <button
                  className="plain"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api("notices/seen", {});
                      await load();
                    })
                  }
                >
                  <CheckCheck />
                  Đã đọc tất cả
                </button>
              )}
            </div>
            {feed && !feed.rows.length && <p>Chưa có thông báo mới.</p>}
            <div className="feed38">
              {feed?.rows.map((r) => (
                <button
                  key={r.id}
                  className={r.seen ? "" : "new38"}
                  onClick={() => go(r)}
                >
                  <img src="/icon-192.png" alt="" />
                  <span>
                    <b>{r.title}</b>
                    <small>{r.body}</small>
                    <small>{date(r.created)}</small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
            </div>
          </Modal>,
          document.body,
        )}
    </>
  );
}
