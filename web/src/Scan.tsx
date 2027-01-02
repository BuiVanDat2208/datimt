import { useState, useEffect, useRef } from "react";
import {
  Camera,
  FileUp,
  RotateCw,
  ScanLine,
  Check,
  ImagePlus,
} from "lucide-react";
import { api, Busy, describe, Modal, Sheet, useJob, Warn } from "./shared";

type Suggestion = {
  key: string;
  value: string;
  confidence: string;
  reason: string;
  selected: boolean;
  prior?: string;
  missing?: boolean;
  source?: string;
  target?: string;
  identity?: string;
  alternative?: string;
  options?: string[];
  votes?: number;
  sourceRow?: number;
};
type Props = {
  path: string;
  index: number;
  s: Sheet;
  close: () => void;
  save: (
    values: Record<string, string>,
    before: Record<string, string>,
    event: string,
    reviewed: boolean,
  ) => Promise<void>;
};
export async function reduce(file: File) {
  if (!file.type.startsWith("image/")) return file;
  try {
    const img = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    const scale = Math.min(1, 2600 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", 0.94),
    );
    return blob ? new File([blob], "anh.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

type Item = {
  file: File;
  camera: boolean;
  angle: number;
  notice: string;
  list: Suggestion[];
  event?: string;
  note?: string;
  error?: string;
  done?: boolean;
  byLabel?: boolean;
  unmatched?: string[];
};
function Thumbnail({ item }: { item: Item }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const u = URL.createObjectURL(item.file);
    ref.current.src = u;
    return () => URL.revokeObjectURL(u);
  }, [item.file]);
  return item.file.type.startsWith("image/") ? (
    <img
      ref={ref}
      style={{ transform: "rotate(" + item.angle + "deg)" }}
      alt=""
    />
  ) : (
    <FileUp />
  );
}
export default function Scan({ path, index, s, close, save }: Props) {
  const [queue, setQueue] = useState<Item[]>([]),
    [pos, select] = useState(0),
    [verify, toggle] = useState(true),
    [deep, intense] = useState(true),
    [onlyReview, filterReview] = useState(false),
    [append, mode] = useState(!!s.table),
    [instruction, ask] = useState(""),
    [stage, setStage] = useState(""),
    [zoom, enlarge] = useState(false),
    [confirming, confirmSave] = useState(""),
    [quit, askQuit] = useState(false);
  const { busy, err, run, setErr } = useJob();
  const camera = useRef<HTMLInputElement>(null),
    pick = useRef<HTMLInputElement>(null),
    top = useRef<HTMLDivElement>(null),
    cancel = useRef(false);
  const item = queue[pos],
    file = item?.file,
    list = item?.list || [],
    event = item?.event || "";
  const pending = queue.filter((x) => !x.done && !x.event).length;
  const frozen = queue.some((x) => x.event);
  const count = list.filter((x) => x.selected && x.value.trim()).length;
  const rows = new Set(
    list
      .filter(
        (x) =>
          x.selected &&
          x.value.trim() &&
          Number(x.key.match(/\d+$/)?.[0]) >= (s.table?.start || 1),
      )
      .map((x) => x.key.match(/\d+$/)?.[0]),
  );
  function patch(i: number, change: Partial<Item>) {
    setQueue((prev) => prev.map((x, j) => (i === j ? { ...x, ...change } : x)));
  }
  function change(list: Suggestion[]) {
    patch(pos, { list });
    confirmSave("");
  }
  function update(i: number, p: Partial<Suggestion>) {
    change(list.map((x, j) => (i === j ? { ...x, ...p } : x)));
  }
  function jump(i: number) {
    filterReview(false);
    select(i);
    confirmSave("");
    setErr("");
    enlarge(false);
    askQuit(false);
    top.current?.closest(".body")?.scrollTo({ top: 0 });
  }
  useEffect(() => {
    cancel.current = false;
    return () => {
      cancel.current = true;
    };
  }, []);

  function add(files: File[], cam: boolean) {
    if (busy || !files.length) return;
    if (queue.length + files.length > 10) {
      setErr("Chọn tối đa 10 tệp mỗi đợt. Hãy chia thành các đợt nhỏ hơn.");
      return;
    }
    const fresh: Item[] = files.map((file) => ({
      file,
      camera: cam,
      angle: 0,
      notice: "",
      list: [],
    }));
    const start = queue.length;
    setQueue([...queue, ...fresh]);
    jump(start);
    run(async () => {
      for (let i = 0; i < fresh.length && !cancel.current; i++) {
        const f = fresh[i].file;
        if (!f.type.startsWith("image/")) continue;
        setStage(
          "Xác định chiều ảnh " +
            (start + i + 1) +
            " / " +
            (start + fresh.length),
        );
        try {
          const form = new FormData(),
            reduced = await reduce(f);
          form.set("file", reduced);
          const res = await api(path + "/orientation", form);
          patch(start + i, {
            file: reduced,
            angle: res.angle,
            notice: res.certain
              ? res.angle
                ? "Đã tự xoay " + res.angle + "° theo chiều chữ."
                : "Ảnh đang đúng chiều."
              : "Kiểm tra chiều ảnh trước khi đọc.",
          });
        } catch {
          patch(start + i, { notice: "Chưa tự xoay được. Hãy kiểm tra ảnh." });
        }
      }
    });
  }
  function remove() {
    if (busy) return;
    setQueue(queue.filter((_, i) => i !== pos));
    jump(Math.max(0, Math.min(pos, queue.length - 2)));
  }
  function move(step: number) {
    const items = [...queue];
    const j = pos + step;
    [items[pos], items[j]] = [items[j], items[pos]];
    setQueue(items);
    jump(j);
  }
  function scan(again = false) {
    run(async () => {
      const ids = queue
        .map((_, i) => i)
        .filter((i) => (again ? i === pos : !queue[i].done && !queue[i].event));
      if (!ids.length) return;
      jump(ids[0]);
      for (let j = 0; j < ids.length && !cancel.current; j++) {
        const i = ids[j],
          entry = queue[i];
        setStage(
          "Đang đọc " +
            (j + 1) +
            " / " +
            ids.length +
            " · " +
            (entry.file.type.startsWith("image/") ? "Ảnh " : "Tệp ") +
            (i + 1),
        );
        try {
          const f = new FormData();
          f.set("file", entry.file);
          f.set("sheet", String(index));
          f.set("camera", String(entry.camera));
          f.set("compare", "true");
          f.set("append", String(append));
          f.set("verify", String(verify));
          f.set("by_label", String(verify));
          f.set(
            "deep",
            String(verify && deep && !!s.table && queue.length === 1),
          );
          f.set("angle", String(entry.angle));
          f.set("instruction", instruction);
          const result = await api(path + "/scan", f);
          const items: Suggestion[] = [
            ...result.cells,
            ...(result.missing || []).map((key: string) => ({
              key,
              value: "",
              confidence: "low",
              missing: true,
              target: result.labels?.[key],
              reason:
                "Chưa có số liệu tương ứng. Chỉ bổ sung nếu thấy trên ảnh.",
            })),
          ];
          const number = (key: string) => Number(key.match(/\d+$/)?.[0] || 0);
          const suggestions = items
            .map((x) => ({
              ...x,
              prior: result.before?.[x.key] || "",
              selected:
                !result.before?.[x.key] &&
                x.confidence !== "low" &&
                !!x.value.trim() &&
                (!append || !i || number(x.key) >= s.table!.start),
            }))
            .sort(
              (a, b) =>
                number(a.key) - number(b.key) || a.key.localeCompare(b.key),
            );
          patch(i, {
            event: result.event,
            byLabel: result.byLabel,
            unmatched: result.unmatched,
            list: suggestions,
            error: "",
            note:
              result.note ||
              (!items.length ? "Chưa tìm thấy dữ liệu phù hợp." : ""),
          });
        } catch (e: any) {
          patch(i, { error: e.message || "Không đọc được tệp." });
          if (e.status === 429 || e.status === 403) break;
        }
      }
    });
  }
  function finish() {
    if (quit || !queue.some((x) => !x.done)) {
      cancel.current = true;
      close();
    } else {
      askQuit(true);
      top.current?.closest(".body")?.scrollTo({ top: 0 });
    }
  }
  function next() {
    patch(pos, { done: true });
    const pending = queue.findIndex((x, i) => i !== pos && !x.done);
    if (pending === -1) close();
    else jump(pending);
  }
  return (
    <Modal title="Đọc và điền bằng AI" close={finish} wide>
      <div ref={top} className="stack batch">
        {quit && (
          <div className="panel pad stack">
            <b>Đóng và bỏ các tệp chưa lưu?</b>
            <small>Các dòng đã lưu vẫn còn trong biên bản.</small>
            <div className="row">
              <button onClick={() => askQuit(false)}>Tiếp tục</button>
              <button onClick={finish}>Đóng đợt này</button>
            </div>
          </div>
        )}
        {s.table && (
          <div className="switch32">
            <button
              className={append ? "on" : ""}
              disabled={busy || frozen}
              onClick={() => mode(true)}
            >
              Nối tiếp
            </button>
            <button
              className={!append ? "on" : ""}
              disabled={busy || frozen}
              onClick={() => mode(false)}
            >
              Đối chiếu và sửa
            </button>
          </div>
        )}
        <small>
          {append
            ? "Thêm từ dòng " +
              s.table?.next +
              " trên trang này. Tự mở rộng bảng khi hết dòng."
            : "Đọc theo ô trên mẫu. Kiểm tra từng ảnh để tránh thay nhầm dữ liệu cũ."}
        </small>
        <div className="row batchbuttons">
          <button disabled={busy} onClick={() => camera.current?.click()}>
            <Camera />
            Chụp ảnh
          </button>
          <button disabled={busy} onClick={() => pick.current?.click()}>
            <ImagePlus />
            Chọn nhiều ảnh
          </button>
          <input
            ref={camera}
            hidden
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              add(Array.from(e.target.files || []), true);
              e.target.value = "";
            }}
          />
          <input
            ref={pick}
            hidden
            multiple
            type="file"
            accept="image/*,.pdf,.xlsx,.docx"
            onChange={(e) => {
              add(Array.from(e.target.files || []), false);
              e.target.value = "";
            }}
          />
        </div>
        {!!queue.length && (
          <>
            <div className="apart">
              <b>
                Tệp {pos + 1} / {queue.length}
              </b>
              <small>{queue.filter((x) => x.done).length} đã lưu</small>
            </div>
            <div className="film">
              {queue.map((x, i) => (
                <button
                  key={i}
                  aria-label={"Tệp " + (i + 1)}
                  aria-pressed={i === pos}
                  className={x.done ? "done" : x.error ? "error" : ""}
                  disabled={busy}
                  onClick={() => jump(i)}
                >
                  <Thumbnail item={x} />
                  <span>{x.done ? "✓" : x.error ? "!" : i + 1}</span>
                  <small>
                    {x.done
                      ? "Đã lưu"
                      : x.error
                        ? "Lỗi"
                        : x.event
                          ? x.list.length + " ô"
                          : "Chờ đọc"}
                  </small>
                </button>
              ))}
            </div>
            {!busy && !item.done && (
              <div className="apart">
                <div className="row">
                  {!frozen && queue.length > 1 && (
                    <>
                      <button disabled={pos === 0} onClick={() => move(-1)}>
                        ← Trước
                      </button>
                      <button
                        disabled={pos === queue.length - 1}
                        onClick={() => move(1)}
                      >
                        Sau →
                      </button>
                    </>
                  )}
                </div>
                <button className="plain" onClick={remove}>
                  Bỏ tệp này
                </button>
              </div>
            )}
          </>
        )}
        {busy && <Busy text={stage} />}
        <Warn text={err || item?.error || ""} />
      </div>
      <div className="split scan">
        <section className="stack">
          {!file ? (
            <button className="drop big" onClick={() => pick.current?.click()}>
              <ImagePlus size={38} />
              <b>Thêm ảnh hoặc tài liệu</b>
              <small>Tối đa 10 tệp · 12 MB mỗi tệp</small>
            </button>
          ) : file.type.startsWith("image/") ? (
            <>
              <div
                className={"photo " + (zoom ? "zoom" : "")}
                onClick={() => enlarge(!zoom)}
              >
                <Upright file={file} angle={item.angle} />
              </div>
              <div className="apart">
                <small>{item.notice} Chạm để phóng to.</small>
                <button
                  disabled={busy || item.done}
                  onClick={() => {
                    patch(pos, {
                      angle: (item.angle + 90) % 360,
                      list: [],
                      event: undefined,
                      notice: "",
                      note: "",
                      unmatched: [],
                    });
                    confirmSave("");
                  }}
                >
                  <RotateCw />
                  Xoay ảnh
                </button>
              </div>
            </>
          ) : (
            <div className="panel pad">
              <b>{file.name}</b>
            </div>
          )}
          {(!event || pending > 0) && (
            <>
              {verify && (
                <div className="tip">
                  <b>Ghép theo tên thông số</b>
                  <small>
                    Ảnh và mẫu có thể khác thứ tự cột. Kiểm tra mã thiết bị và
                    đơn vị trước khi lưu.
                  </small>
                </div>
              )}
              {verify &&
                s.table &&
                queue.length === 1 &&
                file?.type.startsWith("image/") && (
                  <label className="row">
                    <input
                      type="checkbox"
                      checked={deep}
                      disabled={busy}
                      onChange={(e) => intense(e.target.checked)}
                    />
                    Đọc kỹ · Phóng to kiểm tra lần thứ ba
                  </label>
                )}
              <details>
                <summary>Tuỳ chọn nhận diện</summary>
                <label>
                  Gợi ý cho AI
                  <textarea
                    maxLength={400}
                    disabled={busy}
                    value={instruction}
                    onChange={(e) => ask(e.target.value)}
                  />
                </label>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={verify}
                    disabled={busy}
                    onChange={(e) => toggle(e.target.checked)}
                  />
                  Ghép theo nhãn và đơn vị · Đọc hai lần
                </label>
              </details>
              <small>
                Máy chủ tự xoay ảnh khi chọn. Bấm đọc sẽ gửi {pending} tệp tới
                Gemini (tối đa{" "}
                {pending *
                  (verify
                    ? deep &&
                      s.table &&
                      queue.length === 1 &&
                      file?.type.startsWith("image/")
                      ? 3
                      : 2
                    : 1)}{" "}
                lượt). Quản trị viên có thể xem lại ảnh và kết quả.
              </small>
              <button
                disabled={busy || !pending}
                className="primary"
                onClick={() => scan()}
              >
                <ScanLine />
                {pending > 1
                  ? "Đọc " + pending + " tệp bằng Gemini"
                  : "Đọc bằng Gemini"}
              </button>
            </>
          )}
          {event && !item.done && (
            <button disabled={busy} onClick={() => scan(true)}>
              Đọc lại tệp này
            </button>
          )}
        </section>
        <section className="stack">
          {item?.done ? (
            <b>Đã lưu vào biên bản.</b>
          ) : (
            <>
              {event && (
                <div>
                  <b>Đề xuất · Tệp {pos + 1}</b>
                  <small>
                    {append
                      ? "Địa chỉ ô dưới đây theo mẫu gốc. Dữ liệu được nối theo thứ tự bạn lưu."
                      : "Chỉ chọn ô cũ nếu bạn muốn thay thế."}
                  </small>
                </div>
              )}
              {item?.note && <small>{item.note}</small>}
              {!!item?.unmatched?.length && (
                <details className="tip" open>
                  <summary>{item.unmatched.length} mục chưa ghép được</summary>
                  {item.unmatched.map((x, i) => (
                    <small key={i}>{x}</small>
                  ))}
                </details>
              )}
              {!file && (
                <div className="empty">
                  <ScanLine />
                  <b>Đọc nhiều ảnh trong một đợt</b>
                  <small>Sắp xếp ảnh, bấm đọc rồi duyệt từng ảnh để lưu.</small>
                </div>
              )}

              {!!list.length && (
                <>
                  <div className="panel pad stack">
                    <b>
                      {count} ô sẽ ghi ·{" "}
                      {
                        list.filter(
                          (x) => x.missing && !x.value.trim() && !x.prior,
                        ).length
                      }{" "}
                      ô chưa có số liệu
                    </b>
                    {append && (
                      <small>
                        {rows.size
                          ? "Dự kiến dòng " +
                            s.table!.next +
                            " đến " +
                            (s.table!.next + rows.size - 1)
                          : "Hãy chọn dữ liệu trong ít nhất một dòng."}
                      </small>
                    )}
                    <small>
                      {
                        list.filter(
                          (x) => x.prior && x.value && x.value !== x.prior,
                        ).length
                      }{" "}
                      ô khác dữ liệu cũ ·{" "}
                      {
                        list.filter((x) => !x.selected && !x.prior && x.value)
                          .length
                      }{" "}
                      đề xuất chưa chọn
                    </small>
                    <div className="row wrap">
                      <button
                        disabled={busy}
                        onClick={() =>
                          change(
                            list.map((x) => ({
                              ...x,
                              selected:
                                x.selected ||
                                (!x.prior &&
                                  x.confidence === "high" &&
                                  !!x.value.trim()),
                            })),
                          )
                        }
                      >
                        Chọn ô trống có độ tin cậy cao
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          change(list.map((x) => ({ ...x, selected: false })))
                        }
                      >
                        Bỏ chọn
                      </button>
                    </div>
                  </div>
                  <label className="row">
                    <input
                      type="checkbox"
                      checked={onlyReview}
                      onChange={(e) => filterReview(e.target.checked)}
                    />
                    Chỉ xem ô cần kiểm tra hoặc bỏ sót
                  </label>
                  <div className="results stack">
                    {onlyReview &&
                      !list.some(
                        (c) => c.confidence !== "high" || !c.selected,
                      ) && (
                        <small>
                          Không có ô bị bỏ qua hoặc cần kiểm tra riêng.
                        </small>
                      )}
                    {list.map((c, i) =>
                      onlyReview &&
                      c.confidence === "high" &&
                      c.selected ? null : (
                        <div
                          key={c.key}
                          className={
                            "suggest " +
                            (c.confidence !== "high" ? "uncertain" : "")
                          }
                        >
                          <label className="row">
                            <input
                              type="checkbox"
                              disabled={busy}
                              checked={c.selected}
                              onChange={(e) =>
                                update(i, { selected: e.target.checked })
                              }
                            />
                            {c.key} · {c.target || describe(s, c.key)}
                          </label>
                          {c.source && (
                            <small>
                              Ảnh{c.sourceRow ? " · dòng " + c.sourceRow : ""}
                              {c.identity ? " · " + c.identity : ""} ·{" "}
                              {c.source}
                            </small>
                          )}
                          {c.alternative && (
                            <small>
                              Kết quả khác · <b>{c.alternative}</b>
                            </small>
                          )}
                          {c.options?.length ? (
                            <div className="row wrap">
                              {c.options.map((v) => (
                                <button
                                  key={v}
                                  disabled={busy}
                                  onClick={() =>
                                    update(i, { value: v, selected: true })
                                  }
                                >
                                  Dùng {v}
                                </button>
                              ))}
                            </div>
                          ) : null}
                          {c.prior && (
                            <small>
                              Đang có <b>{c.prior}</b> ·{" "}
                              {c.prior === c.value
                                ? "Trùng kết quả"
                                : "Chọn để thay thế"}
                            </small>
                          )}
                          <input
                            placeholder="Điền số liệu còn thiếu"
                            aria-label={"Đề xuất " + c.key}
                            disabled={busy}
                            value={c.value}
                            maxLength={2000}
                            onChange={(e) =>
                              update(i, {
                                value: e.target.value,
                                selected: true,
                              })
                            }
                          />
                          {c.confidence !== "high" && (
                            <small>
                              Cần kiểm tra · {c.reason || "Chưa đọc rõ"}
                            </small>
                          )}
                        </div>
                      ),
                    )}
                  </div>
                  {confirming && <div className="tip">{confirming}</div>}
                  <Warn text={err} />
                  <button
                    className="primary"
                    disabled={busy || !count || (append && !rows.size)}
                    onClick={() => {
                      const skipped = list.filter(
                        (c) => !c.prior && (!c.selected || !c.value.trim()),
                      ).length;
                      const overwrite = list.filter(
                        (c) =>
                          c.selected &&
                          c.prior &&
                          c.value.trim() &&
                          c.value !== c.prior,
                      ).length;
                      if (
                        !confirming &&
                        (item.byLabel ||
                          skipped ||
                          overwrite ||
                          list.some(
                            (c) => c.selected && c.confidence !== "high",
                          ))
                      ) {
                        confirmSave(
                          "Ghi " +
                            count +
                            " ô, trong đó thay " +
                            overwrite +
                            " ô cũ. Còn " +
                            skipped +
                            " ô trong danh sách chưa chọn. Hãy kiểm tra mã thiết bị, đơn vị và số đo với ảnh trước khi lưu.",
                        );
                        return;
                      }
                      setStage("Đang lưu…");
                      run(async () => {
                        await save(
                          Object.fromEntries(
                            list
                              .filter((c) => c.selected && c.value.trim())
                              .map((c) => [c.key, c.value]),
                          ),
                          Object.fromEntries(
                            list
                              .filter((c) => c.selected && c.value.trim())
                              .map((c) => [c.key, c.prior || ""]),
                          ),
                          event,
                          !!confirming,
                        );
                        next();
                      });
                    }}
                  >
                    <Check />
                    {confirming ? "Đã kiểm tra · Lưu" : "Xác nhận điền"} {count}{" "}
                    ô
                  </button>
                </>
              )}
            </>
          )}
        </section>
      </div>
    </Modal>
  );
}

function Upright({ file, angle }: { file: File; angle: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      const canvas = ref.current;
      if (!canvas) return;
      const scale = Math.min(1, 2400 / Math.max(image.width, image.height)),
        w = Math.round(scale * image.width),
        h = Math.round(scale * image.height);
      canvas.width = angle % 180 ? h : w;
      canvas.height = angle % 180 ? w : h;
      const ctx = canvas.getContext("2d")!;
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((angle * Math.PI) / 180);
      ctx.drawImage(image, -w / 2, -h / 2, w, h);
    };
    image.src = url;
    return () => {
      image.onload = null;
      URL.revokeObjectURL(url);
    };
  }, [file, angle]);
  return <canvas role="img" aria-label="Ảnh đối chiếu" ref={ref} />;
}
