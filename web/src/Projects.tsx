import { usePageState } from "./pageState";
import { ReactNode, useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowDownLeft,
  Boxes,
  Building2,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  FileSpreadsheet,
  Files,
  FolderKanban,
  MapPin,
  Pencil,
  Plus,
  Search,
  Share2,
  Users,
  Wallet,
  FileText,
  ReceiptText,
  CheckCircle2,
  Package,
  ChartNoAxesCombined,
} from "lucide-react";
import {
  api,
  Busy,
  date,
  Modal,
  Person,
  useJob,
  Warn,
  message,
} from "./shared";
import { useRefresh } from "./connection";
import Operations from "./Operations";

type Project = {
  id: string;
  name: string;
  location: string;
  budget?: number;
  team: number;
  docs: number;
  borrowed: number;
  pending: number;
  overdue: number;
};
type Totals = {
  expense: number;
  income: number;
  advance: number;
  refund: number;
  pending: number;
  borrowed: number;
  overdue: number;
  waiting: number;
  returned: number;
};
type Brief = {
  id: string;
  created: number;
  personal: boolean;
  author: string;
  start: string;
  end: string;
  totals: Totals;
};
type Overview = {
  project: Project;
  totals: Totals;
  personal: boolean;
  items: {
    id: string;
    kind: string;
    author: string;
    note: string;
    name: string;
    qty: number;
    unit: string;
    amount: number;
    state: string;
    created: number;
  }[];
};
const money = (v: number) => v.toLocaleString("vi-VN") + " ₫";
const titles: Record<string, string> = {
  loan: "Mượn đồ",
  expense: "Chi mua vật tư",
  advance: "Tạm ứng",
  income: "Thu tiền",
  refund: "Hoàn ứng",
  accepted: "Đã duyệt",
  rejected: "Từ chối",
  pending: "Chờ duyệt",
  out: "Đang mượn",
  returning: "Chờ nhận lại",
  returned: "Đã trả",
};
const day = (d: string) => d.split("-").reverse().join("/");
const normalize = (v: string) =>
  v
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

