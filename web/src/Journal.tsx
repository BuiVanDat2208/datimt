import { usePageState } from "./pageState";
import { useState, useEffect, useRef } from "react";
import {
  BarChart3,
  Users,
  FolderKanban,
  UserRound,
  FlaskConical,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  ListFilter,
} from "lucide-react";
import { api, Busy, date, Modal, message, useJob, Warn } from "./shared";
import { useRefresh } from "./connection";
import { Export } from "./Projects";
import type { EventRow } from "./main";

type Group = {
  actor: string;
  name: string;
  account: string;
  team: string;
  pid: string;
  folder: string;
  n: number;
  latest: number;
};
type Response = {
  total: number;
  page: number;
  size: number;
  demo: boolean;
  groups: Group[];
  rows: (EventRow & {
    actor: string;
    project: string;
    team: string;
    category: string;
  })[];
};
type Staff = { id: string; name: string; account: string; team: string };
const categories = {
  report: "Báo cáo",
  project: "Tạo dự án",
  doc: "Tạo biên bản",
  scan: "Đọc ảnh và tệp",
  fault: "Lỗi máy",
  shift: "Chấm công",
  loan: "Mượn đồ",
  income: "Phiếu thu",
  expense: "Phiếu chi",
  advance: "Tạm ứng",
  refund: "Hoàn ứng",
};
const groupBy = { project: "Dự án", team: "Nhóm", actor: "Người gửi" };
type By = keyof typeof groupBy;
const icons = { project: FolderKanban, team: Users, actor: UserRound };
const fmt = (n: number) => n.toLocaleString("vi-VN");
const teamName = (t: string) => t || "Chưa xếp nhóm";
function Teams({ close }: { close: () => void }) {
  const [list, set] = useState<Staff[]>([]),
    [name, rename] = useState(""),
    [actors, pick] = useState<string[]>([]),
    [q, type] = useState("");
  const { run, err, busy } = useJob();
  useEffect(() => {
    run(async () => set(await api("journal/teams")));
  }, []);
  return (
    <Modal title="Xếp nhóm nhân viên" close={close}>
      <div className="stack">
        <small>
          Nhóm giúp thống kê người gửi. Đổi nhóm chỉ áp dụng cho lượt mới và giữ
          nguyên quyền dự án.
        </small>
        <input
          placeholder="Tìm người hoặc nhóm"
          value={q}
          onChange={(e) => type(e.target.value)}
        />
        <div className="staff38">
          {list
            .filter((p) =>
              (p.name + " " + p.account + " " + p.team)
                .toLowerCase()
                .includes(q.trim().toLowerCase()),
            )
            .map((p) => (
              <label key={p.id}>
                <input
                  type="checkbox"
                  checked={actors.includes(p.id)}
                  onChange={(e) =>
                    pick(
                      e.target.checked
                        ? [...actors, p.id]
                        : actors.filter((a) => a !== p.id),
                    )
                  }
                />
                <span>
                  {p.name} · @{p.account}
                  <small>{teamName(p.team)}</small>
                </span>
              </label>
            ))}
        </div>
        <label>
          Tên nhóm
          <input
            list="existingTeams"
            value={name}
            maxLength={60}
            placeholder="Chọn hoặc nhập tên nhóm"
            onChange={(e) => rename(e.target.value)}
          />
        </label>
        <datalist id="existingTeams">
          {[...new Set(list.map((p) => p.team).filter(Boolean))].map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <Warn text={err} />
        <div className="row wrap">
          {["", "save"].map((k) => (
            <button
              key={k}
              disabled={!actors.length || busy || (!!k && !name.trim())}
              className={k ? "primary" : ""}
              onClick={() =>
                run(async () => {
                  await api("journal/teams", {
                    team: k ? name.trim() : "",
                    actors,
                  });
                  close();
                })
              }
            >
              {k ? "Xếp nhóm (" + actors.length + ")" : "Bỏ khỏi nhóm"}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
function aggregate(groups: Group[], by: By) {
  const result = new Map<
    string,
    { label: string; n: number; latest: number }
  >();
  for (const g of groups) {
    const id = by === "actor" ? g.actor : by === "team" ? g.team || "-" : g.pid;
    const label =
      by === "actor"
        ? g.name + " · @" + g.account
        : by === "team"
          ? teamName(g.team)
          : g.folder;
    const v = result.get(id);
    result.set(id, {
      label,
      n: (v?.n || 0) + g.n,
      latest: Math.max(g.latest, v?.latest || 0),
    });
  }
  return [...result.entries()].sort(
    (a, b) =>
      b[1].n - a[1].n ||
      a[1].label.localeCompare(b[1].label, "vi", { numeric: true }),
  );
}
const blank = {
  project: "",
  team: "",
  actor: "",
  start: "",
  end: "",
  category: "",
  q: "",
};
export default function Journal({
  inspect,
  go,
}: {
  inspect: (e: EventRow) => void;
  go: (doc: string) => void;
}) {
  const [demo, toggle] = usePageState("journal.demo", false),
    [by, group] = usePageState<By>("journal.by", "project"),
    [teams, assign] = useState(false);
  const [params, set] = usePageState("journal.filters", blank),
    [page, turn] = usePageState("journal.page", 1),
    [names, name] = usePageState("journal.labels", { ...blank });
  const [data, show] = useState<Response>(),
    [error, warn] = useState(""),
    [waiting, wait] = useState(true);
  const [more, expand] = usePageState("journal.expanded", false),
    [dates, filters] = usePageState("journal.dates", false);
  const sequence = useRef(0),
    top = useRef<HTMLDivElement>(null);
  const key = new URLSearchParams({
    ...params,
    demo: String(demo),
    page: String(page),
  }).toString();
  async function load() {
    const n = ++sequence.current;
    try {
      const r: Response = await api("journal?" + key);
      if (n === sequence.current) {
        show(r);
        warn("");
      }
    } catch (e) {
      if (n === sequence.current) {
        warn(message(e));
        show(undefined);
      }
    } finally {
      if (n === sequence.current) wait(false);
    }
  }
  useEffect(() => {
    wait(true);
    const t = setTimeout(load, params.q ? 280 : 0);
    return () => {
      sequence.current++;
      clearTimeout(t);
    };
  }, [key]);
  useRefresh(async () => {
    if (!demo && !teams && !waiting && page === 1) await load();
  }, 30000);
  const change = (changes: Partial<typeof blank>) => {
    set({ ...params, ...changes });
    turn(1);
    expand(false);
  };
  function choose(k: By, id: string, label: string) {
    change({ [k]: id });
    name({ ...names, [k]: label });
    if (id) group(k === "actor" ? "project" : "actor");
  }
  const active = Object.values(params).some(Boolean);
  const buckets = aggregate(data?.groups || [], by);
  function jump(p: number) {
    turn(p);
    top.current?.scrollIntoView({ block: "start" });
  }
  const pages = data ? Math.ceil(data.total / data.size) : 0;
  return (
    <div className="journal38 stack">
      <div className="apart wrap">
        <button
          className={demo ? "primary" : ""}
          onClick={() => {
            toggle(!demo);
            change(blank);
            show(undefined);
            group("project");
            filters(false);
          }}
        >
          <FlaskConical />
          {demo ? "Thoát giả lập" : "Giả lập 20 dự án"}
        </button>
        {!demo && (
          <button onClick={() => assign(true)}>
            <Users />
            Xếp nhóm
          </button>
        )}
        <button
          className="icon"
          aria-label="Làm mới nhật ký"
          onClick={() => {
            wait(true);
            void load();
          }}
          disabled={waiting}
        >
          <RefreshCw />
        </button>
      </div>
      {demo && (
        <div className="sample38">
          <b>Giả lập · 2.000 báo cáo</b>
          <small>
            20 dự án × 100 báo cáo, 5 tổ và 100 người gửi. Dữ liệu mẫu chỉ để
            thử bộ lọc.
          </small>
        </div>
      )}
      {teams && (
        <Teams
          close={() => {
            assign(false);
            void load();
          }}
        />
      )}
      <div className="filters38">
        <label className="search">
          <Search />
          <input
            type="search"
            placeholder="Tên, tài khoản, mã báo cáo"
            maxLength={90}
            value={params.q}
            onChange={(e) => change({ q: e.target.value })}
          />
        </label>
        <button aria-expanded={dates} onClick={() => filters(!dates)}>
          <ListFilter />
          Bộ lọc
        </button>
      </div>
      {dates && (
        <div className="period38">
          <label>
            Loại hoạt động
            <select
              value={params.category}
              onChange={(e) => change({ category: e.target.value })}
            >
              <option value="">Tất cả</option>
              {Object.entries(categories).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Từ ngày
            <input
              type="date"
              value={params.start}
              onChange={(e) => change({ start: e.target.value })}
            />
          </label>
          <label>
            Đến ngày
            <input
              type="date"
              value={params.end}
              onChange={(e) => change({ end: e.target.value })}
            />
          </label>
        </div>
      )}
      {active && (
        <div className="row wrap">
          {(Object.keys(groupBy) as By[]).map(
            (k) =>
              params[k] && (
                <button
                  key={k}
                  className="chip38"
                  onClick={() => choose(k, "", "")}
                >
                  {names[k]} <X />
                </button>
              ),
          )}
          {!dates && (params.start || params.end || params.category) && (
            <small>
              {categories[params.category as keyof typeof categories]}{" "}
              {params.start} – {params.end}
            </small>
          )}
          <button className="plain" onClick={() => change(blank)}>
            Xóa bộ lọc
          </button>
        </div>
      )}
      <Warn text={error} />
      {waiting ? (
        <div className="empty">
          <Busy />
        </div>
      ) : (
        data && (
          <>
            <section className="panel journalStats38">
              <div className="apart wrap">
                <b>
                  <BarChart3 /> {fmt(data.total)} lượt
                </b>
                <small>Chọn một dòng để lọc</small>
              </div>
              <div className="by38">
                {(Object.keys(groupBy) as By[]).map((k) => {
                  const Icon = icons[k];
                  return (
                    <button
                      key={k}
                      aria-pressed={k === by}
                      onClick={() => {
                        group(k);
                        expand(false);
                      }}
                    >
                      <Icon />
                      {groupBy[k]}{" "}
                      <strong>{aggregate(data.groups, k).length}</strong>
                    </button>
                  );
                })}
              </div>
              <div className="ranks38" key={by + key}>
                {buckets.slice(0, more ? undefined : 5).map(([id, v]) => (
                  <button key={id} onClick={() => choose(by, id, v.label)}>
                    <span>
                      {v.label}
                      <i>
                        <i
                          style={{ width: (100 * v.n) / buckets[0][1].n + "%" }}
                        />
                      </i>
                    </span>
                    <strong>{fmt(v.n)}</strong>
                    <ChevronRight />
                  </button>
                ))}
              </div>
              {buckets.length > 5 && (
                <button className="plain" onClick={() => expand(!more)}>
                  {more ? "Thu gọn" : "Xem tất cả (" + buckets.length + ")"}
                </button>
              )}
              {!data.total && (
                <p>Không có lượt phù hợp. Hãy thử bỏ bớt bộ lọc.</p>
              )}
            </section>
            {data.total > 0 && (
              <>
                <div
                  className="apart wrap"
                  ref={top}
                  style={{ scrollMarginTop: 100 }}
                >
                  <b>Chi tiết lượt gửi</b>
                  <small>
                    Trang {data.page} / {pages} · Giờ Việt Nam
                  </small>
                </div>
                <div className="panel journalFeed38">
                  {data.rows.map((e) => (
                    <article key={e.category + e.id}>
                      <div className="apart wrap">
                        <button
                          className="plain"
                          onClick={() =>
                            choose(
                              "actor",
                              e.actor,
                              e.name + " · @" + e.account,
                            )
                          }
                        >
                          {e.name} · @{e.account}
                        </button>
                        <small>{date(e.created)}</small>
                      </div>
                      <div className="row wrap">
                        <button
                          className="chip38"
                          onClick={() =>
                            choose("project", e.project || "-", e.folder)
                          }
                        >
                          {e.folder}
                        </button>
                        <button
                          className="plain"
                          onClick={() =>
                            choose("team", e.team || "-", teamName(e.team))
                          }
                        >
                          {teamName(e.team)}
                        </button>
                      </div>
                      <b>
                        {e.kind}
                        {e.title ? " · " + e.title : ""}
                        {e.page_no ? " · Trang " + e.page_no : ""}
                      </b>
                      {e.category === "scan" && (
                        <small>
                          {e.outcome} · {e.proposed} ô đề xuất ·{" "}
                          {e.revision ? "Đã lưu B" + e.revision : "Chưa lưu"}
                        </small>
                      )}
                      <div className="apart wrap">
                        <small>#{demo ? e.id : e.id.slice(0, 10)}</small>
                        {e.category === "scan" ? (
                          <button onClick={() => inspect(e)}>Đối chiếu</button>
                        ) : e.doc ? (
                          <button onClick={() => go(e.doc)}>Mở biên bản</button>
                        ) : e.category === "report" && !demo ? (
                          <Export report={e} />
                        ) : null}
                      </div>
                    </article>
                  ))}
                </div>
                {pages > 1 && (
                  <div className="apart">
                    <button
                      disabled={data.page <= 1}
                      onClick={() => jump(data.page - 1)}
                    >
                      <ChevronLeft />
                      Trước
                    </button>
                    <select
                      aria-label="Trang nhật ký"
                      style={{ width: "auto" }}
                      value={data.page}
                      onChange={(e) => jump(+e.target.value)}
                    >
                      {Array.from({ length: pages }, (_, i) => (
                        <option key={i} value={i + 1}>
                          {i + 1} / {pages}
                        </option>
                      ))}
                    </select>
                    <button
                      disabled={data.page >= pages}
                      onClick={() => jump(data.page + 1)}
                    >
                      Sau
                      <ChevronRight />
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )
      )}
    </div>
  );
}
