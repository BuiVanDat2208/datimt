import { useEffect, useState } from "react";
import { Brand } from "./shared";
import { WifiOff, RefreshCw } from "lucide-react";

export function Connecting({
  error,
  retry,
}: {
  error: string;
  retry: () => void;
}) {
  const [slow, wait] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const status = () => setOffline(!navigator.onLine);
    window.addEventListener("offline", status);
    window.addEventListener("online", status);
    wait(false);
    const t = setTimeout(() => wait(true), 4000);
    return () => {
      clearTimeout(t);
      window.removeEventListener("offline", status);
      window.removeEventListener("online", status);
    };
  }, [error]);
  return (
    <div className="connecting">
      <div role="status" aria-live="polite">
        <Brand />
        {!error && !offline && <div className="connecting-progress" />}
        {offline && <WifiOff size={24} />}
        <h2>
          {offline
            ? "Đang chờ kết nối mạng"
            : error
              ? "Chưa kết nối được"
              : slow
                ? "Đang khởi động máy chủ"
                : "Đang kết nối…"}
        </h2>
        {offline ? (
          <p>Ứng dụng sẽ tự kết nối lại khi có mạng.</p>
        ) : error ? (
          <p>{error}</p>
        ) : slow ? (
          <p>
            Lần mở sau một thời gian nghỉ có thể lâu hơn. Bạn cứ giữ màn hình
            này.
          </p>
        ) : null}
        {error && !offline && (
          <button className="primary" onClick={retry}>
            <RefreshCw />
            Thử lại
          </button>
        )}
      </div>
    </div>
  );
}
