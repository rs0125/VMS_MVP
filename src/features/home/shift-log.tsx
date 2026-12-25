import { useState } from "react";
import {
  Download,
  ChevronDown,
  Clock3,
  CircleCheck,
  DoorOpen,
  CircleX,
  BadgeCheck,
} from "lucide-react";
import { columns, otherVisits, sampleCsv } from "./sample";

const statusIcons = {
  Waiting: Clock3,
  Approved: BadgeCheck,
  "On site": DoorOpen,
  "Checked out": CircleCheck,
  Declined: CircleX,
  Withdrawn: CircleX,
};

const filters = ["All visits", "Waiting", "On site"];

export function ShiftLog({ sample, withdrawals }: { sample?: string[]; withdrawals: string[][] }) {
  const [filter, setFilter] = useState(filters[0]);
  const rows = [
    otherVisits[0],
    otherVisits[1],
    ...withdrawals,
    ...(sample ? [sample] : []),
    otherVisits[2],
  ];
  const visible = rows.filter((row) => filter === filters[0] || row[6] === filter);
  function download() {
    const url = URL.createObjectURL(
      new Blob([sampleCsv(rows)], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "sample-shift-log.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section id="log" className="log-section">
      <div className="wrap home-block shift-log">
        <div className="log-copy">
          <h2>Know who’s still on site.</h2>
          <p>
            Hand over the next shift with a record of every arrival, approval and departure. Open a
            visit to see its timeline.
          </p>
          <button className="secondary" onClick={download}>
            <Download size={17} aria-hidden="true" />
            Export sample CSV
          </button>
        </div>
        <div className="log-list" role="region" aria-label="Sample shift log">
          <h3>Sample shift log</h3>
          <div className="log-filters" role="group" aria-label="Filter visits">
            {filters.map((name) => (
              <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>
                <span>{name}</span>
                <span className="log-count">
                  {name === filters[0] ? rows.length : rows.filter((row) => row[6] === name).length}
                </span>
              </button>
            ))}
          </div>
          {visible.map((row) => {
            const [name, purpose, requested, , , , status] = row;
            const Icon = statusIcons[status as keyof typeof statusIcons];
            const initials = name
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0])
              .join("")
              .toUpperCase();
            return (
              <details
                key={
                  row === sample
                    ? "sample-" + status
                    : status === "Withdrawn"
                      ? "revoked-" + withdrawals.indexOf(row)
                      : name
                }
                open={row === sample}
              >
                <summary>
                  <span className="initials" aria-hidden="true">
                    {initials}
                  </span>
                  <span className="log-name">{name}</span>
                  <small className="log-meta">
                    {purpose} · <span>{requested}</span>
                  </small>
                  <span className="log-status">
                    <Icon size={16} aria-hidden="true" />
                    {status}
                  </span>
                  <ChevronDown size={17} strokeWidth={1.6} aria-hidden="true" />
                </summary>
                <dl>
                  {columns.slice(2, 6).map((label, index) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{row[index + 2] || "—"}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            );
          })}
        </div>
      </div>
    </section>
  );
}
