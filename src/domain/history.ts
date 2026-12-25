import { labels, minutes, type Visit } from "./visits";
export type HistoryResult = { property: string; timezone: string; total: number; rows: Visit[] };
const formatters = new Map<string, Intl.DateTimeFormat>();
export function timestamp(value: string | null, timezone: string) {
  if (!value) return "";
  let formatter = formatters.get(timezone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      timeZoneName: "longOffset",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(timezone, formatter);
  }
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date(value)).map((p) => [p.type, p.value]),
  );
  const offset = parts.timeZoneName.slice(3) || "+00:00";
  return (
    parts.year +
    "-" +
    parts.month +
    "-" +
    parts.day +
    "T" +
    parts.hour +
    ":" +
    parts.minute +
    ":" +
    parts.second +
    offset
  );
}
export function quote(value: string | number | null) {
  const s = String(value ?? "");
  return (
    '"' +
    (/^[\s\u0000-\u001f]*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(s) ? "'" : "") +
    s.replaceAll('"', '""') +
    '"'
  );
}
export function csv({ property, timezone, rows }: HistoryResult) {
  const header = [
    "Property",
    "Reference",
    "Name",
    "Company",
    "Vehicle",
    "Purpose",
    "Host or reference",
    "Source",
    "Outcome",
    "Requested",
    "Approved",
    "Entered",
    "Closed",
    "Exited",
    "Approver",
    "Entry staff",
    "Exit staff",
    "Time zone",
    "Wait minutes",
    "On site minutes",
  ];
  const data = rows.map((v) => [
    property,
    v.reference,
    v.name,
    v.company,
    v.vehicle,
    v.purpose,
    v.reason,
    v.source,
    labels[v.status],
    ...[v.requested_at, v.approved_at, v.entered_at, v.closed_at, v.exited_at].map((time) =>
      timestamp(time, timezone),
    ),
    v.approver,
    v.entry_staff,
    v.exit_staff,
    timezone,
    minutes(v.requested_at, v.entered_at),
    minutes(v.entered_at, v.exited_at),
  ]);
  return [header, ...data].map((row) => row.map(quote).join(",")).join("\r\n") + "\r\n";
}
