import { usePageState } from "./pageState";
import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Plus,
  Package,
  ChevronRight,
  ReceiptText,
  Check,
  RefreshCw,
  BellRing,
  Trash2,
  ImagePlus,
  FileDown,
  Boxes,
  FileCheck2,
} from "lucide-react";
import {
  api,
  Person,
  Modal,
  date,
  Warn,
  useJob,
  Busy,
  message,
} from "./shared";
import { useRefresh } from "./connection";
import { reduce } from "./Scan";
import { calendar, refreshAlarms, supportsAlarms } from "./reminders";
type Project = { id: string; name: string };
type Stock = Project & { left: number; stock: number; unit: string };
type Amounts = {
  income: number;
  expense: number;
  advance: number;
  refund: number;
  pending: number;
};
type Line = { name: string; qty: number; price: number };
type Row = {
  id: string;
  kind: string;
  state: string;
  actor: string;
  author: string;
  created: number;
  project_name: string;
  project: string | null;
  amount: number;
  items: Line[];
  note: string;
  due: number;
  qty: number;
  unit: string;
  name: string;
  reviewer: string;
  reason: string;
};
type Info = {
  assets: Stock[];
  projects: Project[];
  summary: (Amounts & Project)[];
  rows: Row[];
  more: boolean;
};
type History = {
  images: { id: string; created: number; phase: string }[];
  events: { created: number; name: string; action: string }[];
};
const labels: Record<string, string> = {
  link: "Gắn dự án",
  loan: "Mượn đồ",
  expense: "Chi mua vật tư",
  income: "Thu tiền",
  advance: "Tạm ứng",
  refund: "Hoàn ứng",
  out: "Đang mượn",
  returning: "Chờ nhận lại",
  returned: "Đã trả",
  pending: "Chờ duyệt",
  accepted: "Đã duyệt",
  rejected: "Từ chối",
  return: "Gửi trả",
};
const vnd = (v: number) => v.toLocaleString("vi-VN") + " ₫";
const nonce = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
const local = (d: Date) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
const line = () => ({ name: "", qty: 1, price: 0 });
const fmt = (r: Row) =>
  r.kind === "loan" ? r.qty + " " + r.unit + " · " + r.name : vnd(r.amount);
const expired = (r: Row) => r.state === "out" && r.due <= Date.now();

function Evidence({
  set,
  receipt,
  optional,
}: {
  set: (f: File) => void;
  receipt: boolean;
  optional: boolean;
}) {
  const [src, show] = useState("");
  useEffect(
    () => () => {
      if (src) URL.revokeObjectURL(src);
    },
    [src],
  );
  const capture = (f?: File) => {
    if (f) {
      set(f);
      show(URL.createObjectURL(f));
    }
  };
  return (
    <div className="proof37">
      <b>
        {receipt ? "Ảnh chứng từ" : "Ảnh vật dụng"}
        {optional ? " (nếu có)" : " *"}
      </b>
      {src && <img src={src} alt="Ảnh đính kèm" />}
      <div className="row wrap">
        <label>
          <Camera />
          {src ? "Chụp lại" : "Chụp ảnh"}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => capture(e.target.files?.[0])}
          />
        </label>
        {receipt && (
          <label>
            <ImagePlus />
            Chọn ảnh
            <input
              type="file"
              accept="image/*"
              onChange={(e) => capture(e.target.files?.[0])}
            />
          </label>
        )}
      </div>
    </div>
  );
}

