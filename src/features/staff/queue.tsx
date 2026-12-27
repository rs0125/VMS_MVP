"use client";
import { Loading } from "@/components/skeleton";
import { QueueRows } from "./list-skeletons";
import { Check, Inbox } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  actionsFor,
  labels,
  minutes,
  overdue,
  transitions,
  type Action,
  type Visit,
} from "@/domain/visits";
import { api, explanation, RequestError } from "../api";
import { useRefresh } from "../use-refresh";
import { QueueTools, type QueueTab } from "./queue-tools";
import { useStaff } from "./shell";
import { Decision } from "./decision";
export function Queue() {
  const { staff, live } = useStaff();
  const [rows, setRows] = useState<Visit[]>(),
    [stale, setStale] = useState(false);
  const [updated, setUpdated] = useState<Date>(),
    [highlight, setHighlight] = useState<string[]>([]);
  const [filter, setFilter] = useState<QueueTab>("waiting"),
    [searchTab, setSearchTab] = useState<QueueTab>("all"),
    [q, setQ] = useState("");
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  const tab = q.trim() ? searchTab : filter;
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timeout);
  }, [notice]);
  const previous = useRef<Set<string> | null>(null);
  const read = useCallback(async (current: () => boolean) => {
    try {
      const visits = await api<Visit[]>("queue");
      if (!current()) return;
      setHighlight(
        visits.filter((v) => previous.current && !previous.current.has(v.id)).map((v) => v.id),
      );
      previous.current = new Set(visits.map((v) => v.id));
      setRows(visits);
      setUpdated(new Date());
      setStale(false);
    } catch (e) {
      if (!current()) return;
      if (e instanceof RequestError && [401, 403].includes(e.status)) setRows([]);
      setStale(true);
    }
  }, []);
  const { refresh: load, invalidate } = useRefresh(read);
  useEffect(() => {
    const update = () => void load(),
      offline = () => {
        invalidate();
        setStale(true);
      };
    update();
    const id = setInterval(update, live === false ? 4000 : 15000);
    window.addEventListener("queue-change", update);
    window.addEventListener("online", update);
    window.addEventListener("offline", offline);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", offline);
      window.removeEventListener("focus", update);
      window.removeEventListener("queue-change", update);
    };
  }, [load, invalidate, live]);
  const [pending, setPending] = useState<{ visit: Visit; action: Action }>();
  const changed =
    pending &&
    !rows?.some(
      (row) =>
        row.id === pending.visit.id &&
        row.version === pending.visit.version &&
        row.status === pending.visit.status,
    );
  async function change(instruction: string, note: string) {
    if (!pending || changed || stale || busy) return;
    const { visit: v, action: op } = pending;
    setPending(undefined);
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await api(op, { id: v.id, version: v.version, status: v.status, note, instruction });
      setNotice(v.name + " · " + labels[transitions[op].to]);
    } catch (e) {
      setError(explanation(e));
    } finally {
      invalidate();
      await load();
      setBusy(false);
    }
  }
  const match = (v: Visit) =>
    [v.name, v.company, v.vehicle, v.reference].some((s) =>
      s.toLowerCase().includes(q.trim().toLowerCase()),
    );
  const matches = rows?.filter(match);
  const shown = matches?.filter((v) => tab === "all" || v.status === tab);
  function done(ref: string, pass: boolean) {
    setError("");
    setNotice("Registered · " + ref);
    setFilter(pass ? "approved" : "waiting");
    setQ("");
    invalidate();
    void load();
  }
  return (
    <>
      <QueueTools
        live={live}
        stale={stale}
        updated={updated}
        registered={done}
        matches={matches}
        tab={tab}
        query={q}
        select={q.trim() ? setSearchTab : setFilter}
        search={(value) => {
          setQ(value);
          setSearchTab("all");
        }}
      />
      {pending && (
        <Decision
          {...pending}
          stale={stale || !!changed}
          close={() => setPending(undefined)}
          confirm={change}
        />
      )}
      {stale && (
        <p className="warning" role="alert">
          Disconnected. Data may be stale. Reconnect before recording entry or exit.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!error && !stale && notice && (
        <p className="queue-confirmation" role="status">
          <Check size={18} aria-hidden="true" /> {notice}
        </p>
      )}
      {!shown ? (
        stale ? (
          <p>Unable to load visits. Retry when connected.</p>
        ) : (
          <Loading label="Loading visits…">
            <QueueRows actions={actionsFor(tab === "all" ? "waiting" : tab, staff.role).length} />
          </Loading>
        )
      ) : !shown.length ? (
        <div className="staff-empty card queue-empty">
          <Inbox size={32} aria-hidden="true" />
          <p>
            {q.trim()
              ? "No matching visits."
              : tab === "on_site"
                ? "No one on site"
                : tab === "approved"
                  ? "No approved visits"
                  : "No visitors waiting"}
          </p>
        </div>
      ) : (
        shown.map((v) => (
          <article
            className={"card stack queue-visit " + (highlight.includes(v.id) ? "new" : "")}
            key={v.id}
          >
            <div className="row">
              <h2>
                {v.name} <small>Ref. {v.reference}</small>
              </h2>
              <span className={"tag " + v.status}>
                {labels[v.status]} · {minutes(v.requested_at, updated!.toISOString())} min since
                request
              </span>
            </div>
            {overdue(v, updated!.getTime()) && (
              <b className="warning">Review needed · On site for over 24 hours</b>
            )}
            <p>
              {[v.company, v.vehicle, v.purpose[0].toUpperCase() + v.purpose.slice(1), v.reason]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {v.instruction && <p className="notice">Visitor instructions · {v.instruction}</p>}
            <div className="actions">
              {actionsFor(v.status, staff.role).map((op) => (
                <button
                  key={op}
                  disabled={busy || stale}
                  className={["approve", "enter", "checkout"].includes(op) ? "" : "secondary"}
                  onClick={() => setPending({ visit: v, action: op })}
                >
                  {transitions[op].title}
                </button>
              ))}
            </div>
          </article>
        ))
      )}
    </>
  );
}
