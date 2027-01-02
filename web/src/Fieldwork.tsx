import { usePageState } from "./pageState";
import { useEffect, useState, useRef } from "react";
import {
  Camera,
  MapPin,
  Users,
  Clock,
  Check,
  ArrowRight,
  ImagePlus,
  RefreshCw,
  ClipboardCheck,
} from "lucide-react";
import { api, Modal, Busy, useJob, Warn, Doc } from "./shared";
import { useRefresh } from "./connection";
import { reduce } from "./Scan";
import "./field.css";
type Staff = { id: string; name: string };
type Ticket = {
  id: string;
  created: number;
  action: string;
  site: string;
  project_name?: string;
  author: string;
  ai_count: number | null;
  city?: string;
  ward?: string;
  country?: string;
  gps_note?: string;
  counts?: (number | null)[];
  points?: [number, number][];
  ai_note: string;
  state: string;
  members: Staff[];
  note: string;
  reviewed: number;
  manager: string;
  decision: string;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  address?: string;
  address_source?: string;
  zone?: string;
  needs_location_check?: boolean;
  reference_age?: number;
};
type Fault = {
  id: string;
  author: string;
  note: string;
  machine: string;
  created: number;
  sheet_name: string;
  line_no: number;
};
const time = (v: number) =>
  new Date(v).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    timeStyle: "medium",
    dateStyle: "short",
  });
const states: Record<string, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Từ chối",
};
function locate(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    const gps = navigator.geolocation;
    if (!gps) {
      reject(Error("Thiết bị chưa hỗ trợ vị trí."));
      return;
    }
    let best: GeolocationPosition | undefined;
    let id: number | undefined,
      finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      clearTimeout(fallback);
      if (id !== undefined) gps.clearWatch(id);
      if (best && Math.abs(Date.now() - best.timestamp) < 30000) resolve(best);
      else
        reject(
          Error(
            "Không lấy được GPS mới. Bật vị trí chính xác, cho phép ứng dụng truy cập rồi thử lại.",
          ),
        );
    };
    const timer = window.setTimeout(done, 12000);
    function sample(pos: GeolocationPosition) {
      if (finished) return;
      if (
        pos.coords.accuracy > 0 &&
        pos.coords.accuracy <= 100000 &&
        Math.abs(Date.now() - pos.timestamp) < 30000 &&
        (!best || pos.coords.accuracy < best.coords.accuracy)
      )
        best = pos;
      if (best && best.coords.accuracy <= 15) done();
    }
    // Fall back to the device's lower-power positioning when the precise
    // request cannot produce a fix indoors. Coordinates stay in IMT.
    const fallback = window.setTimeout(() => {
      if (!finished)
        gps.getCurrentPosition(sample, () => {}, {
          enableHighAccuracy: false,
          maximumAge: 0,
          timeout: 7000,
        });
    }, 2500);
    id = gps.watchPosition(
      sample,
      (error) => {
        if (error.code === 1 || error.code === 3) done();
      },
      { enableHighAccuracy: true, timeout: 11500, maximumAge: 0 },
    );
  });
}

