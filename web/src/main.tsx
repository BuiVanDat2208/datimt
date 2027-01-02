/// <reference types="vite/client" />
import {
  forgetPage,
  restorePage,
  usePageMemory,
  usePageState,
} from "./pageState";
import { Connecting } from "./Connecting";
import { useRefresh } from "./connection";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  FolderPlus,
  FolderOpen,
  FolderClosed,
  UserRound,
  Activity,
  CopyPlus,
  PencilLine,
  ChevronRight,
  Files,
  Users,
  Plus,
  LogOut,
  KeyRound,
  FileUp,
  Search,
  ScanLine,
  UserRoundPlus,
  Check,
  ShieldCheck,
  BookOpenCheck,
  Menu,
} from "lucide-react";
import {
  api,
  Brand,
  Busy,
  date,
  Doc,
  ext,
  FileIcon,
  FullName,
  message,
  Modal,
  Password,
  Person,
  useJob,
  Username,
  Warn,
} from "./shared";
import Editor from "./Editor";
import "./style.css";
import "./work.css";
import "./imt.css";
import "./identity.css";
import { Attendance } from "./Fieldwork";
import Operations from "./Operations";
import Projects from "./Projects";
import Notices from "./Notices";
import Journal from "./Journal";
import "./journal.css";
import { FolderKanban } from "lucide-react";
import { clearAlarms, refreshAlarms, syncAlarms, Alarm } from "./reminders";
import "./operations.css";
import "./projects.css";
import "./mobile.css";
import { Clock, Boxes, Wallet, BellRing } from "lucide-react";

type Workspace = { docs: RecordDoc[]; folders: Folder[] };
type Session = {
  user: Person | null;
  setup: boolean;
  ai: boolean;
  home?: Workspace;
  reminders?: Alarm[];
};
const token = new URLSearchParams(location.hash.slice(1)).get("activate") || "";
if (token) history.replaceState({}, "", location.pathname);
const pathDoc = () => new URLSearchParams(location.search).get("doc") || "";
function Auth({
  setup,
  done,
}: {
  setup: boolean;
  done: (person: Person) => void;
}) {
  const { run, err, busy } = useJob();
  return (
    <div className="auth">
      <section className="splash">
        <Brand />
        <div className="demoArt" aria-hidden="true">
          <div className="paper backpaper" />
          <div className="paper">
            <div className="stroke" />
            <div className="stroke short" />
            <div className="sampletable">
              <span>01</span>
              <b>12,05 kg</b>
              <Check size={17} />
              <span>02</span>
              <b>8,70 kg</b>
              <Check size={17} />
              <span>03</span>
              <b>10,20 kg</b>
              <Check size={17} />
            </div>
            <div className="stroke short" />
          </div>
          <div className="scanline" />
          <div className="flair">
            <ScanLine size={32} />
          </div>
        </div>
        <div>
          <h1>
            Từ nét chữ
            <br />
            đến biên bản.
          </h1>
          <p>
            Chụp ghi chép, đối chiếu số liệu và cùng đồng nghiệp hoàn thành một
            biên bản.
          </p>
        </div>
      </section>
      <section className="login">
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => done(await api(setup ? "setup" : "login", body)));
          }}
        >
          <div className="mobilebrand">
            <Brand />
          </div>
          <div className="eyebrow">Sổ biên bản</div>
          <div>
            <h1>{setup ? "Tạo quản trị viên" : "Đăng nhập"}</h1>
            <p>
              {setup
                ? "Chỉ thiết lập một lần cho người quản lý nhóm."
                : "Dùng tài khoản do quản trị viên cấp."}
            </p>
          </div>
          {setup && (
            <>
              <label>
                Mã kích hoạt quản trị
                <input
                  type="password"
                  autoComplete="off"
                  name="token"
                  required
                  defaultValue={token}
                  placeholder="Mã riêng trong tệp kích hoạt"
                />
              </label>
              <FullName />
            </>
          )}
          <Username />
          <Password fresh={setup} />
          <Warn text={err} />
          <button className="primary large" disabled={busy}>
            {busy ? (
              <Busy />
            ) : (
              <>
                {setup ? "Kích hoạt" : "Đăng nhập"}
                <ArrowRight size={18} />
              </>
            )}
          </button>
          <small className="row">
            <ShieldCheck size={17} />
            Chỉ chia sẻ biên bản với người được cấp quyền.
          </small>
        </form>
      </section>
    </div>
  );
}

