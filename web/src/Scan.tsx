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
  ) => Promise<void>;
};
async function reduce(file: File) {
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
export default function Scan({ path, index, s, close, save }: Props) {
  const [verify, toggle] = useState(!!s.fixed.A1?.includes("VRV/VRF")),
    [fromCam, isCamera] = useState(false);
  const [file, set] = useState<File>(),
    [url, preview] = useState(""),
    [angle, rotate] = useState(0),
    [note, explain] = useState(""),
    [list, change] = useState<Suggestion[]>([]),
    [instruction, ask] = useState("");
  const { busy, err, run, setErr } = useJob(),
    [stage, setStage] = useState(""),
    [zoom, enlarge] = useState(false);
  const [aligning, align] = useState(false),
    [notice, report] = useState(""),
    [event, identify] = useState(""),
    [compare, compareAll] = useState(true);
  const [confirming, confirmSave] = useState("");
  useEffect(() => confirmSave(""), [list]);
  const camera = useRef<HTMLInputElement>(null),
    pick = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!file) return;
    const newUrl = URL.createObjectURL(file);
    preview(newUrl);
    return () => URL.revokeObjectURL(newUrl);
  }, [file]);
  async function load(f?: File) {
    if (!f || busy || aligning) return;
    set(f);
    rotate(0);
    change([]);
    explain("");
    setErr("");
    enlarge(false);
    report("");
    identify("");
    if (f.type.startsWith("image/")) {
      align(true);
      try {
        const form = new FormData();
        form.set("file", await reduce(f));
        const res = await api(path + "/orientation", form);
        rotate(res.angle);
        report(
          res.certain
            ? res.angle
              ? "Đã tự xoay " + res.angle + "° theo chiều chữ."
              : "Ảnh đang đúng chiều."
            : "Chưa rõ chiều chữ. Hãy kiểm tra ảnh trước khi đọc.",
        );
      } catch {
        report("Chưa tự xoay được. Hãy kiểm tra chiều ảnh.");
      } finally {
        align(false);
      }
    }
  }
  function scan() {
    if (!file) return;
    change([]);
    explain("");
    setStage("Đang đối chiếu với mẫu…");
    run(async () => {
      const f = new FormData();
      f.set("file", await reduce(file));
      f.set("sheet", String(index));
      f.set("camera", String(fromCam));
      f.set("compare", String(compare));
      f.set("verify", String(verify));
      f.set("angle", String(angle));
      f.set("instruction", instruction);
      const result = await api(path + "/scan", f);
      explain(
        result.note ||
          (!result.cells.length
            ? "Chưa tìm thấy giá trị khớp với ô trống. Thử ảnh rõ hơn."
            : ""),
      );
      identify(result.event);
      const rows: Suggestion[] = [
        ...result.cells,
        ...(result.missing || []).map((key: string) => ({
          key,
          value: "",
          confidence: "low",
          missing: true,
          reason: "AI chưa đọc được. Điền tay nếu có số liệu.",
        })),
      ];
      change(
        rows
          .map((c) => ({
            ...c,
            prior: result.before?.[c.key] || "",
            selected:
              !result.before?.[c.key] &&
              c.confidence !== "low" &&
              !!c.value.trim(),
          }))
          .sort((a, b) => {
            const cell = (x: string) => Number(x.match(/\d+$/)?.[0] || 0);
            return cell(a.key) - cell(b.key) || a.key.localeCompare(b.key);
          }),
      );
    });
  }
  const count = list.filter((c) => c.selected && c.value.trim()).length;
  function update(i: number, patch: Partial<Suggestion>) {
    change(list.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  }
  return (
    <Modal title="Đọc và điền bằng AI" close={close} wide>
      <div className="split scan">
        <section className="stack">
          <div className="row wrap">
            <button
              disabled={busy || aligning}
              onClick={() => camera.current?.click()}
            >
              <Camera />
              Chụp ảnh
            </button>
            <button
              disabled={busy || aligning}
              onClick={() => pick.current?.click()}
            >
              <FileUp />
              Chọn tệp
            </button>
            <input
              ref={camera}
              hidden
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                if (e.target.files?.[0]) isCamera(e.target === camera.current);
                load(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <input
              ref={pick}
              hidden
              type="file"
              accept="image/*,.pdf,.xlsx,.docx"
              onChange={(e) => {
                if (e.target.files?.[0]) isCamera(e.target === camera.current);
                load(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
          {!file ? (
            <button
              className="drop big"
              disabled={aligning || busy}
              onClick={() => pick.current?.click()}
            >
              <ImagePlus size={38} />
              <b>Chọn ghi chép cần đọc</b>
              <small>Ảnh, PDF, Word hoặc Excel · tối đa 12 MB</small>
            </button>
          ) : file.type.startsWith("image/") ? (
            <>
              {aligning ? (
                <Busy text="Đang tìm chiều chữ…" />
              ) : (
                <small>{notice}</small>
              )}
              <div
                className={"photo " + (zoom ? "zoom" : "")}
                onClick={() => enlarge(!zoom)}
              >
                <Upright url={url} angle={angle} />
              </div>
              <div className="apart">
                <small>Chạm ảnh để {zoom ? "thu nhỏ" : "phóng to"}</small>
                <button
                  onClick={() => {
                    rotate((angle + 90) % 360);
                    report("");
                    change([]);
                    explain("");
                  }}
                  disabled={busy || aligning}
                >
                  <RotateCw />
                  Xoay ảnh
                </button>
              </div>
            </>
          ) : (
            <div className="panel pad">
              <b>{file.name}</b>
              <a className="link" href={url} target="_blank" rel="noopener">
                Mở tệp đối chiếu
              </a>
            </div>
          )}
          <label>
            Gợi ý cho AI (nếu cần)
            <textarea
              rows={2}
              maxLength={400}
              value={instruction}
              onChange={(e) => ask(e.target.value)}
              placeholder="Ví dụ: Điền kết quả lần 2, bắt đầu từ hàng 9."
            />
          </label>
          <label className="row">
            <input
              type="checkbox"
              checked={verify}
              onChange={(e) => {
                toggle(e.target.checked);
                change([]);
              }}
            />
            Đọc hai lần để so sánh (2 lượt Gemini)
          </label>
          <label className="row">
            <input
              type="checkbox"
              checked={compare}
              disabled={busy}
              onChange={(e) => {
                compareAll(e.target.checked);
                change([]);
              }}
            />
            Đối chiếu cả ô đã điền, giữ nguyên nếu chưa chọn sửa
          </label>
          <small>
            Ảnh được gửi đến máy chủ để xác định chiều chữ khi chọn. Khi bấm
            đọc, app gửi tệp nguồn và thông tin các ô mẫu tới Gemini. Hệ thống
            ghi tài khoản, thời điểm và kết quả lượt đọc. Quản trị viên xem được
            bản ảnh đối chiếu, đề xuất và các ô đã lưu.
          </small>
          <button
            disabled={busy || aligning || !file}
            className="primary"
            onClick={scan}
          >
            <ScanLine />
            {list.length ? "Đọc lại" : "Đọc bằng Gemini"}
          </button>
        </section>
        <section className="stack">
          <div>
            <b>Đề xuất cho {s.name}</b>
            <small>
              Ô vàng cần kiểm tra. Ô có dữ liệu cũ chỉ thay đổi khi bạn chọn
              hoặc sửa giá trị.
            </small>
          </div>
          {busy && <Busy text={stage} />}
          {!list.length && <Warn text={err} />}
          {note && <p className="tip">{note}</p>}
          {!list.length && !busy && !note && (
            <div className="empty">
              <ScanLine />
              <b>Chưa có kết quả</b>
              <small>Chụp thẳng trang, đủ sáng và rõ các tiêu đề cột.</small>
            </div>
          )}
          {!!list.length && (
            <>
              <div className="panel pad stack">
                <b>
                  {count} ô sẽ ghi ·{" "}
                  {
                    list.filter((x) => x.missing && !x.value.trim() && !x.prior)
                      .length
                  }{" "}
                  ô cần bổ sung
                </b>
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
                    onClick={() =>
                      change(
                        list.map((x) => ({
                          ...x,
                          selected: !x.prior && !!x.value.trim(),
                        })),
                      )
                    }
                  >
                    Chọn tất cả ô trống có kết quả
                  </button>
                  <button
                    onClick={() =>
                      change(list.map((x) => ({ ...x, selected: false })))
                    }
                  >
                    Bỏ chọn
                  </button>
                </div>
              </div>
              <div className="results stack">
                {list.map((c, i) => (
                  <div
                    key={c.key}
                    className={
                      "suggest " + (c.confidence !== "high" ? "uncertain" : "")
                    }
                  >
                    <label className="row">
                      <input
                        type="checkbox"
                        checked={c.selected}
                        onChange={(e) =>
                          update(i, { selected: e.target.checked })
                        }
                      />
                      {c.key} · {describe(s, c.key)}
                    </label>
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
                      value={c.value}
                      maxLength={2000}
                      onChange={(e) =>
                        update(i, { value: e.target.value, selected: true })
                      }
                    />
                    {c.confidence !== "high" && (
                      <small>Cần kiểm tra · {c.reason || "Chưa đọc rõ"}</small>
                    )}
                  </div>
                ))}
              </div>
              {confirming && <div className="tip">{confirming}</div>}
              <Warn text={err} />
              <button
                className="primary"
                disabled={busy || !count}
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
                    (skipped ||
                      overwrite ||
                      list.some((c) => c.selected && c.confidence !== "high"))
                  ) {
                    confirmSave(
                      "Ghi " +
                        count +
                        " ô, trong đó thay " +
                        overwrite +
                        " ô cũ. Còn " +
                        skipped +
                        " ô trong danh sách chưa điền. Bạn đã đối chiếu các ô màu vàng với ảnh?",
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
                    );
                    close();
                  });
                }}
              >
                <Check />
                {confirming ? "Đã kiểm tra · Lưu" : "Xác nhận điền"} {count} ô
              </button>
            </>
          )}
        </section>
      </div>
    </Modal>
  );
}

function Upright({ url, angle }: { url: string; angle: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const image = new Image();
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
    };
  }, [url, angle]);
  return <canvas role="img" aria-label="Ảnh đối chiếu" ref={ref} />;
}
