import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ChevronRight,
  Camera,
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

type Session = { user: Person | null; setup: boolean; ai: boolean };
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
                {p.account} ·{" "}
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
              </>
            )}
            <Password label="Mật khẩu tạm" fresh />
            <p>
              Gửi riêng thông tin cho thành viên. Người này sẽ đổi mật khẩu khi
              đăng nhập và chỉ thấy các biên bản được chia sẻ hoặc tự tạo.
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
  go,
  close,
}: {
  go: (id: string) => void;
  close: () => void;
}) {
  const [options, set] = useState<Record<string, string>>({}),
    [template, select] = useState(""),
    [file, setFile] = useState<File>(),
    [title, name] = useState("");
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
            if (file) f.set("file", file);
            else if (template) f.set("template", template);
            else throw Error("Vui lòng chọn mẫu.");
            go((await api("docs", f)).id);
          });
        }}
      >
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
          Với Word, dùng ô bảng trống, dòng chấm hoặc {"{{Tên trường}}"}. PDF
          scan có thể đặt ô trực tiếp trên trang.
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

function Home({
  go,
  me,
  ai,
}: {
  go: (id: string) => void;
  me: Person;
  ai: boolean;
}) {
  const [all, set] = useState<Doc[]>([]),
    [modal, show] = useState(false),
    [q, search] = useState(""),
    [filter, choose] = useState("Tất cả");
  const { run, busy, err, setErr } = useJob();
  useEffect(() => {
    let active = true;
    async function load() {
      const docs = await api("docs");
      if (active) {
        set(docs);
        setErr("");
      }
    }
    run(load);
    const timer = setInterval(() => {
      if (!document.hidden) load().catch((e) => setErr(message(e)));
    }, 20000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  const list = all.filter(
    (d) =>
      (d.title + " " + d.author + " " + d.filename)
        .toLowerCase()
        .includes(q.trim().toLowerCase()) &&
      (filter === "Tất cả" ||
        (filter === "Đã chốt"
          ? d.closed
          : filter === "Đang làm"
            ? !d.closed
            : d.owner !== me.id)),
  );
  return (
    <div className="stack home">
      <div className="apart wrap">
        <div>
          <h1>Biên bản</h1>
          <p>
            {me.role === "admin"
              ? "Toàn bộ biên bản của nhóm."
              : "Các biên bản của bạn và được chia sẻ với bạn."}
          </p>
        </div>
        <button className="primary" onClick={() => show(true)}>
          <Plus />
          Tạo biên bản
        </button>
      </div>
      {!ai && (
        <Warn text="Máy chủ chưa có khóa Gemini. Bạn vẫn có thể nhập tay." />
      )}
      {!all.length && !busy && (
        <div className="welcome">
          <div>
            <span className="eyebrow">Bắt đầu</span>
            <h2>Chọn mẫu, rồi chụp ghi chép</h2>
            <p>Đọc chữ viết tay, kiểm tra ô AI đề xuất và lưu vào mẫu gốc.</p>
            <button onClick={() => show(true)}>
              <FileUp />
              Chọn mẫu biên bản
            </button>
          </div>
          <div className="welcomeicons">
            <Files />
            <Camera />
            <BookOpenCheck />
          </div>
        </div>
      )}
      <div className="apart wrap">
        <div className="row filters">
          {["Tất cả", "Đang làm", "Đã chốt", "Được chia sẻ"].map((k) => (
            <button
              key={k}
              className={filter === k ? "current" : ""}
              onClick={() => choose(k)}
            >
              {k}
            </button>
          ))}
        </div>
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Tìm tên hoặc người tạo"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      <Warn text={err} />
      <section className="panel">
        {!!list.length && (
          <div className="docline tablehead">
            <span>Tên biên bản</span>
            <span>Người tạo</span>
            <span>Trạng thái</span>
            <span>Cập nhật</span>
          </div>
        )}
        {list.map((d) => (
          <button className="docline" key={d.id} onClick={() => go(d.id)}>
            <div className="row">
              <FileIcon name={d.filename} />
              <div className="grow">
                <b>{d.title}</b>
                <small>
                  {ext(d.filename).toUpperCase()} ·{" "}
                  {d.permission === "view" ? "Chỉ xem" : "Bản " + d.rev}
                </small>
              </div>
            </div>
            <span>{d.author}</span>
            <span className={"tag " + (d.closed ? "closed" : "")}>
              {d.closed ? "Đã chốt" : "Đang làm"}
            </span>
            <small>{date(d.modified)}</small>
            <ChevronRight size={18} />
          </button>
        ))}
        {!list.length && (
          <div className="empty">
            {busy ? (
              <Busy />
            ) : (
              <>
                <Files />
                <b>
                  {all.length ? "Không tìm thấy biên bản" : "Chưa có biên bản"}
                </b>
                <small>
                  {all.length
                    ? "Thử một từ khóa hoặc bộ lọc khác."
                    : "Biên bản của bạn sẽ xuất hiện tại đây."}
                </small>
              </>
            )}
          </div>
        )}
      </section>
      {modal && <NewDoc close={() => show(false)} go={go} />}
    </div>
  );
}

function App() {
  const [session, set] = useState<Session>(),
    [error, warn] = useState(""),
    [doc, open] = useState(pathDoc),
    [people, manage] = useState(false),
    [menu, show] = useState(false),
    [change, edit] = useState(false);
  const me = session?.user;
  const start = () => {
    warn("");
    api("session")
      .then(set)
      .catch((e) => warn(message(e)));
  };
  useEffect(() => {
    start();
    const expire = () => {
      set((s) => (s ? { ...s, user: null } : s));
      show(false);
      edit(false);
    };
    window.addEventListener("expired", expire);
    return () => window.removeEventListener("expired", expire);
  }, []);
  const go = (id: string) => {
    open(id);
    manage(false);
    show(false);
    history.replaceState({}, "", id ? "/?doc=" + id : "/");
  };
  const logout = async () => {
    try {
      await api("logout", {});
      location.replace("/");
    } catch {
      alert("Chưa đăng xuất được. Kiểm tra mạng.");
    }
  };
  if (error)
    return (
      <div className="empty">
        <Warn text={error} />
        <button onClick={start}>Thử lại</button>
      </div>
    );
  if (!session)
    return (
      <div className="empty">
        <Busy text="Đang kết nối DatIMT…" />
      </div>
    );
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
          <nav>
            <button className={!people ? "active" : ""} onClick={() => go("")}>
              <Files />
              Biên bản
            </button>
            {me.role === "admin" && (
              <button
                className={people ? "active" : ""}
                onClick={() => {
                  go("");
                  manage(true);
                }}
              >
                <Users />
                Thành viên
              </button>
            )}
          </nav>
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
                {me.role === "admin" ? "Quản trị viên" : "Thành viên"} ·{" "}
                {me.account}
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
        {doc ? (
          <Editor key={doc} id={doc} home={() => go("")} ai={session.ai} />
        ) : people ? (
          <People />
        ) : (
          <Home go={go} me={me} ai={session.ai} />
        )}
      </main>
      {change && changeForm}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