function ChangePassword({
  done,
  forced,
  logout,
}: {
  done: () => void;
  forced: boolean;
  logout: () => void;
}) {
  const { run, busy, err } = useJob();
  return (
    <Modal
      title={forced ? "Đổi mật khẩu tạm" : "Đổi mật khẩu"}
      close={forced ? logout : done}
    >
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const {
            old,
            new: next,
            repeat,
          } = Object.fromEntries(new FormData(e.currentTarget));
          run(async () => {
            if (next !== repeat)
              throw Error("Hai mật khẩu mới chưa trùng khớp.");
            await api("password", { old, new: next });
            done();
          });
        }}
      >
        {forced && (
          <p>
            Đặt mật khẩu riêng trước khi mở dữ liệu của nhóm. Đóng cửa sổ này để
            đăng xuất.
          </p>
        )}
        <Password name="old" label="Mật khẩu hiện tại" />
        <Password fresh name="new" label="Mật khẩu mới" />
        <Password fresh name="repeat" label="Nhập lại mật khẩu mới" />
        <Warn text={err} />
        <button className="primary" disabled={busy}>
          Lưu mật khẩu mới
        </button>
      </form>
    </Modal>
  );
}

function People() {
  const [people, set] = useState<Person[]>([]),
    [form, show] = useState<Person | "add" | null>(null);
  const { run, busy, err, setErr } = useJob();
  async function load() {
    set(await api("people"));
  }
  useEffect(() => {
    run(load);
  }, []);
  return (
    <section className="stack">
      <div className="apart wrap">
        <div>
          <h1>Thành viên</h1>
          <p>Cấp tài khoản và quản lý truy cập của nhóm.</p>
        </div>
        <button
          className="primary"
          onClick={() => {
            setErr("");
            show("add");
          }}
        >
          <UserRoundPlus />
          Thêm người
        </button>
      </div>
      {!form && <Warn text={err} />}
      <div className="panel">
        {people.map((p) => (
          <div className="listrow" key={p.id}>
            <div className="avatar">{p.name.trim().charAt(0)}</div>
            <div className="grow">
              <b>{p.name}</b>
              <small>
                {p.account} · {p.role === "manager" ? "Quản lý · " : ""}
                {p.role === "admin"
                  ? "Quản trị viên"
                  : !p.enabled
                    ? "Đã khóa"
                    : p.reset
                      ? "Chờ đổi mật khẩu"
                      : "Đang hoạt động"}
              </small>
            </div>
            {p.role !== "admin" && (
              <div className="row wrap">
                <button
                  onClick={() => {
                    setErr("");
                    show(p);
                  }}
                >
                  Đặt lại mật khẩu
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const promote = p.role !== "manager";
                      if (
                        !window.confirm(
                          (promote
                            ? "Cấp quyền xem toàn bộ dự án, duyệt thu chi, kho và chấm công cho "
                            : "Gỡ quyền quản lý của ") +
                            p.name +
                            "? Tài khoản sẽ cần đăng nhập lại.",
                        )
                      )
                        return;
                      await api(
                        "people/" + p.id,
                        { role: promote ? "manager" : "member" },
                        "PATCH",
                      );
                      await load();
                    })
                  }
                >
                  {p.role === "manager" ? "Gỡ quản lý" : "Cấp quản lý"}
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api(
                        "people/" + p.id,
                        { enabled: !p.enabled },
                        "PATCH",
                      );
                      await load();
                    })
                  }
                >
                  {p.enabled ? "Khóa" : "Mở khóa"}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      {form && (
        <Modal
          title={form === "add" ? "Tạo tài khoản" : "Đặt lại cho " + form.name}
          close={() => show(null)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget));
              run(async () => {
                await api(
                  form === "add" ? "people" : "people/" + form.id,
                  f,
                  form === "add" ? "POST" : "PATCH",
                );
                await load();
                show(null);
              });
            }}
          >
            {form === "add" && (
              <>
                <FullName />
                <Username />
                <label>
                  Vai trò
                  <select name="role">
                    <option value="member">Nhân viên</option>
                    <option value="manager">Quản lý mọi dự án</option>
                  </select>
                </label>
              </>
            )}
            <Password label="Mật khẩu tạm" fresh />
            <p>
              Gửi riêng thông tin cho thành viên. Người này sẽ đổi mật khẩu khi
              đăng nhập. Quản lý xem mọi dự án và duyệt phiếu. Chỉ quản trị viên
              được cấp quyền.
            </p>
            <Warn text={err} />
            <button className="primary" disabled={busy}>
              Lưu tài khoản
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}

