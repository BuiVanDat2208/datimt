import { useEffect, useState } from "react";
import { BellRing, Volume2, VolumeX } from "lucide-react";
import { Alarm, supportsAlarms } from "./reminders";

const day = 86400000;
const pattern = [650, 140, 620, 180, 540, 180, 650, 140, 620, 160, 520];
let sound: HTMLAudioElement | undefined;
const heard = new Map<string, number>();

export function stopReturnSound() {
  if (!sound) return;
  sound.pause();
  sound = undefined;
  navigator.vibrate?.(0);
  window.dispatchEvent(new Event("imt-sound-end"));
}

export async function playReturnSound() {
  stopReturnSound();
  const track = new Audio("/imt_return.wav");
  sound = track;
  const stop = () => {
    if (track === sound) stopReturnSound();
  };
  track.onended = stop;
  track.onerror = stop;
  try {
    navigator.vibrate?.(pattern);
    await track.play();
    return sound === track;
  } catch {
    stop();
    return false;
  }
}

function claim(key: string, period: number) {
  // Remember only a local deadline occurrence, never loan contents.
  if (heard.get(key) === period) return false;
  heard.set(key, period);
  try {
    if (localStorage.getItem(key) === String(period)) return false;
    localStorage.setItem(key, String(period));
  } catch {}
  return true;
}

export function ReturnAlarm({ user, rows, open }: {
  user: string;
  rows: Alarm[];
  open: () => void;
}) {
  const [now, tick] = useState(Date.now);
  const [playing, setPlaying] = useState(false);
  const native = supportsAlarms();
  const late = rows.filter((r) => r.due <= now);
  async function play() {
    setPlaying(await playReturnSound());
  }
  useEffect(() => {
    const end = () => setPlaying(false);
    window.addEventListener("imt-sound-end", end);
    return () => {
      window.removeEventListener("imt-sound-end", end);
      stopReturnSound();
    };
  }, [user]);

  useEffect(() => {
    let timer = 0;
    const check = () => {
      clearTimeout(timer);
      const time = Date.now();
      tick(time);
      if (native || document.hidden || !rows.length) {
        stopReturnSound();
        return;
      }
      let ring = false;
      let next = time + day;
      let overdue = false;
      for (const { id, due } of rows) {
        if (due > time) {
          next = Math.min(next, due);
          continue;
        }
        overdue = true;
        const occurrence = due + Math.floor((time - due) / day) * day;
        if (claim("imt.return." + user + "." + id, occurrence)) ring = true;
        next = Math.min(next, occurrence + day);
      }
      if (!overdue) stopReturnSound();
      if (ring) void play();
      timer = window.setTimeout(check, Math.max(100, next - time));
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [user, rows, native]);

  if (!late.length) return null;
  return (
    <div className="return391" role="status">
      <button className="alarm37" onClick={() => { stopReturnSound(); open(); }}>
        <BellRing />
        {late.length} phiếu quá hạn · Trả đồ về kho
      </button>
      {!native && (
        <button onClick={playing ? stopReturnSound : play}>
          {playing ? <VolumeX /> : <Volume2 />}
          {playing ? "Tắt lượt này" : "Nghe lời nhắc"}
        </button>
      )}
    </div>
  );
}