function Entry({
  mode,
  data,
  project,
  close,
  finish,
}: {
  mode: string;
  data: Info;
  project: string;
  close: () => void;
  finish: (s: string) => void;
}) {
  const [kind, choose] = useState("expense"),
    [items, edit] = useState([line()]),
    [photo, set] = useState<File>(),
    [asset, select] = useState(data.assets.find((a) => a.left)?.id || ""),
    [id] = useState(nonce);
  const { busy, run, err } = useJob();
  const stock = data.assets.find((a) => a.id === asset);
  const money = mode === "money",
    back = mode.startsWith("return/"),
    add = mode === "add";
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);
  const update = (i: number, patch: Partial<Line>) =>
    edit(items.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  return (
    <Modal
      title={
        add
          ? "Nhập vật dụng mới"
          : money
            ? "Lập phiếu dự án"
            : back
              ? "Trả đồ về kho"
              : "Mượn đồ văn phòng"
      }
      close={() => {
        if (!busy) close();
      }}
    >
      <form
        className="stack opform"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          run(async () => {
            if (add)
              await api("ops/assets", {
                ...Object.fromEntries(f),
                stock: Number(f.get("stock")),
              });
            else {
              f.set("id", id);
              if (money) {
                f.set("kind", kind);
                f.set("lines", JSON.stringify(items));
              }
              if (mode === "loan")
                f.set("due", String(new Date(String(f.get("due"))).getTime()));
              if (photo) f.set("file", await reduce(photo));
              else if (!money || kind !== "advance")
                throw Error("Vui lòng đính kèm ảnh.");
              await api(
                "ops/" + (back ? mode.split("/")[1] + "/return" : mode),
                f,
              );
            }
            finish(
              add
                ? "Đã nhập kho."
                : mode === "loan"
                  ? "Đã ghi nhận mượn đồ."
                  : "Đã gửi phiếu chờ duyệt.",
            );
          });
        }}
      >
        {add ? (
          <>
            <label>
              Tên vật dụng / mã tài sản
              <input
                name="name"
                placeholder="Máy khoan · MK01"
                maxLength={100}
                required
              />
            </label>
            <div className="two37">
              <label>
                Số lượng
                <input
                  name="stock"
                  type="number"
                  min={1}
                  max={100000}
                  defaultValue={1}
                  required
                />
              </label>
              <label>
                Đơn vị
                <input name="unit" defaultValue="cái" maxLength={16} required />
              </label>
            </div>
          </>
        ) : money ? (
          <>
            <label>
              Dự án
              <select
                name="project"
                defaultValue={project || data.projects[0]?.id}
                required
              >
                {data.projects
                  .filter((p) => !project || p.id === project)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Loại phiếu
              <select value={kind} onChange={(e) => choose(e.target.value)}>
                {["expense", "advance", "income", "refund"].map((k) => (
                  <option key={k} value={k}>
                    {labels[k]}
                  </option>
                ))}
              </select>
            </label>
            {items.map((item, i) => (
              <div className="line37 stack" key={i}>
                <div className="apart">
                  <b>Dòng {i + 1}</b>
                  {items.length > 1 && (
                    <button
                      type="button"
                      aria-label="Xóa dòng"
                      onClick={() => edit(items.filter((_, n) => n !== i))}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
                <label>
                  {kind === "expense" ? "Tên vật tư" : "Nội dung"}
                  <input
                    required
                    maxLength={130}
                    value={item.name}
                    onChange={(e) => update(i, { name: e.target.value })}
                  />
                </label>
                <div className="two37">
                  <label>
                    Số lượng
                    <input
                      type="number"
                      inputMode="numeric"
                      required
                      min={1}
                      max={1000000}
                      value={item.qty || ""}
                      onChange={(e) =>
                        update(i, { qty: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label>
                    Đơn giá (đồng)
                    <input
                      type="number"
                      inputMode="numeric"
                      required
                      min={1}
                      max={1e12}
                      value={item.price || ""}
                      onChange={(e) =>
                        update(i, { price: Number(e.target.value) })
                      }
                    />
                  </label>
                </div>
                <small>Thành tiền · {vnd(item.qty * item.price)}</small>
              </div>
            ))}
            <button
              type="button"
              disabled={items.length >= 60}
              onClick={() => edit([...items, line()])}
            >
              <Plus />
              Thêm dòng
            </button>
            <div className="apart">
              <b>Tổng phiếu</b>
              <h2>{vnd(total)}</h2>
            </div>
          </>
        ) : back ? (
          <p>
            Chụp ảnh đủ số lượng đã mượn. Kho cập nhật khi quản lý xác nhận nhận
            lại.
          </p>
        ) : (
          <>
            <label>
              Dự án sử dụng
              <select
                name="project"
                defaultValue={project === "none" ? "" : project}
              >
                {(!project || project === "none") && (
                  <option value="">Văn phòng · Chưa gắn dự án</option>
                )}
                {data.projects
                  .filter(
                    (p) => !project || project === "none" || p.id === project,
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Vật dụng
              <select
                name="asset"
                value={asset}
                required
                onChange={(e) => select(e.target.value)}
              >
                {data.assets.map((a) => (
                  <option key={a.id} disabled={!a.left} value={a.id}>
                    {a.name} · còn {a.left} {a.unit}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Số lượng
              <input
                name="qty"
                type="number"
                min={1}
                max={stock?.left}
                defaultValue={1}
                required
              />
            </label>
            <label>
              Hạn trả theo giờ điện thoại
              <input
                name="due"
                type="datetime-local"
                defaultValue={local(new Date(Date.now() + 86400000))}
                required
              />
            </label>
          </>
        )}
        {!add && !back && (
          <label>
            {money ? "Diễn giải / số hóa đơn" : "Mục đích mượn"}
            <input name="note" maxLength={500} required />
          </label>
        )}
        {!add && (
          <Evidence
            set={set}
            receipt={money}
            optional={money && kind === "advance"}
          />
        )}
        <Warn text={err} />
        <button className="primary" disabled={busy}>
          {busy
            ? "Đang lưu…"
            : add
              ? "Lưu vật dụng"
              : mode === "loan"
                ? "Xác nhận mượn"
                : "Gửi duyệt"}
        </button>
      </form>
    </Modal>
  );
}
function Detail({
  r,
  me,
  close,
  finish,
  back,
  projects,
}: {
  projects: Project[];
  r: Row;
  me: Person;
  close: () => void;
  finish: (s: string) => void;
  back: () => void;
}) {
  const [target, attach] = useState("");
  const [data, show] = useState<History>(),
    [note, write] = useState("");
  const { busy, run, err } = useJob();
  const path = "ops/" + r.id;
  useEffect(() => {
    run(async () => show(await api(path + "/history")));
  }, []);
  const decide = (accept: boolean) =>
    run(async () => {
      await api(path + "/review", { accept, note });
      finish(accept ? "Đã xác nhận." : "Đã từ chối phiếu.");
    });
  const mine = me.id === r.actor,
    waiting = ["returning", "pending"].includes(r.state);
  return (
    <Modal title={labels[r.kind]} close={close}>
      <div className="apart wrap">
        <h2>{fmt(r)}</h2>
        <b>{labels[r.state]}</b>
      </div>
      <div>
        <b>
          {r.author} · {r.project_name || "Kho văn phòng"}
        </b>
        <small>{date(r.created)}</small>
        <p>{r.note}</p>
      </div>
      {r.items?.map((i, n) => (
        <div className="apart wrap" key={n}>
          <span>
            {i.name}
            <small>
              {i.qty} × {vnd(i.price)}
            </small>
          </span>
          <b>{vnd(i.qty * i.price)}</b>
        </div>
      ))}
      {r.due && <b>Hạn trả · {date(r.due)}</b>}
      {r.kind === "loan" &&
        !r.project &&
        me.role !== "member" &&
        projects.length > 0 && (
          <div className="line37 stack">
            <label>
              Gắn phiếu vào dự án
              <select value={target} onChange={(e) => attach(e.target.value)}>
                <option value="">Chọn dự án</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={!target || busy}
              onClick={() =>
                run(async () => {
                  if (
                    !confirm(
                      "Gắn vào " +
                        projects.find((p) => p.id === target)?.name +
                        "? Phiếu chỉ được gắn một lần.",
                    )
                  )
                    return;
                  await api(path + "/link", { project: target });
                  finish("Đã gắn phiếu vào dự án.");
                })
              }
            >
              Xác nhận gắn dự án
            </button>
          </div>
        )}
      {r.reason && (
        <p>
          {r.reviewer} · {r.reason}
        </p>
      )}
      {data?.images.map((im) => (
        <div key={im.id}>
          <small>
            {labels[im.phase]} · {date(im.created)}
          </small>
          <a
            href={"/api/" + path + "/photo/" + im.id}
            target="_blank"
            rel="noopener"
          >
            <img
              className="img37"
              src={"/api/" + path + "/photo/" + im.id}
              alt="Chứng từ"
            />
          </a>
        </div>
      ))}
      {data?.events.map((e, i) => (
        <div className="apart wrap" key={i}>
          <b>
            {e.name} · {labels[e.action]}
          </b>
          <small>{date(e.created)}</small>
        </div>
      ))}
      {mine && r.state === "out" && (
        <>
          <button className="primary" onClick={back}>
            <Camera />
            Chụp ảnh trả đồ
          </button>
          {supportsAlarms() ? (
            <button onClick={() => run(() => refreshAlarms(true))}>
              <BellRing />
              Bật nhắc trên máy
            </button>
          ) : (
            <button onClick={() => calendar(r)}>
              <FileDown />
              Thêm hạn vào lịch (.ics)
            </button>
          )}
        </>
      )}
      {waiting && mine && <small>Cần một quản lý khác duyệt phiếu.</small>}
      {data && waiting && !mine && me.role !== "member" && (
        <>
          {r.kind === "advance" && (
            <b>Chỉ duyệt khi đã giao tiền ứng cho nhân viên.</b>
          )}
          <label>
            Ghi chú duyệt
            <input
              value={note}
              maxLength={500}
              placeholder="Bắt buộc nếu từ chối"
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <div className="row wrap">
            <button
              disabled={busy || !note.trim()}
              onClick={() => decide(false)}
            >
              Từ chối
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() => decide(true)}
            >
              <Check />
              {r.kind === "loan" ? "Đã nhận đủ" : "Duyệt phiếu"}
            </button>
          </div>
        </>
      )}
      <Warn text={err} />
    </Modal>
  );
}
function Summary({ a }: { a: Amounts }) {
  return (
    <div className="sum37">
      <small>Chi phí đã duyệt</small>
      <strong>{vnd(a.expense)}</strong>
      <div>
        {[
          ["Tạm ứng", a.advance],
          ["Đã hoàn ứng", a.refund],
          ["Đã thu", a.income],
          ["Ứng − chi − hoàn", a.advance - a.expense - a.refund],
        ].map(([k, v]) => (
          <span key={k}>
            {k}
            <b>{vnd(Number(v))}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
export default function Operations({
  mode,
  me,
  scope = "",
  changed,
}: {
  mode: string;
  me: Person;
  scope?: string;
  changed?: () => void;
}) {
  const key = "board." + mode + "." + scope;
  const [data, show] = useState<Info>(),
    [project, filter] = usePageState(key + ".project", scope),
    [offset, page] = usePageState(key + ".offset", 0),
    [form, open] = useState(""),
    [rowId, inspect] = usePageState<string | undefined>(
      key + ".ticket",
      undefined,
    ),
    [notice, notify] = useState(""),
    [error, warn] = useState("");
  const seq = useRef(0);
  const row = data?.rows.find((item) => item.id === rowId);
  const stock = mode === "stock",
    lead = me.role !== "member";
  const load = async () => {
    const n = ++seq.current;
    try {
      const d = await api(
        "ops/board?mode=" +
          mode +
          "&project=" +
          encodeURIComponent(project) +
          "&offset=" +
          offset,
      );
      if (n === seq.current) {
        if (offset && !d.rows.length) {
          page(0);
          return;
        }
        if (rowId && !d.rows.some((r: Row) => r.id === rowId))
          inspect(undefined);
        show(d);
        warn("");
      }
    } catch (e: any) {
      if (n === seq.current) {
        warn(message(e));
        if ([401, 403, 404].includes(e.status)) show(undefined);
      }
    }
  };
  useEffect(() => {
    show(undefined);
    void load();
    return () => {
      seq.current++;
    };
  }, [project, offset]);
  useRefresh(async () => {
    if (!form && !row) await load();
  }, 30000);
  const finish = (s: string) => {
    const ask = form === "loan";
    open("");
    inspect(undefined);
    notify(s);
    changed?.();
    if (offset) page(0);
    else void load();
    if (stock)
      void refreshAlarms(ask).catch(() =>
        warn("Chưa đồng bộ nhắc trả. Mở lại Kho để kiểm tra."),
      );
  };
  const sum = data?.summary
    .filter((p) => !project || p.id === project)
    .reduce(
      (a, p) => ({
        income: a.income + p.income,
        advance: a.advance + p.advance,
        expense: a.expense + p.expense,
        refund: a.refund + p.refund,
        pending: a.pending + p.pending,
      }),
      { income: 0, advance: 0, expense: 0, refund: 0, pending: 0 },
    );
  return (
    <section className="ops37 stack">
      <div className="apart wrap">
        <div>
          {!scope && (
            <div className="eyebrow">
              {lead ? "Quản lý · Tổng quan" : "Công việc của tôi"}
            </div>
          )}
          {scope ? (
            <h2>{stock ? "Mượn trả" : "Thu chi"}</h2>
          ) : (
            <h1>{stock ? "Kho văn phòng" : "Thu chi dự án"}</h1>
          )}
        </div>
        <div className="row wrap">
          <button
            className="icon"
            aria-label="Làm mới"
            onClick={() => void load()}
          >
            <RefreshCw />
          </button>
          {stock && lead && (
            <button onClick={() => open("add")}>
              <Boxes />
              Nhập kho
            </button>
          )}
          <button
            className="primary"
            disabled={
              stock ? !data?.assets.some((a) => a.left) : !data?.projects.length
            }
            onClick={() => open(stock ? "loan" : "money")}
          >
            <Plus />
            {stock ? "Mượn đồ" : "Lập phiếu"}
          </button>
        </div>
      </div>
      <Warn text={error} />
      {notice && (
        <div role="status" className="ok37">
          {notice}
        </div>
      )}
      {!data && !error && <Busy />}
      {error && project && !scope && (
        <button
          onClick={() => {
            filter("");
            page(0);
          }}
        >
          Tất cả dự án
        </button>
      )}
      {data && (
        <>
          {stock && !scope && (
            <select
              aria-label="Lọc theo dự án"
              value={project}
              onChange={(e) => {
                filter(e.target.value);
                page(0);
              }}
            >
              <option value="">Toàn bộ kho</option>
              <option value="none">Chưa gắn dự án</option>
              {data.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          {stock ? (
            <>
              {!scope && (
                <>
                  <div className="hero37">
                    <div>
                      <small>Vật dụng trong kho</small>
                      <strong>{data.assets.length} loại</strong>
                      <small>
                        {supportsAlarms()
                          ? "Máy sẽ xin phép nhắc khi mượn đồ."
                          : "Mở phiếu mượn để thêm hạn trả vào lịch điện thoại."}
                      </small>
                    </div>
                    <Boxes />
                  </div>
                  <div className="stock37">
                    {data.assets.map((a) => (
                      <div key={a.id}>
                        <Package />
                        <span>
                          <b>{a.name}</b>
                          <small>
                            Còn {a.left} / {a.stock} {a.unit}
                          </small>
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
              {!data.assets.length && (
                <p>
                  {lead
                    ? "Chọn Nhập kho để tạo vật dụng đầu tiên."
                    : "Quản lý chưa nhập vật dụng."}
                </p>
              )}
            </>
          ) : (
            <>
              {!scope && (
                <select
                  aria-label="Dự án"
                  value={project}
                  onChange={(e) => {
                    filter(e.target.value);
                    page(0);
                  }}
                >
                  <option value="">Tất cả dự án</option>
                  {data.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}
              {sum && <Summary a={sum} />}
              <small>
                {lead ? "Tổng hợp toàn dự án." : "Chỉ gồm phiếu của bạn."}{" "}
                {sum?.pending} phiếu chờ duyệt. Tiền ứng và hoàn ứng không cộng
                vào chi phí.
              </small>
              {!data.projects.length && (
                <p>
                  {lead
                    ? "Tạo thư mục chung trong Biên bản và bấm Phân công."
                    : "Cần quyền Tạo và sửa ở thư mục dự án để lập phiếu."}
                </p>
              )}
              {!project && data.summary.length > 0 && (
                <div className="panel">
                  <h2>Báo cáo từng dự án</h2>
                  {data.summary.map((p) => (
                    <button
                      key={p.id}
                      className="item37"
                      onClick={() => {
                        filter(p.id);
                        page(0);
                      }}
                    >
                      <span className="grow">
                        {p.name}
                        <small>{p.pending} chờ duyệt</small>
                      </span>
                      <b>{vnd(p.expense)}</b>
                      <ChevronRight />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          <div className="panel">
            <h2>{stock ? "Sổ mượn trả" : "Sổ thu chi"}</h2>
            {!data.rows.length && (
              <div className="empty37">
                <FileCheck2 />
                <p>Chưa có phiếu nào.</p>
              </div>
            )}
            {data.rows.map((r) => (
              <button
                key={r.id}
                className="item37"
                onClick={() => inspect(r.id)}
              >
                {stock ? <Package /> : <ReceiptText />}
                <span className="grow">
                  {stock ? r.name : labels[r.kind]}
                  <small>
                    {r.author}
                    {stock ? " · " + r.qty + " " + r.unit : ""}
                    {!scope ? " · " + (r.project_name || "Chưa gắn dự án") : ""}
                  </small>
                  <small>
                    {r.due ? "Hạn " + date(r.due) : date(r.created)}
                  </small>
                </span>
                <span className="end37">
                  {!stock && <b>{vnd(r.amount)}</b>}
                  <small
                    className={"state37 " + (expired(r) ? "late" : r.state)}
                  >
                    {expired(r) ? "Quá hạn" : labels[r.state]}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))}
          </div>
          {(offset > 0 || data.more) && (
            <div className="apart">
              <button disabled={!offset} onClick={() => page(offset - 40)}>
                Trang trước
              </button>
              <button disabled={!data.more} onClick={() => page(offset + 40)}>
                Trang sau
              </button>
            </div>
          )}
          {form && (
            <Entry
              mode={form}
              project={project}
              data={data}
              close={() => open("")}
              finish={finish}
            />
          )}
          {row && (
            <Detail
              r={row}
              projects={data.projects}
              me={me}
              close={() => inspect(undefined)}
              finish={finish}
              back={() => {
                inspect(undefined);
                open("return/" + row.id);
              }}
            />
          )}
        </>
      )}
    </section>
  );
}