function NewDoc({
  folders,
  initial,
  copy,
  go,
  close,
}: {
  folders: Folder[];
  initial: string;
  copy?: RecordDoc;
  go: (id: string) => void;
  close: () => void;
}) {
  const [options, set] = useState<Record<string, string>>({}),
    [template, select] = useState(""),
    [file, setFile] = useState<File>(),
    [dir, choose] = useState(initial),
    [title, name] = useState(copy ? copy.title + " (mới)" : "");
  const { busy, run, err, setErr } = useJob();
  useEffect(() => {
    api("templates")
      .then(set)
      .catch((e) => setErr(message(e)));
  }, []);
  return (
    <Modal title="Tạo biên bản" close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const f = new FormData();
            f.set("title", title);
            f.set("folder", dir);
            if (copy) f.set("reuse", copy.id);
            else if (file) f.set("file", file);
            else if (template) f.set("template", template);
            else throw Error("Vui lòng chọn mẫu.");
            go((await api("docs", f)).id);
          });
        }}
      >
        <label>
          Lưu vào
          <select value={dir} onChange={(e) => choose(e.target.value)}>
            <option value="">Cá nhân · ngoài thư mục</option>
            {folders
              .filter((f) => f.permission !== "view")
              .map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} · {f.creator}
                </option>
              ))}
          </select>
        </label>
        {dir && (
          <small>Người có quyền trong thư mục này sẽ thấy biên bản.</small>
        )}
        {copy ? (
          <div className="tip">
            Tạo bản trống từ {copy.filename}. Hãy kiểm tra dữ liệu có sẵn trong
            mẫu gốc trước khi chia sẻ.
          </div>
        ) : (
          <>
            <label className={"drop " + (file ? "selected" : "")}>
              <FileUp size={26} />
              <b>{file?.name || "Tải mẫu của bạn lên"}</b>
              <small>Excel (.xlsx), Word (.docx) hoặc PDF · tối đa 8 MB</small>
              <input
                key={file?.name || "upload"}
                type="file"
                hidden
                accept=".xlsx,.docx,.pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setFile(f);
                    select("");
                    name(f.name.replace(/\.\w+$/, ""));
                  }
                }}
              />
            </label>
            <small>
              Với Word, dùng ô bảng trống, dòng chấm hoặc {"{{Tên trường}}"}.
              PDF scan có thể đặt ô trực tiếp trên trang.
            </small>
            <b>Hoặc chọn mẫu Excel có sẵn</b>
            <div className="options">
              {Object.entries(options).map(([k, v]) => (
                <button
                  className={template === k ? "selected" : ""}
                  type="button"
                  key={k}
                  onClick={() => {
                    select(k);
                    setFile(undefined);
                    name(v);
                  }}
                >
                  <FileIcon name="a.xlsx" />
                  {v}
                </button>
              ))}
            </div>
          </>
        )}
        <label>
          Tên biên bản
          <input
            required
            value={title}
            maxLength={120}
            onChange={(e) => name(e.target.value)}
            placeholder="Ví dụ: Nghiệm thu khu A, đợt 1"
          />
        </label>
        <Warn text={err} />
        <button className="primary" disabled={busy}>
          {busy ? (
            <Busy />
          ) : (
            <>
              Tạo và mở biên bản
              <ArrowRight />
            </>
          )}
        </button>
      </form>
    </Modal>
  );
}

