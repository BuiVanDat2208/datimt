import { useState } from "react";
import { Sparkles, Trash2, Save } from "lucide-react";
import { api, Sheet, Modal, Warn, Busy, useJob } from "./shared";
type Box = { key?: string; label: string; rect: number[] };
type Props = {
  path: string;
  s: Sheet;
  index: number;
  rev: number;
  close: () => void;
  refresh: () => Promise<void>;
};
export const pos = ([x, y, w, h]: number[]) => ({
  left: x / 10 + "%",
  top: y / 10 + "%",
  width: w / 10 + "%",
  height: h / 10 + "%",
});
export function Positions({ path, s, index, rev, close, refresh }: Props) {
  const [boxes, set] = useState<Box[]>(
      s.fields.map((k) => ({ key: k, label: s.hints[k], rect: s.boxes[k] })),
    ),
    [i, pick] = useState(0);
  const { busy, err, run } = useJob();
  const box = boxes[i];
  const patch = (p: Partial<Box>) =>
    set(boxes.map((v, j) => (j === i ? { ...v, ...p } : v)));
  return (
    <Modal title={"Đặt ô điền · " + s.name} close={close} wide>
      <div className="split pdfset">
        <div
          className="pdf"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const x = Math.round(((e.clientX - r.left) * 1000) / r.width),
              y = Math.round(((e.clientY - r.top) * 1000) / r.height);
            pick(boxes.length);
            set([
              ...boxes,
              {
                label: "Trường " + (boxes.length + 1),
                rect: [
                  Math.min(920, x),
                  Math.max(0, Math.min(974, y - 13)),
                  Math.max(80, Math.min(220, 995 - x)),
                  26,
                ],
              },
            ]);
          }}
        >
          <img src={"/api/" + path + "/page/" + index} alt={"Mẫu " + s.name} />
          {boxes.map((b, j) => (
            <button
              key={j}
              title={b.label}
              onClick={(e) => {
                e.stopPropagation();
                pick(j);
              }}
              style={pos(b.rect)}
              className={i === j ? "chosen" : ""}
            >
              {j + 1}
            </button>
          ))}
        </div>
        <div className="stack">
          <p>
            Chạm vào khoảng trống để thêm ô. Chạm ô đã có để đổi tên hoặc điều
            chỉnh kích thước. Các số đo tính theo phần nghìn trang.
          </p>
          {!boxes.length && (
            <>
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const list = await api(path + "/detect/" + index, {});
                    if (!list.length)
                      throw Error(
                        "Chưa tìm thấy ô. Hãy chạm trên mẫu để đặt thủ công.",
                      );
                    set(list);
                    pick(0);
                  })
                }
              >
                <Sparkles />
                Tìm ô bằng Gemini
              </button>
              <small>
                Thao tác này gửi ảnh trang mẫu cho Gemini. Kiểm tra lại vị trí
                trước khi lưu.
              </small>
            </>
          )}
          {box && (
            <>
              <label>
                Chọn ô
                <select value={i} onChange={(e) => pick(+e.target.value)}>
                  {boxes.map((b, j) => (
                    <option key={j} value={j}>
                      {j + 1} · {b.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tên trường cho AI
                <input
                  value={box.label}
                  onChange={(e) => patch({ label: e.target.value })}
                  maxLength={100}
                />
              </label>
              <div className="options">
                {["Từ trái", "Từ trên", "Chiều rộng", "Chiều cao"].map(
                  (label, n) => (
                    <label key={n}>
                      {label}
                      <input
                        type="number"
                        min="0"
                        max="1000"
                        value={box.rect[n]}
                        onChange={(e) =>
                          patch({
                            rect: box.rect.map((v, k) =>
                              k === n ? +e.target.value : v,
                            ),
                          })
                        }
                      />
                    </label>
                  ),
                )}
              </div>
              <button
                onClick={() => {
                  set(boxes.filter((_, j) => j !== i));
                  pick(0);
                }}
              >
                <Trash2 />
                Bỏ ô này
              </button>
            </>
          )}
          <Warn text={err} />
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api(path + "/positions", { sheet: index, rev, boxes });
                await refresh();
                close();
              })
            }
          >
            {busy ? (
              <Busy />
            ) : (
              <>
                <Save />
                Lưu {boxes.length} vị trí
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
