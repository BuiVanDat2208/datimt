import { api } from "./shared";
export type Alarm = { id: string; due: number };
export function supportsAlarms() {
  const w = window as any;
  return !!(
    w.DatIMTNative?.reminders || w.webkit?.messageHandlers?.IMTReminders
  );
}
export function syncAlarms(rows: Alarm[], ask = false) {
  const w = window as any;
  const body = { rows, ask };
  try {
    if (w.DatIMTNative?.reminders)
      w.DatIMTNative.reminders(JSON.stringify(body));
    else w.webkit?.messageHandlers?.IMTReminders?.postMessage(body);
  } catch {
    if (ask) alert("Chưa thể hẹn giờ trên thiết bị này.");
  }
}
let version = 0;
export function clearAlarms() {
  version++;
  syncAlarms([]);
}
export async function refreshAlarms(ask = false) {
  const v = ++version;
  const rows: Alarm[] = await api("ops/reminders");
  if (v === version) {
    syncAlarms(rows, ask);
    window.dispatchEvent(new CustomEvent("imt-due", { detail: rows }));
  }
  return rows;
}
export function calendar(r: Alarm) {
  const format = (n: number) =>
    new Date(n)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//IMT//Management//VI",
    "BEGIN:VEVENT",
    "UID:" + r.id + "@imt",
    "DTSTAMP:" + format(Date.now()),
    "DTSTART:" + format(r.due),
    "DTEND:" + format(r.due + 900000),
    "SUMMARY:IMT • Hạn trả đồ kho",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Kiểm tra phiếu mượn trong IMT Management",
    "TRIGGER:-PT15M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([body], { type: "text/calendar;charset=utf-8" }),
  );
  a.download = "IMT-han-tra.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