function CrewPhoto({ a, preview = false }: { a: Ticket; preview?: boolean }) {
  const [mode, setMode] = useState(preview ? "stamp" : "original");
  const [big, zoom] = useState(false);
  const path = "/api/attendance/" + a.id + "/photo";
  const [failed, fail] = useState(false);
  return (
    <div className="crew36">
      <div className="modes36" aria-label="Chế độ xem ảnh">
        {(
          [
            ["stamp", "Giờ và vị trí"],
            ["original", "Ảnh nhóm"],
            ["points", "Kiểm đếm"],
          ] as const
        )
          .filter(([k]) => k !== "points" || !!a.points?.length)
          .map(([k, label]) => (
            <button
              key={k}
              aria-pressed={mode === k}
              onClick={() => {
                fail(false);
                setMode(k);
              }}
            >
              {label}
            </button>
          ))}
      </div>
      <button
        type="button"
        className={"frame36" + (big ? " large" : "")}
        aria-label="Phóng to hoặc thu nhỏ ảnh nhóm"
        onClick={() => zoom(!big)}
      >
        <span className="scene36">
          <img
            loading="lazy"
            key={mode === "stamp" ? "stamp" : "raw"}
            src={path + (mode === "stamp" ? "?stamp=true" : "")}
            alt="Ảnh nhóm tại công trình"
            onLoad={() => fail(false)}
            onError={() => fail(true)}
          />
          {!failed &&
            mode === "points" &&
            a.points?.map(([x, y], i) => (
              <span
                key={i}
                className="dot36"
                style={{ left: x / 10 + "%", top: y / 10 + "%" }}
              >
                {i + 1}
              </span>
            ))}
        </span>
      </button>
      {failed && (
        <Warn text="Ảnh chưa tải được. Kiểm tra mạng rồi chọn lại chế độ xem." />
      )}
      {mode === "points" && (
        <small>
          Các số là vị trí AI gợi ý ở lượt hai. Kiểm tra người bị bỏ sót hoặc
          đánh dấu trùng.
        </small>
      )}
      {a.counts && (
        <div className="passes36">
          <span>
            Lượt 1 <b>{a.counts[0] ?? "—"}</b>
          </span>
          <span>
            Lượt 2 <b>{a.counts[1] ?? "—"}</b>
          </span>
          <b className={a.ai_count === null ? "review36" : ""}>
            {a.ai_count === null ? "Cần đối chiếu" : "Khớp hai lượt"}
          </b>
        </div>
      )}
    </div>
  );
}
function Evidence({ src }: { src: string }) {
  const [big, zoom] = useState(false);
  return (
    <button
      type="button"
      className={"proof " + (big ? "large" : "")}
      onClick={() => zoom(!big)}
      aria-label="Phóng to hoặc thu nhỏ ảnh"
    >
      <img src={src} loading="lazy" alt="Ảnh hiện trường" />
    </button>
  );
}
function Position({ a }: { a: Ticket }) {
  return (
    <div className="place36">
      <b className="row">
        <MapPin />
        {a.project_name || a.site}
      </b>
      {a.zone && <span>Khu vực tự khai · {a.zone}</span>}
      {a.address && (
        <span>
          {a.address_source === "project" ? "Địa chỉ dự án" : "Địa chỉ tự khai"}{" "}
          · {a.address}
        </span>
      )}
      {a.city && (
        <b>
          {a.reference_age ? "Điểm tham chiếu · " : "Vị trí máy đo · "}
          {[a.ward, a.city, a.country].filter(Boolean).join(", ")}
        </b>
      )}
      {a.needs_location_check && (
        <strong className="check39">Cần xác minh vị trí</strong>
      )}
      {a.lat != null && a.lng != null && a.accuracy != null && (
        <details>
          <summary>
            {a.reference_age
              ? "Đo trước khi xuống hầm · " + a.reference_age + " giây trước"
              : "Chi tiết định vị"}{" "}
            · ±{Math.ceil(a.accuracy)} m
          </summary>
          <small>
            {a.lat.toFixed(6)}, {a.lng.toFixed(6)}
          </small>
        </details>
      )}
      {a.gps_note && <small className="review36">{a.gps_note}</small>}
    </div>
  );
}
function Decision({ a, reload }: { a: Ticket; reload: () => Promise<void> }) {
  const [note, write] = useState("");
  const { err, run, busy } = useJob();
  function decide(state: string) {
    run(async () => {
      await api("attendance/" + a.id + "/review", { note, state });
      await reload();
    });
  }
  return (
    <div className="stack verdict">
      <input
        value={note}
        maxLength={500}
        placeholder={
          a.needs_location_check
            ? "Cách xác minh vị trí hoặc lý do từ chối"
            : "Ý kiến duyệt hoặc lý do từ chối"
        }
        onChange={(e) => write(e.target.value)}
      />
      <div className="row">
        <button
          disabled={busy || !note.trim()}
          onClick={() => decide("rejected")}
        >
          Từ chối
        </button>
        <button
          className="primary"
          disabled={busy || (!!a.needs_location_check && !note.trim())}
          onClick={() => decide("approved")}
        >
          <Check />
          Duyệt {a.members.length} người
        </button>
      </div>
      <Warn text={err} />
    </div>
  );
}
export function Attendance({
  admin,
  initial,
}: {
  admin: boolean;
  initial?: Staff;
}) {
  const [indoor, inside] = usePageState("clock.indoor", false),
    [registered, register] = useState(""),
    [address, locateSite] = useState(""),
    [zone, area] = useState(""),
    [confirmed, confirm] = useState(false),
    [reference, remember] = useState<GeolocationPosition>(),
    [retryFile, retain] = useState<File>();
  const [site, setSite] = useState(initial?.name || ""),
    [project, setProject] = usePageState("clock.project", initial?.id || ""),
    [projects, dirs] = useState<Staff[]>([]),
    [action, setAction] = usePageState("clock.action", "in"),
    [draft, open] = useState<Ticket>(),
    [team, roster] = useState<Staff[]>([]),
    [chosen, choose] = useState<string[]>([]),
    [note, write] = useState(""),
    [list, records] = useState<Ticket[]>([]),
    [day, setDay] = usePageState("clock.day", ""),
    [query, search] = useState(""),
    [offset, paginate] = usePageState("clock.offset", 0),
    [more, next] = useState(false),
    [status, message] = useState(""),
    [success, notify] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { busy, err, run } = useJob();
  const [syncError, syncWarn] = useState("");
  const seq = useRef(0);
  async function load() {
    const id = ++seq.current;
    const result = await api(
      "attendance?day=" + encodeURIComponent(day) + "&offset=" + offset,
    );
    if (id === seq.current) {
      syncWarn("");
      records(result.rows);
      next(result.more);
    }
  }
  useEffect(() => {
    run(async () => {
      message("Đang tải…");
      await Promise.all([
        load(),
        api(
          "attendance/roster?with_projects=true&project=" +
            encodeURIComponent(project),
        )
          .catch(async (e) => {
            if (!project || ![403, 404].includes(e.status)) throw e;
            const fallback = await api("attendance/roster?with_projects=true");
            setProject("");
            setSite("");
            choose([]);
            return fallback;
          })
          .then((x) => {
            roster(x.rows);
            dirs(x.projects);
            register(x.address || "");
            const current = x.projects.find((p: Staff) => p.id === project);
            if (current) setSite((old) => old || current.name);
          }),
      ]);
    });
  }, [day, offset, project]);
  useRefresh(async () => {
    if (busy || draft) return;
    try {
      await load();
    } catch {
      syncWarn(
        "Chưa cập nhật được danh sách. Kiểm tra kết nối rồi bấm Làm mới.",
      );
    }
  }, 30000);
  function capture(file: File) {
    notify("");
    run(async () => {
      message("Đang xác định vị trí…");
      const [fix, photo] = await Promise.all([
        locate().catch(() => undefined),
        reduce(file),
      ]);
      const age = reference
        ? Math.max(1, Math.ceil((Date.now() - reference.timestamp) / 1000))
        : 0;
      const prior =
        indoor &&
        reference &&
        age <= 900 &&
        (!fix || fix.coords.accuracy > 100);
      const coords = prior ? reference?.coords : fix?.coords;
      if (
        !coords &&
        (!indoor || !project || !zone.trim() || !(registered || address.trim()))
      ) {
        retain(file);
        inside(true);
        throw Error(
          "Không lấy được vị trí mới. Hãy chọn dự án, xác nhận địa chỉ và khu vực rồi thử lại với ảnh đã chụp.",
        );
      }
      const body = new FormData();
      body.set("site", site.trim());
      body.set("project", project);
      body.set("action", action);
      body.set("zone", indoor ? zone.trim() : "");
      body.set("address", registered ? "" : address.trim());
      body.set("indoor", String(indoor));
      if (prior) body.set("reference_age", String(age));
      if (coords) {
        body.set("lat", String(coords.latitude));
        body.set("lng", String(coords.longitude));
        body.set("accuracy", String(coords.accuracy));
      }
      body.set("file", photo);
      message("Đang đối chiếu hai lượt đếm…");
      const a = await api("attendance/capture", body);
      open(a);
      confirm(false);
      retain(undefined);
      remember(undefined);
      choose([]);
      write("");
      search("");
    });
  }
  async function send() {
    await api("attendance/" + draft!.id + "/submit", {
      ids: chosen,
      note,
      confirm_location: confirmed,
    });
    open(undefined);
    notify("Đã gửi danh sách chờ quản trị duyệt.");
    await load();
  }
  const reason = !!draft && draft.ai_count !== chosen.length;
  return (
    <div className="clockpage stack">
      <div className="apart">
        <div>
          <span className="eyebrow">NHÂN SỰ</span>
          <h1>Chấm công</h1>
        </div>
        <Clock size={33} />
      </div>
      {!draft ? (
        <section className="panel pad stack punch">
          <div className="switch32">
            {[
              ["in", "Vào ca"],
              ["out", "Ra ca"],
            ].map(([k, v]) => (
              <button
                key={k}
                disabled={busy}
                className={action === k ? "on" : ""}
                onClick={() => setAction(k)}
              >
                {v}
              </button>
            ))}
          </div>
          {!!projects.length && (
            <label>
              Dự án chấm công
              <select
                value={project}
                disabled={busy}
                onChange={(e) => {
                  setProject(e.target.value);
                  register("");
                  locateSite("");
                  area("");
                  remember(undefined);
                  roster([]);
                  choose([]);
                  setSite(
                    projects.find((p) => p.id === e.target.value)?.name || "",
                  );
                }}
              >
                <option value="">
                  {admin ? "Ngoài dự án" : "Cá nhân ngoài dự án"}
                </option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Tên tòa nhà hoặc công trình
            <input
              value={site}
              disabled={busy}
              maxLength={120}
              onChange={(e) => setSite(e.target.value)}
              placeholder="Tên công trình hoặc địa điểm"
            />
          </label>
          <div className="place39">
            {registered ? (
              <div className="row">
                <MapPin />
                <span>
                  <small>Địa chỉ dự án</small>
                  <b>{registered}</b>
                </span>
              </div>
            ) : (
              <label>
                Địa chỉ công trình {indoor ? "*" : "(nếu có)"}
                <input
                  maxLength={180}
                  disabled={busy}
                  placeholder="Số nhà, đường, phường, tỉnh hoặc thành phố"
                  value={address}
                  onChange={(e) => locateSite(e.target.value)}
                />
              </label>
            )}
            <label className="inside39">
              <input
                type="checkbox"
                checked={indoor}
                disabled={busy}
                onChange={(e) => {
                  inside(e.target.checked);
                  remember(undefined);
                }}
              />
              Tầng hầm hoặc nơi sóng yếu
            </label>
            {indoor && (
              <>
                {!project && (
                  <small>
                    Chọn dự án được giao để gửi phiếu khi mất tín hiệu.
                  </small>
                )}
                <label>
                  Tầng và khu vực làm việc
                  <input
                    value={zone}
                    maxLength={90}
                    placeholder="Ví dụ B2, phòng bơm, cột C12"
                    disabled={busy}
                    onChange={(e) => area(e.target.value)}
                  />
                </label>
                <div className="row wrap">
                  {["B1", "B2", "B3", "B4"].map((f) => (
                    <button
                      key={f}
                      disabled={busy}
                      aria-pressed={zone === f}
                      onClick={() => area(f)}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                {project && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        message("Đang lấy điểm tham chiếu…");
                        const pos = await locate();
                        if (pos.coords.accuracy > 100)
                          throw Error("Tín hiệu quá yếu. Thử lại gần lối vào.");
                        remember(pos);
                      })
                    }
                  >
                    <MapPin />
                    Lấy vị trí trước khi xuống hầm
                  </button>
                )}
                {reference && (
                  <b>
                    Đã đo lúc {time(reference.timestamp)} · ±
                    {Math.ceil(reference.coords.accuracy)} m
                  </b>
                )}
                <small>
                  Điểm trước khi xuống hầm chỉ dùng để đối chiếu trong 15 phút
                  trên trang này. Nếu máy mất tín hiệu, quản lý sẽ kiểm tra địa
                  chỉ và khu vực bạn khai.
                </small>
              </>
            )}
          </div>
          <small>
            Giờ ghi trên ảnh là lúc máy chủ nhận yêu cầu, theo giờ Việt Nam.
            Chụp cả nhóm khi mọi người đã đồng ý. Ảnh và vị trí được lưu trên
            máy chủ. Gemini đếm hai lượt trên ảnh đã bỏ siêu dữ liệu, không xác
            định danh tính.
          </small>
          <input
            hidden
            type="file"
            accept="image/*"
            capture="environment"
            ref={input}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) capture(f);
              e.target.value = "";
            }}
          />
          {retryFile && (
            <button
              disabled={busy || !site.trim() || (indoor && !zone.trim())}
              onClick={() => capture(retryFile)}
            >
              Thử lại với ảnh đã chụp
            </button>
          )}
          <button
            className="primary shutter"
            disabled={
              busy ||
              !site.trim() ||
              (indoor && (!zone.trim() || !(registered || address.trim())))
            }
            onClick={() => input.current?.click()}
          >
            <Camera />
            Chụp nhóm và lấy vị trí
          </button>
        </section>
      ) : (
        <section className="panel pad stack">
          <div className="apart wrap">
            <b>
              {draft.site} · {draft.action === "in" ? "Vào ca" : "Ra ca"}
            </b>
            <small>{time(draft.created)}</small>
          </div>
          <CrewPhoto a={draft} preview />
          <Position a={draft} />
          {draft.needs_location_check && (
            <label className="inside39">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => confirm(e.target.checked)}
              />
              Tôi xác nhận nơi làm việc đã khai và đề nghị quản lý kiểm tra.
            </label>
          )}
          <div className="apart countbar">
            <b>
              <Users /> AI đếm {draft.ai_count ?? "—"}
            </b>
            <b>Đã chọn {chosen.length}</b>
          </div>
          <small>
            {draft.ai_note} Chọn đúng người có mặt. Phiếu nháp có hiệu lực 60
            phút.
          </small>
          <input
            placeholder="Tìm nhân viên"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="roster">
            {team
              .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))
              .map((p) => (
                <label key={p.id}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(p.id)}
                    onChange={(e) =>
                      choose(
                        e.target.checked
                          ? [...chosen, p.id]
                          : chosen.filter((id) => id !== p.id),
                      )
                    }
                  />
                  {p.name}
                  {team.filter((x) => x.name === p.name).length > 1
                    ? " · " + p.id.slice(-5)
                    : ""}
                </label>
              ))}
          </div>
          <label>
            {reason ? "Lý do chênh lệch hoặc chưa đếm được *" : "Ghi chú"}
            <textarea
              value={note}
              maxLength={500}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <div className="row wrap">
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api("attendance/" + draft.id + "/discard", {}, "POST");
                  open(undefined);
                })
              }
            >
              Bỏ ảnh
            </button>
            <button
              className="primary"
              disabled={
                busy ||
                !chosen.length ||
                (reason && !note.trim()) ||
                (!!draft.needs_location_check && !confirmed)
              }
              onClick={() => {
                message("Đang gửi…");
                run(send);
              }}
            >
              Gửi duyệt <ArrowRight />
            </button>
          </div>
        </section>
      )}
      {busy && <Busy text={status || "Đang tải…"} />}
      <Warn text={err} />
      <Warn text={syncError} />
      {success && <div className="tip">{success}</div>}
      <div className="apart wrap">
        <h2>{admin ? "Phiếu cả nhóm" : "Phiếu đã gửi"}</h2>
        <div className="row">
          <input
            disabled={busy}
            type="date"
            aria-label="Lọc ngày"
            value={day}
            onChange={(e) => {
              paginate(0);
              setDay(e.target.value);
            }}
          />
          <button
            className="icon"
            aria-label="Làm mới"
            disabled={busy}
            onClick={() => {
              message("Đang tải…");
              run(load);
            }}
          >
            <RefreshCw />
          </button>
        </div>
      </div>
      {!list.length && !busy && (
        <div className="panel empty">
          <ClipboardCheck />
          <b>Chưa có phiếu chấm công</b>
          <small>Phiếu đã gửi và kết quả duyệt sẽ hiện ở đây.</small>
        </div>
      )}
      {list.map((a) => (
        <article key={a.id} className="panel pad stack">
          <div className="apart wrap">
            <b>
              {a.site} · {a.action === "in" ? "Vào ca" : "Ra ca"}
            </b>
            <span className={"stamp " + a.state}>{states[a.state]}</span>
          </div>
          <small>
            {a.project_name && a.project_name + " · "}
            {time(a.created)} · {a.author} · Giờ Việt Nam
          </small>
          <CrewPhoto a={a} />
          <Position a={a} />
          <div className="stack">
            <b>
              {a.members.length} người được chọn · AI đếm {a.ai_count ?? "—"}
            </b>
            <div>{a.members.map((m) => m.name).join(", ")}</div>
            {a.ai_note && <small>{a.ai_note}</small>}
            {a.note && <span>Ghi chú · {a.note}</span>}
          </div>
          {admin && a.state === "pending" && <Decision a={a} reload={load} />}
          {a.manager && (
            <small>
              {a.manager} · {time(a.reviewed)} {a.decision}
            </small>
          )}
        </article>
      ))}
      {(offset > 0 || more) && (
        <div className="apart">
          <button
            disabled={busy || !offset}
            onClick={() => paginate(offset - 50)}
          >
            Trang trước
          </button>
          <button
            disabled={busy || !more}
            onClick={() => paginate(offset + 50)}
          >
            Trang sau
          </button>
        </div>
      )}
    </div>
  );
}

