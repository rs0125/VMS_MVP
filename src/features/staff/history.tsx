"use client";
import { Loading } from "@/components/skeleton";
import { HistoryRows, ActivityRows } from "./list-skeletons";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { labels, minutes, type EventRow, type Visit } from "@/domain/visits";
import { timestamp, type HistoryResult } from "@/domain/history";
import { useResource } from "./use-resource";
import { api, explanation, request, RequestError } from "../api";
import { ChevronRight, Clock3, Download, History as HistoryIcon } from "lucide-react";
import { HistoryFilters, defaultFilters } from "./history-filters";
import { StaffDialog } from "./staff-dialog";
import { useStaff } from "./shell";
import "./history.css";
function Detail({ visit, zone, close }: { visit: Visit; zone: string; close: () => void }) {
  const [error, setError] = useState(""),
    [note, setNote] = useState(""),
    [saving, setSaving] = useState(false);
  const { data: events, loadError, reload } = useResource<EventRow[]>("events", { id: visit.id });
  return (
    <StaffDialog title="Visit details" close={close}>
      <article className="stack history-detail">
        <div className="stack detail-visitor">
          <h3>{visit.name}</h3>
          <small>
            Ref. {visit.reference} · {labels[visit.status]}
          </small>
        </div>
        <p>
          {[
            visit.company,
            visit.vehicle,
            visit.purpose[0].toUpperCase() + visit.purpose.slice(1),
            visit.reason,
            { gate: "Gate QR", staff: "Staff entry", pass: "Vendor pass" }[visit.source],
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <div className="actions durations">
          <b>
            Wait · {visit.entered_at ? minutes(visit.requested_at, visit.entered_at) + " min" : "—"}
          </b>
          <b>
            On site · {visit.exited_at ? minutes(visit.entered_at, visit.exited_at) + " min" : "—"}
          </b>
        </div>
        <div>
          <h3>Activity</h3>
          <small>{zone.replaceAll("_", " ")}</small>
        </div>
        {events
          ? events.map((e, i) => (
              <div className="event-row" key={i}>
                <strong>
                  <span>{e.action}</span> · {e.actor || "Visitor"}
                </strong>
                <small>{timestamp(e.created_at, zone).replace("T", " ").slice(0, 19)}</small>
                {e.instruction && <p>Instruction — {e.instruction}</p>}
                {e.note && <p>Staff note — {e.note}</p>}
              </div>
            ))
          : !loadError && (
              <Loading label="Loading activity…">
                <ActivityRows />
              </Loading>
            )}
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving || !note.trim()) return;
            setSaving(true);
            setError("");
            try {
              await api("correct", { id: visit.id, note: note.trim() });
              setNote("");
              reload();
            } catch (e) {
              setError(explanation(e));
            } finally {
              setSaving(false);
            }
          }}
        >
          <label>
            Correction note (staff only)
            <textarea
              required
              maxLength={500}
              disabled={saving}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <button disabled={saving || !note.trim()}>Append correction</button>
        </form>
        {(error || loadError) && (
          <p className="error" role="alert">
            {error || loadError}
            {loadError && (
              <button className="secondary" onClick={reload}>
                Retry
              </button>
            )}
          </p>
        )}
      </article>
    </StaffDialog>
  );
}
export function History() {
  const {
    staff: { workspace },
  } = useStaff();
  const [today] = useState(() =>
    timestamp(new Date().toISOString(), workspace.timezone).slice(0, 10),
  );
  const [filter, setFilter] = useState(() => ({ ...defaultFilters(today), search: "" }));
  const [search, setSearch] = useState("");
  const dirty = search !== filter.search;
  const arrival = new Intl.DateTimeFormat("en-US", {
    timeZone: workspace.timezone,
    month: "short",
    year:
      filter.from.slice(0, 4) !== today.slice(0, 4) || filter.to.slice(0, 4) !== today.slice(0, 4)
        ? "numeric"
        : undefined,
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const [page, setPage] = useState(1),
    [selected, setSelected] = useState<Visit>();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const {
    data: result,
    loadError,
    reload,
  } = useResource<HistoryResult>("history", { ...filter, page });
  function move(n: number) {
    setPage(n);
    setSelected(undefined);
    setError("");
  }
  function apply(next: typeof filter) {
    move(1);
    setFilter(next);
  }
  const updateSearch = useEffectEvent(() => apply({ ...filter, search }));
  // Keep export locked until the results correspond to the visible search.
  useEffect(() => {
    if (!dirty) return;
    const timeout = setTimeout(() => updateSearch(), 350);
    return () => clearTimeout(timeout);
  }, [dirty, search]);
  async function download() {
    if (dirty || !result) return;
    setBusy(true);
    setError("");
    try {
      const response = await request("export", { ...filter, expectedTotal: result.total });
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "visits-" + filter.from + ".csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      if (e instanceof RequestError && e.status === 409) {
        setPage(1);
        setSelected(undefined);
        reload();
      }
      setError(explanation(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-title history-heading" ref={top}>
        <h1>History</h1>
        <p title={workspace.timezone}>
          Completed visits · {workspace.timezone.split("/").at(-1)?.replaceAll("_", " ")} time
        </p>
      </div>
      <HistoryFilters
        today={today}
        filters={filter}
        search={search}
        onSearch={setSearch}
        apply={(next) => apply({ ...next, search })}
        submit={() => apply({ ...filter, search })}
      />
      {(error || loadError) && (
        <p className="error" role="alert">
          {error || loadError}
          {loadError && (
            <button className="secondary" onClick={reload}>
              Retry
            </button>
          )}
        </p>
      )}
      {result ? (
        <>
          <div className="row history-summary">
            <b role="status">
              {result.total} {result.total === 1 ? "visit" : "visits"}
            </b>
            <button
              className="secondary"
              aria-label={"Export " + result.total + " to CSV"}
              disabled={busy || dirty || !result.total}
              onClick={download}
            >
              <Download size={16} aria-hidden="true" />
              Export CSV
            </button>
          </div>
          {selected && (
            <Detail
              key={selected.id}
              visit={selected}
              zone={result.timezone}
              close={() => setSelected(undefined)}
            />
          )}
          {!result.rows.length ? (
            <div className="staff-empty card">
              <HistoryIcon size={28} aria-hidden="true" />
              <h2>No matching visits</h2>
              <p>Try another date range or search term.</p>
              {(filter.search ||
                filter.purpose ||
                filter.outcome ||
                filter.from !== today ||
                filter.to !== today) && (
                <button
                  className="secondary"
                  onClick={() => {
                    setSearch("");
                    apply({ ...defaultFilters(today), search: "" });
                  }}
                >
                  Clear all filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="history-list">
                <table>
                  <thead>
                    <tr>
                      <th>Visitor</th>
                      <th>Reference</th>
                      <th>Arrival</th>
                      <th>Purpose</th>
                      <th>Outcome</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((v) => (
                      <tr key={v.id}>
                        <td>
                          <button
                            className="quiet"
                            aria-haspopup="dialog"
                            disabled={dirty}
                            onClick={() => setSelected(v)}
                          >
                            {v.name}
                            <ChevronRight className="visit-arrow" size={19} aria-hidden="true" />
                          </button>
                        </td>
                        <td className="visit-ref">
                          <span className="history-extra">Ref. </span>
                          {v.reference}
                        </td>
                        <td className="visit-arrival">
                          <Clock3 size={15} aria-hidden="true" />
                          <time dateTime={v.requested_at}>
                            {arrival.format(new Date(v.requested_at))}
                          </time>
                        </td>
                        <td className="visit-purpose">
                          {v.company && <span className="history-extra">{v.company} · </span>}
                          {v.purpose[0].toUpperCase() + v.purpose.slice(1)}
                        </td>
                        <td className="visit-outcome">
                          <span className={"tag " + v.status}>{labels[v.status]}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {result.total > 20 && (
                <div className="row history-pages">
                  <button
                    className="secondary"
                    disabled={dirty || page <= 1}
                    onClick={() => {
                      move(page - 1);
                      top.current?.scrollIntoView();
                    }}
                  >
                    Previous
                  </button>
                  {page} of {Math.ceil(result.total / 20)}
                  <button
                    className="secondary"
                    disabled={dirty || page * 20 >= result.total}
                    onClick={() => {
                      move(page + 1);
                      top.current?.scrollIntoView();
                    }}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </>
      ) : (
        !error &&
        !loadError && (
          <Loading label="Loading history…">
            <HistoryRows />
          </Loading>
        )
      )}
    </>
  );
}
