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
};
type Props = {
  path: string;
  index: number;
  s: Sheet;
  close: () => void;
  save: (values: Record<string, string>) => Promise<void>;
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
  const camera = useRef<HTMLInputElement>(null),
    pick = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!file) return;
    const newUrl = URL.createObjectURL(file);
    preview(newUrl);
    return () => URL.revokeObjectURL(newUrl);
  }, [file]);
  function load(f?: File) {
    if (!f || busy) return;
    set(f);
    rotate(0);
    change([]);
    explain("");
    setErr("");
    enlarge(false);
  }
  function scan() {
    if (!file) return;
    setStage("Đang đối chiếu với mẫu…");
    run(async () => {
      const f = new FormData();
      f.set("file", await reduce(file));
      f.set("sheet", String(index));
      f.set("camera", String(fromCam));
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
      change(
        result.cells.map((c: Suggestion) => ({
          ...c,
          selected: c.confidence === "high",
        })),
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
            <button disabled={busy} onClick={() => camera.current?.click()}>
              <Camera />
              Chụp ảnh
            </button>
            <button disabled={busy} onClick={() => pick.current?.click()}>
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
            <button className="drop big" onClick={() => pick.current?.click()}>
              <ImagePlus size={38} />
              <b>Chọn ghi chép cần đọc</b>
              <small>Ảnh, PDF, Word hoặc Excel · tối đa 12 MB</small>
            </button>
          ) : file.type.startsWith("image/") ? (
            <>
              <div
                className={"photo " + (zoom ? "zoom" : "")}
                onClick={() => enlarge(!zoom)}
              >
                <img
                  src={url}
                  alt="Ảnh đối chiếu"
                  style={{ transform: "rotate(" + angle + "deg)" }}
                />
              </div>
              <div className="apart">
                <small>Chạm ảnh để {zoom ? "thu nhỏ" : "phóng to"}</small>
                <button
                  onClick={() => rotate((angle + 90) % 360)}
                  disabled={busy}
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
              onChange={(e) => toggle(e.target.checked)}
            />
            Đọc hai lần để so sánh (2 lượt Gemini)
          </label>
          <small>
            Khi bấm đọc, app gửi tệp nguồn và thông tin các ô mẫu tới Gemini. Hệ
            thống ghi tài khoản, thời điểm và kết quả lượt đọc. Ảnh nguồn không
            lưu trong cơ sở dữ liệu.
          </small>
          <button disabled={busy || !file} className="primary" onClick={scan}>
            <ScanLine />
            {list.length ? "Đọc lại" : "Đọc bằng Gemini"}
          </button>
        </section>
        <section className="stack">
          <div>
            <b>Đề xuất cho {s.name}</b>
            <small>
              Kiểm tra từng ô trước khi lưu. Ô chưa chắc chắn cần được chọn thủ
              công.
            </small>
          </div>
          {busy && <Busy text={stage} />}
          <Warn text={err} />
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
                    <input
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
              <button
                className="primary"
                disabled={busy || !count}
                onClick={() => {
                  setStage("Đang lưu…");
                  run(async () => {
                    await save(
                      Object.fromEntries(
                        list
                          .filter((c) => c.selected && c.value.trim())
                          .map((c) => [c.key, c.value]),
                      ),
                    );
                    close();
                  });
                }}
              >
                <Check />
                Xác nhận điền {count} ô
              </button>
            </>
          )}
        </section>
      </div>
    </Modal>
  );
}