export function Faults({
  doc,
  index,
  canWrite,
  close,
  refresh,
}: {
  doc: Doc;
  index: number;
  canWrite: boolean;
  close: () => void;
  refresh: () => Promise<void>;
}) {
  const [all, fill] = useState<Fault[]>([]),
    [line, pick] = useState(""),
    [machine, code] = useState(""),
    [note, write] = useState(""),
    [file, set] = useState<File>(),
    [url, preview] = useState(""),
    [ok, notify] = useState("");
  const { err, busy, run } = useJob();
  const sheet = doc.layout[index],
    t = sheet.table,
    vals = doc.entries[String(index)] || {},
    base = "docs/" + doc.id + "/faults";
  const name = (n: number) => (t?.device ? vals[t.device + n] || "" : "");
  const camera = useRef<HTMLInputElement>(null),
    gallery = useRef<HTMLInputElement>(null);
  async function load() {
    fill(await api(base));
  }
  useEffect(() => {
    run(load);
  }, []);
  useEffect(() => {
    if (file) {
      const u = URL.createObjectURL(file);
      preview(u);
      return () => URL.revokeObjectURL(u);
    }
    preview("");
  }, [file]);
  async function submit() {
    const data = new FormData();
    data.set("file", await reduce(file!));
    data.set("machine", machine);
    data.set("sheet", String(index));
    data.set("rev", String(doc.rev));
    data.set("line", line || "0");
    data.set("note", note);
    const r = await api(base, data);
    notify(
      r.saved
        ? "Đã lưu ảnh và bổ sung ghi chú vào dòng máy."
        : "Đã lưu vào phụ lục ảnh lỗi của biên bản.",
    );
    set(undefined);
    write("");
    await refresh();
    await load();
  }
  return (
    <Modal
      title="Ảnh lỗi máy"
      close={() => {
        if (!busy && (!(file || note) || confirm("Bỏ phần ghi lỗi chưa lưu?")))
          close();
      }}
    >
      {canWrite && (
        <>
          <small>{sheet.name} · Ảnh và mô tả được xuất kèm biên bản.</small>
          {t && t.next > t.start && (
            <label>
              Dòng thiết bị
              <select
                value={line}
                onChange={(e) => {
                  pick(e.target.value);
                  code(name(+e.target.value));
                  notify("");
                }}
              >
                <option value="">Nhập mã riêng</option>
                {Array.from(
                  { length: t.next - t.start },
                  (_, i) => i + t.start,
                ).map((n) => (
                  <option key={n} value={n}>
                    Dòng {n} · {name(n) || "Chưa có mã"}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Mã máy
            <input
              value={machine}
              placeholder="Nhập mã hoặc tên thiết bị"
              readOnly={!!line && !!name(+line)}
              maxLength={120}
              onChange={(e) => code(e.target.value)}
            />
          </label>
          <label>
            Mô tả lỗi
            <textarea
              value={note}
              placeholder="Hiện tượng, vị trí, hướng xử lý…"
              maxLength={500}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <div className="row wrap">
            <input
              hidden
              ref={camera}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                set(e.target.files?.[0]);
                e.target.value = "";
                notify("");
              }}
            />
            <input
              hidden
              ref={gallery}
              type="file"
              accept="image/*"
              onChange={(e) => {
                set(e.target.files?.[0]);
                e.target.value = "";
                notify("");
              }}
            />
            <button onClick={() => camera.current?.click()}>
              <Camera />
              Chụp lỗi
            </button>
            <button onClick={() => gallery.current?.click()}>
              <ImagePlus />
              Chọn ảnh
            </button>
          </div>
          {url && <Evidence src={url} />}
          <button
            className="primary"
            disabled={busy || !file || !machine.trim() || !note.trim()}
            onClick={() => run(submit)}
          >
            <Check />
            Lưu lỗi vào biên bản
          </button>
        </>
      )}
      {busy && <Busy />}
      <Warn text={err} />
      {ok && <div className="tip">{ok}</div>}
      <b>Đã ghi nhận · {all.length}</b>
      {all.map((a) => (
        <article className="panel pad stack" key={a.id}>
          <b>{a.machine}</b>
          <small>
            {a.sheet_name}
            {a.line_no ? " · Dòng " + a.line_no : ""} · {time(a.created)} ·{" "}
            {a.author}
          </small>
          <span>{a.note}</span>
          <Evidence src={"/api/" + base + "/" + a.id + "/photo"} />
        </article>
      ))}
    </Modal>
  );
}
