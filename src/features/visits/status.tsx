"use client";
import { BadgeCheck, CircleCheck, Clock3, DoorOpen, CircleX, RefreshCw } from "lucide-react";
import { Loading, Skeleton, SkeletonTitle, TextLine } from "@/components/skeleton";
import { Brand } from "@/components/brand";
import "./visitor.css";
import { useEffect, useState, useCallback } from "react";
import { withReceiptLock } from "./receipt-lock";
import { Resubmit } from "./resubmit";
import { useRefresh } from "../use-refresh";
import { guidance, labels, type Receipt } from "@/domain/visits";
export function VisitorStatus() {
  const [visit, setVisit] = useState<Receipt | null>(),
    [last, setLast] = useState(""),
    [error, setError] = useState(false);
  const read = useCallback(async (current: () => boolean) => {
    if (document.hidden || !navigator.onLine) return;
    try {
      const response = await withReceiptLock("shared", () =>
        fetch("/visit/status", {
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        }),
      );
      if (!response.ok && response.status !== 410) throw Error();
      const data = response.status === 410 ? null : await response.json();
      if (!current()) return;
      setVisit(data);
      setLast(new Date().toLocaleTimeString());
      setError(false);
    } catch {
      if (current()) setError(true);
    }
  }, []);
  const { refresh, invalidate } = useRefresh(read);
  useEffect(() => {
    const update = () => void refresh();
    const offline = () => {
      invalidate();
      setError(true);
    };
    if (navigator.onLine) update();
    else offline();
    const interval = setInterval(update, 5000);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("online", update);
    window.addEventListener("offline", offline);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", offline);
    };
  }, [refresh, invalidate]);
  if (visit === undefined && !error)
    return (
      <main className="visitor stack">
        <Brand />
        <Loading label="Checking visit…">
          <section className="receipt card stack">
            <TextLine width={119} thickness={16} />
            <Skeleton className="circle" width={48} height={48} />
            <SkeletonTitle width="calc(3.38 * var(--text-page))" />
            <TextLine width={220} height={25} />
            <div className="reference">
              <TextLine width={112} height={20} />
            </div>
          </section>
          <TextLine width={225} height={23} />
          <div className="row">
            <TextLine width="48%" height={20} thickness={12} />
            <Skeleton width="40%" height={44} />
          </div>
        </Loading>
      </main>
    );
  const Icon =
    error || !visit
      ? RefreshCw
      : {
          waiting: Clock3,
          approved: BadgeCheck,
          on_site: DoorOpen,
          checked_out: CircleCheck,
          declined: CircleX,
          cancelled: CircleX,
        }[visit.status];
  return (
    <main className="visitor stack">
      <Brand />
      {error && (
        <p className="warning" role="alert">
          Status may be outdated. Wait for the guard and reconnect.
        </p>
      )}
      <section className="receipt card stack" aria-live="polite">
        {visit && <strong>{visit.property}</strong>}
        <Icon size={48} strokeWidth={1.55} aria-hidden="true" />
        <h1>
          {error
            ? "Checking status"
            : !visit
              ? "No active receipt"
              : visit.withdrawn
                ? "Approval withdrawn"
                : labels[visit.status]}
        </h1>
        {!error && visit?.instruction && <strong className="notice">{visit.instruction}</strong>}
        {!error &&
          visit &&
          (visit.status === "declined" && visit.withdrawn ? (
            <Resubmit key={visit.reference} reference={visit.reference} refresh={refresh} />
          ) : (
            <p>{guidance[visit.status]}</p>
          ))}
        {!error && visit === null && <p>Please speak to gate staff.</p>}
        {visit && <small className="reference">Ref. {visit.reference}</small>}
      </section>
      {visit && ["waiting", "approved", "on_site"].includes(visit.status) && (
        <p>Keep this page open for updates.</p>
      )}
      <div className="row">
        <small>{last && "Last refresh " + last}</small>
        <button className="secondary" onClick={refresh}>
          <RefreshCw aria-hidden="true" size={16} />
          Refresh
        </button>
      </div>
    </main>
  );
}
