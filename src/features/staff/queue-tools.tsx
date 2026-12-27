import { useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, Plus, ScanLine, Search, UserRoundPlus, X } from "lucide-react";
import { active, labels, type Visit } from "@/domain/visits";
import { ArrivalForm } from "../visits/arrival";
import { PassCheck } from "./pass-check";
import { StaffDialog } from "./staff-dialog";

export type QueueTab = (typeof active)[number] | "all";
type Panel = "choose" | "pass" | "manual";
const panelNames = { choose: "New arrival", pass: "Vendor pass", manual: "Manual arrival" };

function Arrivals({ registered }: { registered: (ref: string, pass: boolean) => void }) {
  const [panel, setPanel] = useState<Panel>();
  function done(ref: string) {
    registered(ref, panel === "pass");
    setPanel(undefined);
  }
  return (
    <>
      <button className="mobile-arrival" onClick={() => setPanel("choose")} aria-haspopup="dialog">
        <Plus aria-hidden="true" size={18} /> Arrival
      </button>
      <div className="actions desktop-arrivals">
        <button className="secondary" onClick={() => setPanel("pass")} aria-haspopup="dialog">
          <ScanLine aria-hidden="true" size={18} /> Check vendor pass
        </button>
        <button onClick={() => setPanel("manual")} aria-haspopup="dialog">
          <Plus aria-hidden="true" size={18} /> Manual arrival
        </button>
      </div>
      {panel && (
        <StaffDialog key={panel} title={panelNames[panel]} close={() => setPanel(undefined)}>
          {panel === "choose" ? (
            <div className="arrival-options stack">
              <button className="secondary" onClick={() => setPanel("manual")}>
                <UserRoundPlus aria-hidden="true" size={21} /> Manual arrival{" "}
                <ChevronRight aria-hidden="true" size={18} />
              </button>
              <button className="secondary" onClick={() => setPanel("pass")}>
                <ScanLine aria-hidden="true" size={21} /> Check vendor pass{" "}
                <ChevronRight aria-hidden="true" size={18} />
              </button>
            </div>
          ) : panel === "manual" ? (
            <ArrivalForm done={done} />
          ) : (
            <PassCheck done={done} />
          )}
        </StaffDialog>
      )}
    </>
  );
}

type Props = {
  live?: boolean;
  stale: boolean;
  updated?: Date;
  registered: (ref: string, pass: boolean) => void;
  matches?: Visit[];
  query: string;
  search: (value: string) => void;
  tab: QueueTab;
  select: (tab: QueueTab) => void;
};
export function QueueTools({
  live,
  stale,
  updated,
  registered,
  matches,
  query,
  search,
  tab,
  select,
}: Props) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  function close() {
    search("");
    setOpen(false);
    trigger.current?.focus();
  }
  return (
    <>
      <div className="row queue-title">
        <h1 aria-describedby="queue-connection">Gate queue</h1>
        <button
          className="quiet search-toggle"
          ref={trigger}
          aria-label="Search visits"
          aria-expanded={open || !!query}
          aria-controls="queue-search"
          onClick={() => (open || query ? close() : setOpen(true))}
        >
          <Search size={21} aria-hidden="true" />
        </button>
        <Arrivals
          registered={(ref, pass) => {
            setOpen(false);
            registered(ref, pass);
          }}
        />
      </div>
      <small
        id="queue-connection"
        className={"live-row" + (live === false && !stale && updated ? " polling" : "")}
      >
        {stale
          ? "Disconnected"
          : live
            ? "Live updates"
            : live === false
              ? "Checking for updates every 4 seconds"
              : "Connecting…"}
        {updated && <span> · Last updated {updated.toLocaleTimeString()}</span>}
      </small>
      <div className="row queue-tools">
        <div id="queue-search" className={"visit-search" + (open || query ? " expanded" : "")}>
          <Search aria-hidden="true" size={17} />
          <input
            ref={input}
            type="search"
            className="search"
            placeholder="Search active visits"
            title="Search by name, company, vehicle or reference"
            aria-label="Search active visits"
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                close();
              }
            }}
          />
          <button className="quiet close-search" aria-label="Close search" onClick={close}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="queue-filters" role="group" aria-label="Filter active visits">
          {query.trim() && (
            <button aria-pressed={tab === "all"} onClick={() => select("all")}>
              All <span>{matches?.length ?? "–"}</span>
            </button>
          )}
          {active.map((s) => (
            <button key={s} aria-pressed={s === tab} onClick={() => select(s)}>
              {labels[s]} <span>{matches?.filter((v) => v.status === s).length ?? "–"}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