type Folder = {
  id: string;
  name: string;
  owner: string;
  creator: string;
  owner_role: string;
  permission: string;
  total: number;
};
type RecordDoc = Doc & {
  folder: string | null;
  folder_name: string;
  scans: number;
  uploader: string;
};
export type EventRow = {
  id: string;
  doc: string;
  name: string;
  account: string;
  title: string;
  folder: string;
  kind: string;
  outcome: string;
  created: number;
  proposed: number;
  revision?: number;
  page_no: number;
};
function FoldersPanel({
  folder,
  close,
  created,
}: {
  folder?: Pick<Folder, "name" | "id">;
  close: () => void;
  created: (s: string) => void;
}) {
  const [people, set] = useState<Person[]>([]),
    [name, rename] = useState("");
  const { busy, run, err } = useJob();
  const path = "folders/" + folder?.id + "/members";
  const load = async () => set(await api(path));
  useEffect(() => {
    if (folder) run(load);
  }, []);
  return (
    <Modal title={folder ? "Phân công thư mục" : "Tạo thư mục"} close={close}>
      {folder ? (
        <>
          <h2>{folder.name}</h2>
          <p>
            Quyền Tạo và sửa cho phép lập phiếu thu chi và làm biên bản của dự
            án. Chỉ xem áp dụng cho biên bản. Thu hồi quyền sẽ ngừng truy cập dự
            án.
          </p>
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
                    await api(path, { person: p.id, permission });
                    await load();
                  });
                }}
              >
                <option value="none">Không truy cập</option>
                <option value="view">Chỉ xem</option>
                <option value="edit">Tạo và sửa</option>
              </select>
            </div>
          ))}
          {!people.length && !busy && (
            <p>Thêm tài khoản tại mục Thành viên trước khi phân công.</p>
          )}
        </>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => created((await api("folders", { name })).id));
          }}
        >
          <label>
            Tên thư mục
            <input
              value={name}
              autoFocus
              required
              maxLength={90}
              onChange={(e) => rename(e.target.value)}
              placeholder="Ví dụ: Bảo trì tòa M1"
            />
          </label>
          <button className="primary" disabled={busy}>
            Tạo thư mục
          </button>
        </form>
      )}
      <Warn text={err} />
    </Modal>
  );
}
function Home({
  initial,
  go,
  me,
  ai,
}: {
  initial?: Workspace;
  go: (id: string) => void;
  me: Person;
  ai: boolean;
}) {
  const [review, inspect] = useState<EventRow>();
  const isAdmin = me.role === "admin";
  const [docs, setDocs] = useState<RecordDoc[]>(initial?.docs || []),
    [folders, setFolders] = useState<Folder[]>(initial?.folders || []),
    [modal, show] = useState(""),
    [q, search] = usePageState("docs.search", ""),
    [state, filter] = usePageState("docs.status", "all"),
    [fid, focus] = usePageState(
      "docs.folder",
      () => sessionStorage.getItem("dir:" + me.id) || "all",
    ),
    [copy, reuse] = useState<RecordDoc>();
  const { err, setErr } = useJob();
  function select(id: string) {
    focus(id);
    sessionStorage.setItem("dir:" + me.id, id);
    search("");
    filter("all");
  }
  const generation = useRef(0);
  const loading = useRef(false);
  const [waiting, wait] = useState(!initial);
  const activityMode = fid === "activity" && me.role !== "member";
  async function load() {
    if (loading.current) return;
    loading.current = true;
    const ticket = ++generation.current;
    try {
      if (!activityMode) {
        const data: Workspace = await api("home");
        if (ticket !== generation.current) return;
        setFolders(data.folders);
        setDocs(data.docs);
      }
      if (ticket === generation.current) setErr("");
    } catch (e) {
      if (ticket === generation.current) setErr(message(e));
    } finally {
      if (ticket === generation.current) {
        loading.current = false;
        wait(false);
      }
    }
  }
  const first = useRef(true);
  useEffect(() => {
    if (!first.current || !initial || activityMode) {
      wait(true);
      void load();
    }
    first.current = false;
    return () => {
      generation.current++;
      loading.current = false;
    };
  }, [activityMode]);
  useEffect(() => {
    if (
      !waiting &&
      !err &&
      !activityMode &&
      !["all", "personal"].includes(fid) &&
      !folders.some((f) => f.id === fid)
    )
      select("all");
  }, [folders, waiting, err, fid]);
  useRefresh(load, 20000);
  const folder = folders.find((f) => f.id === fid),
    history = fid === "activity" && me.role !== "member";
  const subset = docs.filter(
    (d) =>
      fid === "all" ||
      (fid === "personal" ? !d.folder && d.owner === me.id : d.folder === fid),
  );
  const group = history
    ? "Nhật ký tải lên"
    : folder?.name || (fid === "personal" ? "Cá nhân" : "Tất cả biên bản");
  const list = subset.filter(
    (d) =>
      (
        d.title +
        " " +
        d.author +
        " " +
        d.folder_name +
        " " +
        (d.uploader || "")
      )
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (state === "all" || (state === "done" ? d.closed : !d.closed)),
  );
  const active = subset.filter((x) => !x.closed).length;
  function newDoc(from?: RecordDoc) {
    reuse(from);
    show("doc");
  }
  return (
    <div className="work">
      {review && (
        <Audit
          row={review}
          close={() => inspect(undefined)}
          open={() => go(review.doc)}
        />
      )}
      <aside>
        <div className="apart">
          <b className="eyebrow">Không gian làm việc</b>
          <button
            aria-label="Tạo thư mục"
            className="icon"
            onClick={() => show("folder")}
          >
            <FolderPlus />
          </button>
        </div>
        <div className="directions">
          <button
            onClick={() => select("all")}
            className={fid === "all" ? "here" : ""}
          >
            <Files />
            Tất cả biên bản <em>{docs.length}</em>
          </button>
          <button
            onClick={() => select("personal")}
            className={fid === "personal" ? "here" : ""}
          >
            <UserRound />
            Cá nhân
          </button>
          {me.role !== "member" && (
            <button
              onClick={() => select("activity")}
              className={history ? "here" : ""}
            >
              <Activity />
              Nhật ký tải lên
            </button>
          )}
        </div>
        <div className="apart folderhead">
          <b>Thư mục</b>
          <button className="plain" onClick={() => show("folder")}>
            <Plus />
            Tạo mới
          </button>
        </div>
        <div className="directions dirs">
          {folders.map((f) => (
            <button
              key={f.id}
              onClick={() => select(f.id)}
              className={fid === f.id ? "here" : ""}
            >
              {f.owner === me.id ? <FolderClosed /> : <FolderOpen />}
              <span>
                {f.name}
                <small>
                  {f.owner === me.id
                    ? isAdmin
                      ? "Quản lý"
                      : "Riêng tư"
                    : isAdmin
                      ? f.creator
                      : f.permission === "view"
                        ? "Chỉ xem"
                        : "Được phân công"}
                </small>
              </span>
              <em>{f.total}</em>
            </button>
          ))}
        </div>
        {!folders.length && (
          <small>
            {isAdmin
              ? "Tạo thư mục theo dự án rồi phân công thành viên."
              : "Thư mục riêng và thư mục được giao sẽ hiện tại đây."}
          </small>
        )}
      </aside>
      <section className="stack workspace">
        <div className="apart wrap">
          <div>
            <div className="eyebrow">
              {isAdmin ? "Quản trị nhóm" : "Công việc của tôi"}
            </div>
            <h1>{group}</h1>
          </div>
          <div className="row wrap">
            {me.role !== "member" && folder?.owner_role === "admin" && (
              <button onClick={() => show("assign")}>
                <Users />
                Phân công
              </button>
            )}
            {!history && folder?.permission !== "view" && (
              <button className="primary" onClick={() => newDoc()}>
                <Plus />
                Tạo biên bản
              </button>
            )}
          </div>
        </div>
        {!ai && (
          <Warn text="Chưa có cấu hình AI, vẫn có thể nhập liệu thủ công." />
        )}
        <Warn text={err} />
        {history ? (
          <Journal inspect={inspect} go={go} />
        ) : (
          <>
            <div className="overview">
              {[
                ["all", "Tất cả", subset.length, Files],
                ["working", "Đang làm", active, PencilLine],
                ["done", "Đã chốt", subset.length - active, BookOpenCheck],
              ].map(([id, title, num, Icon]: any) => (
                <button
                  key={id}
                  className={state === id ? "picked" : ""}
                  onClick={() => filter(id)}
                >
                  <Icon />
                  <span>
                    {title}
                    <strong data-large={num >= 100 ? "" : undefined}>
                      {num}
                    </strong>
                  </span>
                </button>
              ))}
            </div>
            <label className="search">
              <Search />
              <input
                type="search"
                placeholder="Tìm tên, thư mục, nhân viên"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <div className="panel rec">
              {waiting ? (
                <div className="empty">
                  <Busy />
                </div>
              ) : (
                <>
                  {list.map((d) => (
                    <div className="record" key={d.id}>
                      <button className="recline" onClick={() => go(d.id)}>
                        <FileIcon name={d.filename} />
                        <div className="desc">
                          <b>{d.title}</b>
                          <small>
                            {d.folder_name || "Ngoài thư mục"} ·{" "}
                            {ext(d.filename).toUpperCase()} · {date(d.modified)}
                          </small>
                        </div>
                        <div className="by">
                          <span>
                            Tạo bởi <b>{d.author}</b>
                          </span>
                          <small>
                            {d.uploader
                              ? "Gửi gần nhất: " +
                                d.uploader +
                                " (" +
                                d.scans +
                                ")"
                              : "Chưa ghi nhận lượt gửi"}
                          </small>
                        </div>
                        <span className={"tag " + (d.closed ? "closed" : "")}>
                          {d.closed
                            ? "Đã chốt"
                            : d.permission === "view"
                              ? "Chỉ xem"
                              : "Đang làm"}
                        </span>
                        <ChevronRight />
                      </button>
                      {d.permission !== "view" && (
                        <button
                          title="Tạo biên bản khác từ mẫu gốc"
                          aria-label={"Dùng lại mẫu " + d.title}
                          className="icon copy"
                          onClick={() => newDoc(d)}
                        >
                          <CopyPlus />
                        </button>
                      )}
                    </div>
                  ))}
                  {!list.length && (
                    <div className="empty">
                      <Files />
                      <b>
                        {subset.length
                          ? "Không tìm thấy biên bản"
                          : "Chưa có biên bản"}
                      </b>
                      <small>
                        {folder?.permission === "view"
                          ? "Bạn đang có quyền xem."
                          : "Chọn mẫu, chụp ghi chép và kiểm tra số liệu trước khi lưu."}
                      </small>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
        {!history && list.length > 0 && (
          <small className="row">
            <CopyPlus size={16} /> Dùng lại mẫu gốc để tạo biên bản mới, không
            sao chép số liệu đã nhập.
          </small>
        )}
      </section>
      {modal === "doc" && (
        <NewDoc
          go={go}
          close={() => show("")}
          folders={folders}
          initial={copy?.folder || folder?.id || ""}
          copy={copy}
        />
      )}
      {(modal === "folder" || modal === "assign") && (
        <FoldersPanel
          folder={modal === "assign" ? folder : undefined}
          close={() => show("")}
          created={(id) => {
            show("");
            wait(true);
            select(id);
            if (!activityMode) {
              generation.current++;
              loading.current = false;
              void load();
            }
          }}
        />
      )}
    </div>
  );
}
function App() {
  const [session, set] = useState<Session>(),
    [error, warn] = useState(""),
    [doc, open] = useState(pathDoc),
    [people, manage] = useState(false),
    [shift, selectShift] = useState<{ id: string; name: string }>(),
    [ops, section] = useState(() => {
      const params = new URLSearchParams(location.search);
      const tab = params.get("tab") || "";
      return params.has("stock")
        ? "stock"
        : ["stock", "money", "projects"].includes(tab)
          ? tab
          : "";
    }),
    [alarms, remind] = useState<Alarm[]>([]),
    [clock, punch] = useState(
      new URLSearchParams(location.search).get("tab") === "clock",
    ),
    [menu, show] = useState(false),
    [change, edit] = useState(false);
  const me = session?.user;
  usePageMemory(
    me,
    ops || (clock ? "clock" : people ? "people" : doc ? "editor" : "docs"),
  );
  useEffect(() => {
    if (!me || me.reset) return;
    const update = (e: Event) => remind((e as CustomEvent).detail);
    const resume = () => {
      if (!document.hidden) void refreshAlarms().catch(() => {});
    };
    window.addEventListener("imt-due", update);
    document.addEventListener("visibilitychange", resume);
    if (session?.reminders) {
      remind(session.reminders);
      syncAlarms(session.reminders);
    } else resume();
    return () => {
      window.removeEventListener("imt-due", update);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [me?.id, me?.reset]);
  useRefresh(async () => {
    if (me && !me.reset && alarms.length) await refreshAlarms().catch(() => {});
  }, 60000);
  const startup = useRef(0);
  const connected = useRef(false);
  const start = () => {
    const attempt = ++startup.current;
    connected.current = false;
    warn("");
    api(pathDoc() ? "session" : "session?home=true")
      .then((result) => {
        if (attempt !== startup.current) return;
        connected.current = true;
        const screen = restorePage(result.user);
        if (screen && !pathDoc()) {
          section(
            ["stock", "money", "projects"].includes(screen) ? screen : "",
          );
          punch(screen === "clock");
          manage(screen === "people" && result.user.role === "admin");
        }
        set(result);
      })
      .catch((e) => {
        if (attempt === startup.current) warn(message(e));
      });
  };
  useEffect(() => {
    start();
    const resume = () => {
      if (!connected.current) start();
    };
    window.addEventListener("online", resume);
    const expire = () => {
      forgetPage(true);
      selectShift(undefined);
      startup.current++;
      set((s) => (s ? { ...s, user: null, home: undefined } : s));
      manage(false);
      punch(false);
      show(false);
      edit(false);
      section("");
      remind([]);
      clearAlarms();
    };
    window.addEventListener("expired", expire);
    return () => {
      window.removeEventListener("online", resume);
      window.removeEventListener("expired", expire);
    };
  }, []);
  const go = (id: string) => {
    set((s) => (s?.home ? { ...s, home: undefined } : s));
    section("");
    selectShift(undefined);
    window.scrollTo(0, 0);
    open(id);
    manage(false);
    punch(false);
    show(false);
    forgetPage();
    history.replaceState({}, "", id ? "/?doc=" + id : "/");
  };
  const logout = async () => {
    try {
      await api("logout", {});
      navigator.serviceWorker?.controller?.postMessage("clear-notices");
      clearAlarms();
      forgetPage(true);
      location.replace("/");
    } catch {
      alert("Chưa đăng xuất được. Kiểm tra mạng.");
    }
  };
  if (error || !session) return <Connecting error={error} retry={start} />;
  if (!me)
    return (
      <Auth
        setup={session.setup}
        done={(user) => set({ ...session, user, setup: false })}
      />
    );
  const changeForm = (
    <ChangePassword
      forced={!!me.reset}
      logout={logout}
      done={() => {
        edit(false);
        start();
      }}
    />
  );
  if (me.reset) return changeForm;
  return (
    <>
      <header className="top">
        <div className="topin">
          <button className="plain" onClick={() => go("")}>
            <Brand />
          </button>
          <nav aria-label="Điều hướng chính">
            <button
              className={ops === "projects" ? "active" : ""}
              onClick={() => {
                go("");
                section("projects");
              }}
            >
              <FolderKanban />
              Dự án
            </button>
            <button
              className={!people && !clock && !ops ? "active" : ""}
              onClick={() => go("")}
            >
              <Files />
              Biên bản
            </button>
            <button
              className={clock ? "active" : ""}
              onClick={() => {
                go("");
                punch(true);
              }}
            >
              <Clock />
              Chấm công
            </button>
            <button
              className={ops === "stock" ? "active" : ""}
              onClick={() => {
                go("");
                section("stock");
              }}
            >
              <Boxes />
              Kho
            </button>
            <button
              className={ops === "money" ? "active" : ""}
              onClick={() => {
                go("");
                section("money");
              }}
            >
              <Wallet />
              Thu chi
            </button>
          </nav>
          <div className="tools38">
            <Notices
              userId={me.id}
              key={me.id}
              jump={(tab) => {
                go("");
                if (tab === "clock") punch(true);
                else if (["projects", "money", "stock"].includes(tab))
                  section(tab);
              }}
            />
            {me.role === "admin" && (
              <button
                aria-label="Thành viên"
                title="Thành viên"
                className={"icon team38 " + (people ? "selected" : "")}
                onClick={() => {
                  go("");
                  manage(true);
                }}
              >
                <Users />
              </button>
            )}
          </div>
          <button
            aria-label="Tài khoản"
            className="plain account"
            onClick={() => show(!menu)}
          >
            <span className="avatar">{me.name[0]}</span>
            <span>{me.name}</span>
            <Menu size={18} />
          </button>
          {menu && (
            <div className="acctmenu panel stack">
              <b>{me.name}</b>
              <small>
                {me.role === "admin"
                  ? "Quản trị viên"
                  : me.role === "manager"
                    ? "Quản lý"
                    : "Nhân viên"}{" "}
                · {me.account}
              </small>
              <button
                onClick={() => {
                  edit(true);
                  show(false);
                }}
              >
                <KeyRound />
                Đổi mật khẩu
              </button>
              <button onClick={logout}>
                <LogOut />
                Đăng xuất
              </button>
            </div>
          )}
        </div>
      </header>
      <main>
        {alarms.some((a) => a.due <= Date.now()) && (
          <button
            className="alarm37"
            onClick={() => {
              go("");
              section("stock");
            }}
          >
            <BellRing />
            Bạn có {alarms.filter((a) => a.due <= Date.now()).length} phiếu quá
            hạn. Xem kho
          </button>
        )}
        {ops === "projects" ? (
          <Projects
            me={me}
            assign={(item, close) => (
              <FoldersPanel folder={item} close={close} created={() => {}} />
            )}
            docs={(id) => {
              sessionStorage.setItem("dir:" + me.id, id);
              go("");
            }}
            clock={(p) => {
              go("");
              selectShift(p);
              punch(true);
            }}
          />
        ) : ops ? (
          <Operations key={ops} mode={ops} me={me} />
        ) : clock ? (
          <Attendance admin={me.role !== "member"} initial={shift} />
        ) : doc ? (
          <Editor key={doc} id={doc} home={() => go("")} ai={session.ai} />
        ) : people ? (
          <People />
        ) : (
          <Home
            key={me.id}
            initial={session.home}
            go={go}
            me={me}
            ai={session.ai}
          />
        )}
      </main>
      {change && changeForm}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});

type Snapshot = {
  proposal: {
    unmatched?: string[];
    append?: boolean;
    destination?: number[];
    cells?: {
      key: string;
      value: string;
      reason: string;
      confidence: string;
      source?: string;
      target?: string;
      identity?: string;
      alternative?: string;
    }[];
    before?: Record<string, string>;
    missing?: string[];
  };
  current: Record<string, string>;
  applied: Record<string, string>;
  has_photo: boolean;
  revision: number | null;
};
function Audit({
  row,
  close,
  open,
}: {
  row: EventRow;
  close: () => void;
  open: () => void;
}) {
  const [data, set] = useState<Snapshot>(),
    [zoom, toggle] = useState(false),
    [diff, filter] = useState(false);
  const { err, run, busy } = useJob();
  useEffect(() => {
    run(async () => set(await api("activity/" + row.id)));
  }, [row.id]);
  const proposed = new Map(data?.proposal?.cells?.map((x) => [x.key, x]));
  const keys = Array.from(
    new Set([
      ...proposed.keys(),
      ...(data?.proposal?.missing || []),
      ...(data?.proposal?.append ? [] : Object.keys(data?.current || {})),
      ...Object.keys(data?.applied || {}),
    ]),
  ).sort(
    (a, b) =>
      Number(a.match(/\d+$/)?.[0] || 0) - Number(b.match(/\d+$/)?.[0] || 0) ||
      a.localeCompare(b, "vi", { numeric: true }),
  );
  return (
    <Modal title="Đối chiếu lượt đọc" wide close={close}>
      <div className="apart wrap">
        <div>
          <b>
            {row.title} · Trang {row.page_no}
          </b>
          <small>
            {row.name} (@{row.account}) · {row.kind} · {date(row.created)}
          </small>
        </div>
        <button className="primary" onClick={open}>
          Mở biên bản
        </button>
      </div>
      <Warn text={err} />
      {busy && <Busy />}
      {data && (
        <div className="split audit">
          <section className="stack">
            {data.has_photo ? (
              <>
                <div
                  className={"photo " + (zoom ? "zoom" : "")}
                  onClick={() => toggle(!zoom)}
                >
                  <img
                    alt="Ảnh đối chiếu"
                    src={"/api/activity/" + row.id + "/photo"}
                  />
                </div>
                <small>Chạm ảnh để phóng to. Kéo để xem từng vùng.</small>
              </>
            ) : (
              <p>Không có ảnh lưu cho lượt này.</p>
            )}
            <b>
              {data.revision
                ? Object.keys(data.applied).length +
                  " ô xác nhận · Bản " +
                  data.revision
                : data.proposal.cells
                  ? "Chưa lưu đề xuất"
                  : "Không có dữ liệu đề xuất lưu kèm"}
            </b>
            <small>
              Ô vàng có sai khác hoặc cần kiểm tra. Dấu — là không có giá trị.
              Xem Lịch sử trong biên bản để biết ai sửa sau đó.
            </small>
          </section>
          <section className="stack">
            <label className="row">
              <input
                type="checkbox"
                checked={diff}
                onChange={(e) => filter(e.target.checked)}
              />
              Chỉ hiện ô cần kiểm tra
            </label>
            {!!data.proposal.unmatched?.length && (
              <details>
                <summary>Mục chưa ghép</summary>
                {data.proposal.unmatched.map((x, i) => (
                  <small key={i}>{x}</small>
                ))}
              </details>
            )}
            <div className="auditlist">
              <div className="auditrow heading">
                <b>Ô</b>
                <b>AI đọc</b>
                <b>Đã lưu</b>
                <b>Hiện tại</b>
              </div>
              {keys.map((k) => {
                const item = proposed.get(k),
                  ai = item?.value,
                  saved = data.applied[k],
                  now = data.current[k],
                  prior = data.proposal.before?.[k];
                const flag =
                  !ai ||
                  ai !== now ||
                  (saved && saved !== now) ||
                  item?.confidence !== "high";
                if (diff && !flag) return null;
                return (
                  <div
                    key={k}
                    className={"auditrow " + (flag ? "uncertain" : "")}
                  >
                    <b>{k}</b>
                    <span>{ai || "—"}</span>
                    <span>{saved || "—"}</span>
                    <span>{now || "—"}</span>
                    {item?.source && (
                      <small>
                        {item.identity ? item.identity + " · " : ""}
                        {item.source} → {item.target}
                        {item.alternative
                          ? " · Lượt khác " + item.alternative
                          : ""}
                      </small>
                    )}
                    {prior && <small>Trước lượt đọc · {prior}</small>}
                    {item?.confidence !== "high" && item?.reason && (
                      <small>{item.reason}</small>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </Modal>
  );
}