function Skyline() {
  return (
    <svg className="sky38" viewBox="0 0 260 164" fill="none" aria-hidden="true">
      <defs>
        <pattern
          id="win38"
          width="11"
          height="12"
          patternUnits="userSpaceOnUse"
        >
          <path stroke="#e3f6ff" strokeWidth="3" d="M4 3v6" opacity=".53" />
        </pattern>
        <linearGradient id="blue38" x1="0" x2=".9" y1="0" y2=".8">
          <stop stopColor="#bcf6ff" />
          <stop offset="1" stopColor="#368dfb" />
        </linearGradient>
      </defs>
      <circle cx="163" cy="116" r="95" fill="#68c6ff" opacity=".16" />
      <g stroke="#91dcff" strokeWidth="1" opacity=".6">
        <path d="M1 143h249M46 155h192M85 62h49M140 45h58M40 117V89h33v34M179 74h47v65" />
        <circle cx="205" cy="43" r="2.5" />
        <circle cx="56" cy="60" r="2" />
      </g>
      <path d="M88 144V41l46-23 36 18v108Z" fill="#2861cf" />
      <path d="M88 144V41l46-23v126Z" fill="url(#blue38)" />
      <path d="M137 142V27l27 14v101M92 139V48l37-19v110" fill="url(#win38)" />
      <path d="M155 144V78l37-19 29 15v70Z" fill="#193fa1" />
      <path d="M155 144V78l37-19v85Z" fill="url(#blue38)" />
      <path d="M158 143V83l30-14v74M195 142V67l23 12v63" fill="url(#win38)" />
      <path d="M48 144V106l44-21 32 17v42Z" fill="#1645ad" />
      <path d="M48 144V106l44-21v59Z" fill="#91cdfc" />
      <path d="M51 142v-33l37-18v51M95 141V94l26 13v34" fill="url(#win38)" />
    </svg>
  );
}
function EditProject({
  item,
  close,
  save,
}: {
  item?: Project;
  close: () => void;
  save: (id: string) => void;
}) {
  const { run, busy, err } = useJob();
  const [budget, set] = useState(item?.budget || 0);
  return (
    <Modal title={item ? "Thông tin dự án" : "Tạo dự án"} close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const fields = Object.fromEntries(new FormData(e.currentTarget));
          run(async () => {
            const r = await api(
              item ? "projects/" + item.id : "projects",
              { ...fields, budget },
              item ? "PATCH" : "POST",
            );
            save(r.id);
          });
        }}
      >
        <label>
          Tên dự án
          <input
            autoFocus
            name="name"
            maxLength={90}
            required
            defaultValue={item?.name}
            placeholder="Ví dụ: Bảo dưỡng tòa M1"
          />
        </label>
        <label>
          Địa điểm
          <input
            name="location"
            maxLength={180}
            defaultValue={item?.location}
            placeholder="Số nhà, tên đường, phường, tỉnh hoặc thành phố"
          />
        </label>
        <label>
          Ngân sách dự kiến (đồng)
          <input
            value={budget || ""}
            type="number"
            min={0}
            max={1e15}
            inputMode="numeric"
            onChange={(e) => set(Number(e.target.value))}
            placeholder="Không bắt buộc"
          />
          <small>
            {budget
              ? money(budget)
              : "Chỉ quản lý và quản trị viên xem ngân sách."}
          </small>
        </label>
        {!item && (
          <p>
            Ứng dụng tự tạo thư mục biên bản. Bạn có thể phân công nhân viên
            ngay sau khi tạo.
          </p>
        )}
        <Warn text={err} />
        <button className="primary" disabled={busy}>
          {item ? "Lưu thay đổi" : "Tạo dự án"}
        </button>
      </form>
    </Modal>
  );
}
export function Export({ report: r }: { report: { id: string } }) {
  const { busy, run, err } = useJob();
  const android = (window as any).DatIMTNative;
  const ios = (window as any).webkit?.messageHandlers;
  const isNative = !!(android?.projectReports || ios?.IMTReports);
  function download(fmt: string, share = false) {
    run(async () => {
      if (isNative) {
        const data = { doc: r.id, report: fmt, original: false, share };
        if (android?.projectReports)
          android.exportDocument(JSON.stringify(data));
        else ios.IMTReports.postMessage(data);
        return;
      }
      if (android || ios?.DatIMTNative)
        throw Error(
          "Cập nhật bản cài 3.8 hoặc mở web bằng Chrome hay Safari để tải báo cáo.",
        );
      const f = await api(
        "project-reports/" + r.id + "/" + fmt,
        undefined,
        undefined,
        true,
      );
      const link = document.createElement("a");
      link.href = URL.createObjectURL(f);
      link.download = "IMT-Bao-cao-" + r.id.slice(0, 8) + "." + fmt;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    });
  }
  return (
    <div className="exports38">
      <div className="row wrap">
        <button disabled={busy} onClick={() => download("xlsx")}>
          <FileSpreadsheet />
          Excel
        </button>
        <button disabled={busy} onClick={() => download("pdf")}>
          <Download />
          PDF
        </button>
        {isNative && (
          <button disabled={busy} onClick={() => download("pdf", true)}>
            <Share2 />
            Gửi PDF
          </button>
        )}
      </div>
      <Warn text={err} />
    </div>
  );
}
function Reports({ pid, lead }: { pid: string; lead: boolean }) {
  const [rows, set] = useState<Brief[]>([]),
    [more, next] = useState(false),
    [form, open] = useState(false);
  const { busy, run, err, setErr } = useJob();
  const [depth, rememberDepth] = usePageState("reports." + pid, 0);
  async function load(n = 0) {
    const res = await api("projects/" + pid + "/reports?offset=" + n);
    set((old) => (n ? [...old, ...res.rows] : res.rows));
    next(res.more);
    rememberDepth(n);
    return res.more && res.rows.length > 0;
  }
  useEffect(() => {
    let active = true;
    run(async () => {
      for (let n = 0; active && n <= depth; n += 20) {
        if (!(await load(n))) break;
      }
    });
    return () => {
      active = false;
    };
  }, [pid]);
  return (
    <div className="stack">
      <div className="apart wrap">
        <div>
          <h2>Báo cáo đã lưu</h2>
          <small>
            {lead
              ? "Toàn dự án và báo cáo của nhân viên"
              : "Chỉ gồm các phiếu do bạn lập"}
          </small>
        </div>
        <button
          className="primary"
          disabled={busy}
          onClick={() => {
            setErr("");
            open(true);
          }}
        >
          <Plus />
          Lập báo cáo
        </button>
      </div>
      {!form && <Warn text={err} />}
      {busy && !form && <Busy />}
      {!busy && !rows.length && (
        <div className="blank38">
          <ClipboardList />
          <h2>Chưa có báo cáo</h2>
          <p>Chọn kỳ báo cáo, thêm ghi chú rồi tải Excel hoặc PDF.</p>
        </div>
      )}
      {rows.map((r) => (
        <article className="tile38" key={r.id}>
          <div className="apart wrap">
            <b>
              {r.personal ? "Cá nhân" : "Toàn dự án"} · {r.author}
            </b>
            <small>{date(r.created)}</small>
          </div>
          <p>
            {r.start ? day(r.start) : "Đầu dự án"} –{" "}
            {r.end ? day(r.end) : "Lúc lập báo cáo"}
          </p>
          <div className="amount38">
            <span>
              Đã thu<b>{money(r.totals.income)}</b>
            </span>
            <span>
              Đã chi<b>{money(r.totals.expense)}</b>
            </span>
            <span>
              Chưa trả<b>{r.totals.borrowed} phiếu</b>
            </span>
          </div>
          <Export report={r} />
        </article>
      ))}
      {more && (
        <button disabled={busy} onClick={() => run(() => load(rows.length))}>
          Xem thêm
        </button>
      )}
      {form && (
        <Modal
          title="Lập báo cáo"
          close={() => {
            if (!busy) open(false);
          }}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const body = Object.fromEntries(new FormData(e.currentTarget));
              run(async () => {
                const r = await api("projects/" + pid + "/reports", body);
                set((rows) => [r, ...rows]);
                open(false);
              });
            }}
          >
            <b>{lead ? "Tổng hợp toàn dự án" : "Báo cáo cá nhân"}</b>
            <div className="dates38">
              <label>
                Từ ngày
                <input type="date" name="start" />
              </label>
              <label>
                Đến ngày
                <input type="date" name="end" />
              </label>
            </div>
            <small>
              Để trống để lấy toàn bộ thời gian. Kỳ báo cáo tính theo ngày lập
              phiếu, giờ Việt Nam. Luôn kèm đồ chưa trả đến lúc lập.
            </small>
            <label>
              Ghi chú công việc
              <textarea
                name="note"
                maxLength={1500}
                rows={4}
                placeholder="Kết quả, vướng mắc và việc cần làm tiếp…"
              />
            </label>
            <p>
              Bản đã lưu giữ nguyên số liệu. Khi có phiếu mới, bạn có thể lập
              thêm báo cáo.
            </p>
            <Warn text={err} />
            <button disabled={busy} className="primary">
              {busy ? "Đang tổng hợp…" : "Lưu báo cáo"}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
function OverviewPanel({
  data,
  setTab,
  action,
}: {
  data: Overview;
  setTab: (s: string) => void;
  action: () => void;
}) {
  const { totals: t, project: p } = data;
  const used = p.budget ? Math.round((t.expense / p.budget) * 1000) / 10 : 0;
  return (
    <div className="stack">
      <div className="headline38">
        <div>
          <div className="label38">
            {data.personal ? "Chi của tôi" : "Chi phí đã duyệt"}
          </div>
          <strong>{money(t.expense)}</strong>
          {p.budget ? (
            <>
              <div className="bar38">
                <i style={{ width: Math.min(100, used) + "%" }} />
              </div>
              <span>
                {used.toLocaleString("vi-VN")}% ngân sách ·{" "}
                {t.expense > p.budget ? "Vượt" : "Còn"}{" "}
                {money(Math.abs(p.budget - t.expense))}
              </span>
            </>
          ) : (
            <span>{t.pending} phiếu tài chính chờ duyệt</span>
          )}
        </div>
        <button onClick={action}>
          <FileText />
          Báo cáo dự án
        </button>
      </div>
      <div className="stats38">
        <button onClick={() => setTab("money")}>
          <i>
            <ArrowDownLeft />
          </i>
          <span>
            Đã thu<b>{money(t.income)}</b>
          </span>
        </button>
        <button onClick={() => setTab("money")}>
          <i>
            <Wallet />
          </i>
          <span>
            Tạm ứng<b>{money(t.advance)}</b>
          </span>
        </button>
        <button onClick={() => setTab("money")}>
          <i>
            <ArrowUpRight />
          </i>
          <span>
            Hoàn ứng<b>{money(t.refund)}</b>
          </span>
        </button>
        <button onClick={() => setTab("stock")}>
          <i>
            <Boxes />
          </i>
          <span>
            Chưa trả<b>{t.borrowed} phiếu</b>
          </span>
        </button>
      </div>
      {t.overdue + t.waiting + t.pending > 0 && (
        <div className="needs38">
          {t.overdue > 0 && (
            <button onClick={() => setTab("stock")}>{t.overdue} quá hạn</button>
          )}
          {t.waiting > 0 && (
            <button onClick={() => setTab("stock")}>
              {t.waiting} chờ nhận lại
            </button>
          )}
          {t.pending > 0 && (
            <button onClick={() => setTab("money")}>
              {t.pending} phiếu chờ duyệt
            </button>
          )}
        </div>
      )}
      <article className="tile38">
        <div className="apart wrap">
          <h2>Phiếu gần đây</h2>
          <small>{data.personal ? "Của bạn" : "Cả dự án"}</small>
        </div>
        {!data.items.length && (
          <p>Chưa có phiếu. Chọn Thu chi hoặc Mượn đồ để bắt đầu.</p>
        )}
        {data.items.map((r) => (
          <button
            className="recent38"
            key={r.id}
            onClick={() => setTab(r.kind === "loan" ? "stock" : "money")}
          >
            {r.kind === "loan" ? <Package /> : <ReceiptText />}
            <span className="grow">
              <b>{r.name || r.note}</b>
              <small>
                {titles[r.kind]} · {r.author} · {date(r.created)}
              </small>
            </span>
            <span>
              {r.kind === "loan" ? r.qty + " " + r.unit : money(r.amount)}
              <small>{titles[r.state]}</small>
            </span>
          </button>
        ))}
      </article>
    </div>
  );
}

type Props = {
  me: Person;
  docs: (id: string) => void;
  clock: (p: Project) => void;
  assign: (p: Project, close: () => void) => ReactNode;
};
export default function Projects({ me, docs, clock, assign }: Props) {
  const [list, set] = useState<Project[]>(),
    [pid, select] = usePageState("projects.id", ""),
    [data, show] = useState<Overview>(),
    [tab, change] = usePageState("projects.tab", "summary"),
    [modal, open] = useState(""),
    [error, warn] = useState(""),
    [q, search] = usePageState("projects.search", ""),
    [attention, only] = usePageState("projects.attention", false);
  const seq = useRef(0);
  const lead = me.role !== "member",
    p = list?.find((x) => x.id === pid);
  async function load(id = pid) {
    const ticket = ++seq.current;
    try {
      const [all, info] = await Promise.all([
        api("projects"),
        id
          ? api("projects/" + encodeURIComponent(id))
          : Promise.resolve(undefined),
      ]);
      if (ticket !== seq.current) return;
      set(all);
      show(info);
      warn("");
    } catch (e: any) {
      if (ticket === seq.current) {
        warn(message(e));
        if (e.status === 404 || e.status === 403) {
          change("summary");
          select("");
          set(undefined);
          show(undefined);
          open("");
        }
      }
    }
  }
  useEffect(() => {
    void load();
    return () => {
      seq.current++;
    };
  }, [pid]);
  useRefresh(async () => {
    if (!modal && tab === "summary") await load();
  }, 35000);
  const jump = (id: string) => {
    open("");
    change("summary");
    show(undefined);
    select(id);
    window.scrollTo(0, 0);
  };
  const setTab = (t: string) => {
    change(t);
    if (t === "summary") void load();
  };
  const filtered = (list || []).filter(
    (x) =>
      (!attention || x.pending + x.overdue > 0) &&
      normalize(x.name + " " + x.location).includes(normalize(q.trim())),
  );
  const count = (key: "pending" | "overdue" | "borrowed") =>
    (list || []).reduce((s, x) => s + x[key], 0);
  return (
    <section className="projects38 stack">
      <Warn text={error} />
      {error && <button onClick={() => void load()}>Thử lại</button>}
      {(!list || (pid && !p)) && !error && <Busy />}
      {!pid && list && (
        <>
          <div className="apart wrap">
            <div>
              <div className="eyebrow">
                {lead ? "Điều hành" : "Được phân công"}
              </div>
              <h1>Dự án</h1>
            </div>
            {lead && (
              <button className="primary" onClick={() => open("new")}>
                <Plus />
                Tạo dự án
              </button>
            )}
          </div>
          <div className="hero38">
            <Skyline />
            <div className="label38">
              {lead ? "Toàn bộ dự án" : "Công việc của tôi"}
            </div>
            <strong>{list.length} dự án</strong>
            <div className="heroCounts38">
              <span>
                <b>{count("borrowed")}</b> phiếu mượn mở
              </span>
              <span>
                <b>{count("pending")}</b> chờ duyệt
              </span>
              <span>
                <b>{count("overdue")}</b> quá hạn
              </span>
            </div>
          </div>
          {list.length > 0 && (
            <div className="find38">
              <label>
                <Search />
                <input
                  value={q}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Tìm tên hoặc địa điểm"
                  aria-label="Tìm dự án"
                />
              </label>
              <button aria-pressed={attention} onClick={() => only(!attention)}>
                Cần xử lý
              </button>
            </div>
          )}
          <div className="cards38">
            {filtered.map((x) => (
              <button
                key={x.id}
                onClick={() => jump(x.id)}
                className="tile38 project38"
              >
                <div>
                  <i>
                    <Building2 />
                  </i>
                  <span>
                    <b>{x.name}</b>
                    <small>{x.location || "Chưa ghi địa điểm"}</small>
                  </span>
                  <ChevronRight />
                </div>
                <div>
                  <small>
                    <Files />
                    {x.docs} biên bản
                  </small>
                  <small>
                    <Boxes />
                    {x.borrowed} phiếu mượn mở
                  </small>
                </div>
                {x.pending + x.overdue > 0 && (
                  <div className="needs38">
                    {x.overdue > 0 && <span>{x.overdue} quá hạn</span>}
                    {x.pending > 0 && <span>{x.pending} chờ duyệt</span>}
                  </div>
                )}
              </button>
            ))}
          </div>
          {!filtered.length && (
            <div className="blank38">
              <FolderKanban />
              <h2>{list.length ? "Không có kết quả" : "Chưa có dự án"}</h2>
              <p>
                {list.length
                  ? "Thử bỏ bộ lọc hoặc đổi từ khóa."
                  : lead
                    ? "Tạo dự án để phân công, theo dõi thu chi và đồ mượn."
                    : "Các dự án được giao quyền tạo và sửa sẽ hiển thị ở đây."}
              </p>
            </div>
          )}
        </>
      )}
      {p && (
        <>
          <div className="apart wrap">
            <button className="plain" onClick={() => jump("")}>
              <ArrowLeft />
              Tất cả dự án
            </button>
            {lead && (
              <div className="row">
                <button
                  className="icon"
                  aria-label="Sửa dự án"
                  onClick={() => open("edit")}
                >
                  <Pencil />
                </button>
                <button onClick={() => open("assign")}>
                  <Users />
                  Phân công
                </button>
              </div>
            )}
          </div>
          <div className="apart wrap">
            <div>
              <h1>{p.name}</h1>
              {p.location && (
                <p className="row">
                  <MapPin size={16} />
                  {p.location}
                </p>
              )}
            </div>
            <div className="row wrap">
              <button onClick={() => docs(p.id)}>
                <Files />
                Biên bản ({p.docs})
              </button>
              <button onClick={() => clock(p)}>
                <Clock />
                Chấm công
              </button>
            </div>
          </div>
          <div className="tabs38">
            {[
              ["summary", "Tổng quan"],
              ["money", "Thu chi"],
              ["stock", "Mượn đồ"],
              ["reports", "Báo cáo"],
            ].map(([key, label]) => (
              <button
                aria-pressed={tab === key}
                key={key}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div key={tab} className="page38">
            {tab === "summary" ? (
              data ? (
                <OverviewPanel
                  data={data}
                  setTab={setTab}
                  action={() => setTab("reports")}
                />
              ) : (
                !error && <Busy />
              )
            ) : tab === "reports" ? (
              <Reports pid={pid} lead={lead} />
            ) : (
              <Operations
                scope={pid}
                me={me}
                mode={tab}
                changed={() => void load()}
              />
            )}
          </div>
        </>
      )}
      {modal === "assign" &&
        p &&
        assign(p, () => {
          open("");
          void load();
        })}
      {(modal === "new" || modal === "edit") && (
        <EditProject
          item={modal === "edit" ? p : undefined}
          close={() => open("")}
          save={(id) => {
            if (id === pid) {
              open("");
              void load();
            } else jump(id);
          }}
        />
      )}
    </section>
  );
}
