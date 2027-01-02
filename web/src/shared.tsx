import { readRequest } from "./connection";
import { useEffect, useState, ReactNode, useRef } from "react";
import {
  X,
  AlertCircle,
  Loader2,
  FileText,
  FileSpreadsheet,
  FileType2,
} from "lucide-react";

export type Person = {
  id: string;
  name: string;
  account: string;
  role: string;
  enabled: number;
  reset: number;
  permission: string;
};
export type Sheet = {
  table?: {
    start: number;
    end: number;
    next: number;
    columns: string[];
    numbered: boolean;
    device?: string;
    headers?: Record<string, string>;
  };
  name: string;
  path: string;
  rows: number;
  cols: number;
  fields: string[];
  fixed: Record<string, string>;
  skip: string[];
  spans: Record<string, number[]>;
  hints: Record<string, string>;
  formulas: string[];
  boxes: Record<string, number[]>;
};
export type Doc = {
  faults?: number;
  folder?: string;
  folder_name?: string;
  id: string;
  title: string;
  filename: string;
  author: string;
  owner: string;
  editor: string;
  editor_name: string;
  modified: number;
  rev: number;
  closed: number;
  permission: string;
  layout: Sheet[];
  entries: Record<string, Record<string, string>>;
};
export const ext = (name: string) => name.split(".").pop()!.toLowerCase();
export const date = (t: number) =>
  new Date(t).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export const message = (e: any) =>
  e instanceof TypeError
    ? "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại."
    : e.message || "Có lỗi xảy ra.";
export async function api(
  path: string,
  body?: any,
  method?: string,
  blob = false,
) {
  const multi = body instanceof FormData;
  const request = body === undefined && !method ? readRequest : fetch;
  const result = await request("/api/" + path, {
    method: method || (body === undefined ? "GET" : "POST"),
    cache: "no-store",
    headers: {
      "X-DatIMT": "1",
      ...(!multi && body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
    },
    body: body === undefined ? undefined : multi ? body : JSON.stringify(body),
  });
  if (!result.ok) {
    const data = await result.json().catch(() => ({}));
    if (result.status === 401 && path !== "login")
      window.dispatchEvent(new Event("expired"));
    throw Object.assign(
      new Error(data.detail || "Máy chủ chưa phản hồi. Thử lại sau ít giây."),
      data,
      { status: result.status },
    );
  }
  return blob ? result.blob() : result.json();
}
export function useJob() {
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  const pending = useRef(false);
  async function run(fn: () => Promise<unknown>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setErr("");
    try {
      await fn();
    } catch (e) {
      setErr(message(e));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { busy, err, setErr, run };
}
export function Warn({ text }: { text: string }) {
  return text ? (
    <div className="warn" role="alert">
      <AlertCircle size={18} />
      <span>{text}</span>
    </div>
  ) : null;
}
export function Busy({ text = "Đang tải…" }: { text?: string }) {
  return (
    <span className="row">
      <Loader2 className="spin" size={18} />
      {text}
    </span>
  );
}
export function Brand() {
  return (
    <div className="brand">
      <img src="/icon-192.png?v=35" width="44" height="44" alt="" />
      <b>IMT</b> <span>Management</span>
    </div>
  );
}
export function FileIcon({ name }: { name: string }) {
  const type = ext(name);
  const Icon =
    type === "xlsx" ? FileSpreadsheet : type === "pdf" ? FileType2 : FileText;
  return (
    <div className={"file " + type}>
      <Icon size={24} />
    </div>
  );
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <div className="veil">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={"modal " + (wide ? "wide" : "")}
      >
        <header>
          <h2>{title}</h2>
          <button className="icon" onClick={close} aria-label="Đóng">
            <X />
          </button>
        </header>
        <div className="body stack">{children}</div>
      </section>
    </div>
  );
}
export function Username() {
  return (
    <label>
      Tên đăng nhập
      <input
        name="account"
        required
        autoComplete="username"
        minLength={3}
        maxLength={48}
        pattern="[A-Za-z0-9_.\-]{3,48}"
        placeholder="Tên tài khoản"
        title="3–48 ký tự không dấu, không khoảng trắng"
      />
    </label>
  );
}
export function Password({
  label = "Mật khẩu",
  name = "password",
  fresh = false,
}: {
  label?: string;
  name?: string;
  fresh?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        required
        type="password"
        autoComplete={fresh ? "new-password" : "current-password"}
        minLength={fresh ? 10 : 1}
        maxLength={128}
        placeholder={fresh ? "Tối thiểu 10 ký tự" : "Nhập mật khẩu"}
      />
    </label>
  );
}
export function FullName() {
  return (
    <label>
      Họ và tên
      <input
        name="name"
        required
        maxLength={70}
        autoComplete="name"
        placeholder="Tên hiển thị trong biên bản"
      />
    </label>
  );
}
export function col(i: number): string {
  return (
    (i >= 26 ? col(Math.floor(i / 26) - 1) : "") +
    String.fromCharCode(65 + (i % 26))
  );
}
export function describe(s: Sheet, k: string) {
  if (s.hints[k]) return s.hints[k];
  const a = /^([A-Z]+)(\d+)$/.exec(k);
  if (!a) return k;
  const n = Number(a[2]);
  if (
    s.table &&
    n >= s.table.start &&
    n <= s.table.end &&
    s.fixed.A1?.includes("VRV/VRF")
  ) {
    const c = a[1];
    return (
      ((c === "G"
        ? "Nhiệt độ trước (°C)"
        : c === "J"
          ? "Nhiệt độ sau (°C)"
          : s.fixed[c + "6"]) || k) +
      " · dòng " +
      n
    );
  }
  for (let i = 1; i <= s.cols; i++) {
    const v = s.fixed[col(i - 1) + n];
    if (col(i - 1) === a[1]) break;
    if (v && v.endsWith(":") && col(i) === a[1]) return v.slice(0, -1);
  }
  for (let j = n - 1; j >= 1; j--) {
    const label = s.fixed[a[1] + j];
    if (label && !label.endsWith(":") && label !== "ƒx")
      return label + " · dòng " + n;
  }
  return "Ô " + k;
}
