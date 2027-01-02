import { usePageState } from "./pageState";
import { useRefresh } from "./connection";
import React, { useEffect, useState, useRef } from "react";
import QRCode from "qrcode";
import {
  ArrowLeft,
  Camera,
  ChevronRight,
  Download,
  History,
  Link,
  LockKeyhole,
  LockKeyholeOpen,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Share2,
  Users,
  ScanLine,
  Check,
  FileDown,
} from "lucide-react";
import {
  api,
  Busy,
  col,
  date,
  describe,
  Doc,
  ext,
  FileIcon,
  message,
  Modal,
  Person,
  Sheet,
  useJob,
  Warn,
} from "./shared";
import Scan from "./Scan";
import { Faults } from "./Fieldwork";
import { Positions, pos } from "./Pdf";

function Workbook({
  s,
  fields,
  edit,
  disabled,
}: {
  s: Sheet;
  fields: Record<string, string>;
  edit: (k: string) => void;
  disabled: boolean;
}) {
  const skip = new Set(s.skip),
    editable = new Set(s.fields);
  return (
    <div className="gridwrap">
      <table>
        <thead>
          <tr>
            <th />
            {Array.from({ length: s.cols }, (_, i) => (
              <th key={i}>{col(i)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: s.rows }, (_, j) => (
            <tr key={j} data-line={j + 1}>
              <th>{j + 1}</th>
              {Array.from({ length: s.cols }, (_, i) => {
                const k = col(i) + (j + 1);
                if (skip.has(k)) return null;
                const [r, c] = s.spans[k] || [1, 1];
                const value = fields[k] || "";
                return (
                  <td
                    key={k}
                    rowSpan={r}
                    colSpan={c}
                    className={
                      editable.has(k)
                        ? "editable"
                        : j === 0
                          ? "titlecell"
                          : "fixed"
                    }
                  >
                    {editable.has(k) ? (
                      <button
                        title={k + " · " + describe(s, k)}
                        aria-label={"Ô " + k}
                        disabled={disabled}
                        onClick={() => edit(k)}
                        className={value ? "filled" : ""}
                      >
                        {value || s.hints[k] || <span>{k}</span>}
                      </button>
                    ) : (
                      s.fixed[k]
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Share({
  path,
  close,
  refresh,
}: {
  path: string;
  close: () => void;
  refresh: () => Promise<void>;
}) {
  const [people, set] = useState<Person[]>([]),
    [qr, code] = useState(""),
    [copied, show] = useState(false);
  const { busy, err, run } = useJob();
  async function load() {
    set(await api(path + "/members"));
  }
  useEffect(() => {
    run(load);
    QRCode.toDataURL(location.href, { width: 160, margin: 1 }).then(code);
  }, []);
  return (
    <Modal title="Cùng làm biên bản" close={close}>
      <div className="row qr">
        {qr && <img src={qr} alt="Mã QR mở biên bản" />}
        <div className="stack">
          <p>Người mở liên kết cần đăng nhập và có quyền truy cập.</p>
          <button
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(location.href);
                show(true);
              })
            }
          >
            <Link />
            {copied ? "Đã sao chép" : "Sao chép liên kết"}
          </button>
        </div>
      </div>
      <b>Quyền của thành viên</b>
      <small>
        Quản trị viên và người tạo luôn có quyền quản lý. Người chỉ xem có thể
        tải bản sao.
      </small>
      <Warn text={err} />
      {!people.length && !busy && (
        <p>
          Chưa có thành viên khác. Quản trị viên có thể tạo tài khoản trong mục
          Thành viên.
        </p>
      )}
      {people.map((p) => (
        <div className="apart" key={p.id}>
          <div>
            <b>{p.name}</b>
            <small>{p.account}</small>
          </div>
          <select
            aria-label={"Quyền của " + p.name}
            disabled={busy}
            value={p.permission || "none"}
            onChange={(e) => {
              const permission = e.target.value;
              run(async () => {
                await api(path + "/members", { person: p.id, permission });
                await load();
                await refresh();
              });
            }}
          >
            <option value="none">Không chia sẻ</option>
            <option value="view">Chỉ xem</option>
            <option value="edit">Cùng sửa</option>
          </select>
        </div>
      ))}
    </Modal>
  );
}
function Export({
  doc,
  path,
  close,
}: {
  doc: Doc;
  path: string;
  close: () => void;
}) {
  const { busy, err, run } = useJob();
  const [file, ready] = useState<File>();
  const filename =
    doc.title.replace(/[\\/:*?"<>|]/g, "_") + "." + ext(doc.filename);
  useEffect(() => {
    run(async () => {
      const blob = await api(path + "/download", undefined, undefined, true);
      ready(new File([blob], filename, { type: blob.type }));
    });
  }, []);
  const bridge = (window as any).DatIMTNative;
  const ios = (window as any).webkit?.messageHandlers?.DatIMTNative;
  function nativeFile(original: boolean, share: boolean) {
    const data = { doc: doc.id, original, share };
    if (bridge) bridge.exportDocument(JSON.stringify(data));
    else ios.postMessage(data);
  }
  function download() {
    if (bridge || ios) return nativeFile(false, false);

    if (!file) return;
    const url = URL.createObjectURL(file),
      a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  const canShare =
    file && (bridge || ios || navigator.canShare?.({ files: [file] }));
  return (
    <Modal title="Xuất biên bản" close={close}>
      <div className="row">
        <FileIcon name={filename} />
        <b>{filename}</b>
      </div>
      <Warn text={err} />
      {busy && <Busy text="Đang tạo tệp…" />}
      <button className="primary" onClick={download} disabled={!file}>
        <Download />
        Tải bản đã điền
      </button>
      {canShare ? (
        <button
          onClick={() =>
            run(async () => {
              try {
                if (bridge || ios) return nativeFile(false, true);
                await navigator.share({ files: [file!], title: filename });
              } catch (e: any) {
                if (e.name !== "AbortError") throw e;
              }
            })
          }
        >
          <Share2 />
          Chia sẻ qua ứng dụng
        </button>
      ) : (
        <p>
          Trên thiết bị này, hãy tải tệp rồi mở bằng ứng dụng phù hợp hoặc đính
          kèm vào Zalo, Gmail.
        </p>
      )}
      <small>
        Tệp đã gửi là bản sao tại thời điểm xuất. Dùng “Cùng làm” để chia sẻ bản
        đang cập nhật.
      </small>
      <a
        className="link"
        href={"/api/" + path + "/download?original=true"}
        onClick={(e) => {
          if (bridge || ios) {
            e.preventDefault();
            nativeFile(true, false);
          }
        }}
        download
      >
        Tải mẫu gốc
      </a>
    </Modal>
  );
}
function Timeline({ path, close }: { path: string; close: () => void }) {
  const [list, set] = useState<any[]>([]);
  const { busy, err, run } = useJob();
  useEffect(() => {
    run(async () => set(await api(path + "/history")));
  }, []);
  return (
    <Modal title="Lịch sử thay đổi" close={close}>
      <Warn text={err} />
      {busy && <Busy />}
      {list.map((item) => (
        <div className="event" key={item.rev}>
          <b>
            {item.name} · {item.action}
          </b>
          <small>
            Bản {item.rev} · {date(item.created)}
          </small>
          {item.changes.cells && (
            <details>
              <summary>
                Trang {item.changes.sheet + 1} ·{" "}
                {Object.keys(item.changes.cells).length} ô
              </summary>
              {Object.entries(item.changes.cells).map(([k, v]: any) => (
                <p key={k}>
                  <b>{k}</b> {v[0] || "Trống"} → {v[1] || "Trống"}
                </p>
              ))}
            </details>
          )}
        </div>
      ))}
    </Modal>
  );
}
type Cell = { rows: number; key: string; value: string; initial: string };
export default function Editor({
  id,
  home,
  ai,
}: {
  id: string;
  home: () => void;
  ai: boolean;
}) {
  const path = "docs/" + id;
  const [doc, set] = useState<Doc>(),
    [index, tab] = usePageState("editor.sheet", 0),
    [modal, show] = useState(""),
    [cell, edit] = useState<Cell>(),
    [offline, warn] = useState(""),
    [info, notify] = useState("");
  const { err, busy, run, setErr } = useJob();
  const [cards, view] = usePageState(
    "editor.cards",
    () => window.matchMedia("(max-width: 780px)").matches,
  );
  const [target, focus] = useState(0),
    [rowEdit, rowOpen] = useState<{
      n: number;
      base: Record<string, string>;
      rows: number;
    } | null>(null);
  function reveal(n: number) {
    focus(n);
    setTimeout(
      () =>
        document
          .querySelector('[data-line="' + n + '"]')
          ?.scrollIntoView({ behavior: "smooth", block: "center" }),
      180,
    );
  }
  const last = useRef(0),
    seq = useRef(0);
  const active = useRef(false);
  const writable = useRef(false);
  async function load(poll = false) {
    if (poll && active.current) return;
    active.current = true;
    const ticket = ++seq.current;
    try {
      const next = await api(
        path + (poll && last.current ? "?since=" + last.current : ""),
      );
      if (ticket !== seq.current) return;
      if (next.same && next.permission) {
        set((previous) =>
          previous && previous.permission !== next.permission
            ? { ...previous, permission: next.permission }
            : previous,
        );
      }
      const allowed = next.permission !== "view" && !next.closed;
      if (writable.current && !allowed) {
        edit(undefined);
        rowOpen(null);
        show("");
      }
      writable.current = allowed;
      if (!next.same && next.rev >= last.current) {
        tab((previous) => (next.layout[previous] ? previous : 0));
        set(next);
        last.current = next.rev;
      }
      warn("");
    } catch (e: any) {
      if (ticket !== seq.current) return;
      if (e.status === 404 || e.status === 403) {
        set(undefined);
        last.current = 0;
        rowOpen(null);
        show("");
        edit(undefined);
      }
      warn(message(e));
    } finally {
      if (ticket === seq.current) active.current = false;
    }
  }
  useEffect(() => {
    void load();
    return () => {
      seq.current++;
    };
  }, []);
  useRefresh(() => load(true), 5000);
  useEffect(() => {
    if (info) {
      const t = setTimeout(() => notify(""), 3500);
      return () => clearTimeout(t);
    }
  }, [info]);
  if (!doc)
    return (
      <div className="empty">
        <button onClick={home}>
          <ArrowLeft />
          Biên bản
        </button>
        {offline ? (
          <>
            <Warn text={offline} />
            <button onClick={() => load()}>Thử lại</button>
          </>
        ) : (
          <Busy />
        )}
      </div>
    );
  const s = doc.layout[index],
    fields = doc.entries[index] || {};
  const canOwner = doc.permission === "owner",
    canWrite = doc.permission !== "view" && !doc.closed;
  const pdf = s.path === "pdf",
    xlsx = ext(doc.filename) === "xlsx";
  function open(k: string) {
    setErr("");
    edit({
      rows: s.rows,
      key: k,
      initial: fields[k] || "",
      value: fields[k] || "",
    });
  }
  function close() {
    show("");
    setErr("");
    edit(undefined);
  }
  async function save(
    values: Record<string, string>,
    initial?: Record<string, string>,
    event?: string,
    reviewed = false,
  ) {
    try {
      const receipt = await api(
        path,
        {
          sheet: index,
          rows: rowEdit?.rows ?? cell?.rows ?? s.rows,
          event,
          reviewed,
          values,
          before:
            initial ||
            Object.fromEntries(Object.keys(values).map((k) => [k, ""])),
          source: event ? "ai" : "manual",
        },
        "PATCH",
      );
      notify(
        receipt.destination
          ? "Đã nối dòng " +
              receipt.destination.join(" – ") +
              " · Bản " +
              receipt.rev
          : receipt.saved === 0
            ? "Không có giá trị thay đổi"
            : "Đã lưu " +
              (receipt.saved ?? Object.keys(values).length) +
              " ô · Bản " +
              receipt.rev,
      );
      await load();
      if (receipt.destination) reveal(receipt.destination[1]);
    } catch (e: any) {
      if (e.status === 409) {
        await load();
        if (e.conflicts)
          throw Error(
            "Ô " +
              e.conflicts.join(", ") +
              " vừa được người khác sửa. " +
              (!event
                ? "Chọn giá trị bên dưới."
                : "Bỏ chọn các ô này hoặc đọc lại trước khi lưu."),
          );
      }
      throw e;
    }
  }
  const vrv =
    !!s.table &&
    s.fixed.A1?.includes("VRV/VRF") &&
    s.fixed.L6 === "Dòng điện (A)";
  const table = s.table;
  const lineKeys = (n: number) => (table?.columns || []).map((c) => c + n);
  function editRow(n: number) {
    setErr("");
    rowOpen({ n, base: { ...fields }, rows: s.rows });
  }
  function addRow() {
    if (!table || !doc) return;
    run(async () => {
      const res = await api(path + "/row", { sheet: index, rev: doc.rev });
      await load();
      setErr("");
      rowOpen({
        n: res.row,
        base: { ...fields },
        rows: s.rows + Number(res.row > table.end),
      });
    });
  }
  const changed = cell && (fields[cell.key] || "") !== cell.initial;
  return (
    <div className="stack editor">
      <div className="apart wrap">
        <button className="plain back" onClick={home}>
          <ArrowLeft />
          Biên bản
        </button>
        <div className="row sync">
          <i className={offline ? "off" : ""} />
          {offline ? "Mất kết nối" : "Bản " + doc.rev + " · " + doc.editor_name}
          <button title="Tải lại" className="icon" onClick={() => load()}>
            <RefreshCw size={16} />
          </button>
        </div>
      </div>
      <div className="apart wrap">
        <div className="row">
          <FileIcon name={doc.filename} />
          <div>
            <small>{doc.folder_name}</small>
            <h1>{doc.title}</h1>
            <small>
              {doc.closed
                ? "Đã chốt"
                : doc.permission === "view"
                  ? "Chỉ xem"
                  : "Đang làm"}{" "}
              · {date(doc.modified)}
            </small>
          </div>
        </div>
        <div className="row wrap actions">
          {canOwner && !doc.folder && (
            <button onClick={() => show("share")}>
              <Users />
              Cùng làm
            </button>
          )}
          <button onClick={() => show("export")}>
            <FileDown />
            Xuất tệp
          </button>
          {canWrite && (
            <button
              disabled={!ai || !s.fields.length}
              className="primary"
              onClick={() => show("scan")}
            >
              <Camera />
              Chụp / đọc AI
            </button>
          )}
        </div>
      </div>
      <Warn text={offline || (!modal && !cell ? err : "")} />
      {!ai && <Warn text="Chưa có khóa Gemini. Bạn vẫn có thể nhập tay." />}
      <section className="panel sheet">
        <div className="apart wrap pad">
          <div className="row">
            <select
              aria-label="Trang"
              value={index}
              onChange={(e) => {
                focus(0);
                tab(+e.target.value);
              }}
            >
              {doc.layout.map((l, i) => (
                <option key={i} value={i}>
                  {l.name}
                </option>
              ))}
            </select>
            <small>{Object.keys(fields).length} ô đã điền</small>
          </div>
          <div className="row wrap">
            {pdf && canWrite && canOwner && (
              <button onClick={() => show("pos")}>
                <ScanLine />
                Đặt ô PDF
              </button>
            )}
            <button onClick={() => show("faults")}>
              <Camera />
              Ảnh lỗi máy{doc.faults ? " · " + doc.faults : ""}
            </button>
            <button onClick={() => show("history")}>
              <History />
              Lịch sử
            </button>
            {canOwner && (
              <button onClick={() => show("lock")}>
                {doc.closed ? (
                  <>
                    <LockKeyholeOpen />
                    Mở lại
                  </>
                ) : (
                  <>
                    <LockKeyhole />
                    Chốt
                  </>
                )}
              </button>
            )}
          </div>
        </div>
        {table && (
          <div className="tablebar">
            <div className="switch32">
              <button className={cards ? "on" : ""} onClick={() => view(true)}>
                Từng dòng
              </button>
              <button
                className={!cards ? "on" : ""}
                onClick={() => view(false)}
              >
                Bảng Excel
              </button>
            </div>
            {canWrite && (
              <button className="soft32" disabled={busy} onClick={addRow}>
                <Plus />
                Thêm dòng
              </button>
            )}
          </div>
        )}
        {table && cards ? (
          <div className="lines32">
            <div className="apart">
              <b>
                {vrv ? "Thiết bị" : "Dữ liệu"} · {table.next - table.start} dòng
              </b>
              <small>Tiếp theo · dòng {table.next}</small>
            </div>
            {table.next === table.start && (
              <div className="empty">
                <ScanLine />
                <b>Chưa có dữ liệu theo dòng</b>
                <small>Nhập trực tiếp hoặc chụp ảnh để bắt đầu.</small>
              </div>
            )}
            {Array.from({ length: table.next - table.start }, (_, i) => {
              const n = table.start + i;
              const pairs = vrv
                ? [
                    ["G", "Trước · °C"],
                    ["J", "Sau · °C"],
                    ["K", "Gió · m/s"],
                    ["L", "Dòng · A"],
                  ]
                : table.columns
                    .slice(0, 6)
                    .map((c) => [
                      c,
                      table.headers?.[c] || s.fixed[c + (table.start - 1)] || c,
                    ]);
              return (
                <button
                  key={n}
                  data-line={n}
                  className={"line32 " + (n === target ? "recent" : "")}
                  onClick={() => editRow(n)}
                >
                  <div className="apart">
                    <b>
                      {vrv
                        ? fields["D" + n] || "Thiết bị " + (i + 1)
                        : "Dòng " + n}
                    </b>
                    <span>
                      {n === target ? "Vừa lưu · " : ""}
                      {vrv ? "Dòng " + n : "Chi tiết"}{" "}
                      <ChevronRight size={15} />
                    </span>
                  </div>
                  {vrv && (
                    <small>
                      Tầng {fields["B" + n] || "—"} ·{" "}
                      {fields["C" + n] || "Chưa có vị trí"} ·{" "}
                      {fields["F" + n] || "Chưa có kiểu máy"}
                    </small>
                  )}
                  <div className={vrv ? "meters" : "pairs32"}>
                    {pairs.map(([c, label]) => (
                      <div key={c}>
                        <small>{label}</small>
                        <strong>{fields[c + n] || "—"}</strong>
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
            <button className="plain" onClick={() => view(false)}>
              Xem tiêu đề, ghi chú và toàn bộ ô trong bảng
            </button>
          </div>
        ) : (
          <>
            {canWrite && (
              <div className="strip">
                <Pencil size={14} />
                {!s.fields.length
                  ? "Hãy để người tạo hoặc quản trị viên đặt ô trên PDF trước khi đọc."
                  : "Chạm vào ô cần nhập hoặc sửa. Mỗi lần lưu sẽ cập nhật cho cả nhóm."}
              </div>
            )}
            {xlsx ? (
              <Workbook
                s={s}
                fields={fields}
                edit={open}
                disabled={!canWrite}
              />
            ) : (
              <div className={pdf ? "split pad" : "pad"}>
                {pdf && (
                  <div className="pdf">
                    <img
                      src={"/api/" + path + "/page/" + index}
                      alt="Trang PDF"
                    />
                    {s.fields.map((k) => (
                      <button
                        key={k}
                        title={s.hints[k]}
                        style={pos(s.boxes[k])}
                        disabled={!canWrite}
                        onClick={() => open(k)}
                      >
                        {fields[k] || s.hints[k]}
                      </button>
                    ))}
                  </div>
                )}
                <div className={"fieldlist " + (pdf ? "" : "word")}>
                  {s.fields.map((k) => (
                    <button
                      key={k}
                      disabled={!canWrite}
                      onClick={() => open(k)}
                    >
                      <small>{s.hints[k] || k}</small>
                      <b>{fields[k] || "Chưa điền"}</b>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>
      {rowEdit && table && (
        <Modal
          title={"Dòng " + rowEdit.n}
          close={() => {
            rowOpen(null);
            setErr("");
          }}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const pairs = lineKeys(rowEdit.n)
                .map((k) => [k, String(data.get(k) || "").trim()])
                .filter(([k, v]) => v !== (rowEdit.base[k] || ""));
              if (!pairs.length) {
                setErr("Hãy nhập dữ liệu cần lưu.");
                return;
              }
              run(async () => {
                await save(
                  Object.fromEntries(pairs),
                  Object.fromEntries(
                    pairs.map(([k]) => [k, rowEdit.base[k] || ""]),
                  ),
                );
                rowOpen(null);
                reveal(rowEdit.n);
              });
            }}
          >
            <div className="entry32">
              {lineKeys(rowEdit.n).map((k) => {
                const c = k.replace(/\d+$/, ""),
                  title = vrv
                    ? c === "G"
                      ? "Nhiệt độ trước (°C)"
                      : c === "J"
                        ? "Nhiệt độ sau (°C)"
                        : s.fixed[c + "6"]
                    : s.fixed[c + (table.start - 1)];
                return (
                  <label key={k}>
                    {title || c}
                    <input
                      name={k}
                      maxLength={2000}
                      readOnly={!canWrite}
                      defaultValue={
                        rowEdit.base[k] ??
                        (c === "A" && table.numbered
                          ? String(rowEdit.n - table.start + 1)
                          : "")
                      }
                      placeholder={k}
                    />
                  </label>
                );
              })}
            </div>
            <Warn text={err} />
            {canWrite && (
              <button className="primary stick32" disabled={busy}>
                <Save />
                Lưu dòng
              </button>
            )}
          </form>
        </Modal>
      )}
      {info && (
        <div className="notice">
          <Check size={17} />
          {info}
        </div>
      )}
      {modal === "share" && <Share path={path} close={close} refresh={load} />}
      {modal === "export" && <Export path={path} doc={doc} close={close} />}
      {modal === "history" && <Timeline path={path} close={close} />}
      {modal === "pos" && (
        <Positions
          path={path}
          index={index}
          s={s}
          rev={doc.rev}
          refresh={load}
          close={close}
        />
      )}
      {modal === "faults" && (
        <Faults
          doc={doc}
          index={index}
          canWrite={canWrite}
          close={close}
          refresh={load}
        />
      )}
      {modal === "scan" && (
        <Scan path={path} s={s} index={index} close={close} save={save} />
      )}
      {modal === "lock" && (
        <Modal
          title={doc.closed ? "Mở lại biên bản?" : "Chốt biên bản?"}
          close={close}
        >
          <p>
            {doc.closed
              ? "Các thành viên có quyền sửa sẽ tiếp tục nhập liệu được."
              : "Mọi người vẫn có thể xem và xuất tệp. Cần mở lại để thay đổi nội dung."}
          </p>
          <Warn text={err} />
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api(path + "/status", {
                  rev: doc.rev,
                  closed: !doc.closed,
                });
                await load();
                close();
              })
            }
          >
            Xác nhận
          </button>
        </Modal>
      )}
      {cell && (
        <Modal title={cell.key + " · " + describe(s, cell.key)} close={close}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await save(
                  { [cell.key]: cell.value },
                  { [cell.key]: cell.initial },
                );
                close();
              });
            }}
          >
            <label>
              Nội dung ô
              <textarea
                autoFocus
                rows={4}
                value={cell.value}
                maxLength={2000}
                onChange={(e) => edit({ ...cell, value: e.target.value })}
              />
            </label>
            <Warn text={err} />
            {changed && (
              <>
                <p className="tip">
                  Giá trị mới của nhóm là “{fields[cell.key] || "Trống"}”.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    edit({ ...cell, initial: fields[cell.key] || "" });
                    setErr("");
                  }}
                >
                  Cho phép thay bằng nội dung của tôi
                </button>
                <button type="button" onClick={close}>
                  Giữ giá trị của nhóm
                </button>
              </>
            )}
            <button
              disabled={busy || !canWrite || !!changed}
              className="primary"
            >
              <Save />
              Lưu ô
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
