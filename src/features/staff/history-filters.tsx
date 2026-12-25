import { useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { labels, completed, purposes } from "@/domain/visits";
import { StaffDialog } from "./staff-dialog";

export type VisitFilters = { from: string; to: string; outcome: string; purpose: string };
export const defaultFilters = (today: string): VisitFilters => ({
  from: today,
  to: today,
  outcome: "",
  purpose: "",
});

// The property date is already localized. Do calendar arithmetic without applying the device zone.
function daysBefore(today: string, count: number) {
  const date = new Date(today + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() - count);
  return date.toISOString().slice(0, 10);
}

function FilterDialog({
  filters,
  today,
  apply,
  close,
}: {
  filters: VisitFilters;
  today: string;
  apply: (next: VisitFilters) => void;
  close: () => void;
}) {
  const [draft, setDraft] = useState(filters);
  const invalid = draft.from > draft.to && !!draft.to;
  return (
    <StaffDialog title="Filter visits" close={close}>
      <form
        className="history-filters stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (invalid) return;
          apply(draft);
          close();
        }}
      >
        <div className="date-pair">
          <label>
            From
            <input
              type="date"
              required
              value={draft.from}
              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
            />
          </label>
          <label>
            Through
            <input
              type="date"
              required
              value={draft.to}
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
            />
          </label>
        </div>
        {invalid && (
          <p className="error" role="alert">
            Choose an end date on or after the start date.
          </p>
        )}
        <label>
          Outcome
          <select
            value={draft.outcome}
            onChange={(e) => setDraft({ ...draft, outcome: e.target.value })}
          >
            <option value="">All outcomes</option>
            {completed.map((s) => (
              <option key={s} value={s}>
                {labels[s]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Purpose
          <select
            value={draft.purpose}
            onChange={(e) => setDraft({ ...draft, purpose: e.target.value })}
          >
            <option value="">All purposes</option>
            {purposes.map((p) => (
              <option key={p} value={p}>
                {p[0].toUpperCase() + p.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <div className="actions">
          <button
            type="button"
            className="secondary"
            onClick={() => setDraft(defaultFilters(today))}
          >
            Reset
          </button>
          <button disabled={invalid}>Apply filters</button>
        </div>
      </form>
    </StaffDialog>
  );
}

export function HistoryFilters({
  today,
  filters,
  apply,
  search,
  onSearch,
  submit,
}: {
  today: string;
  filters: VisitFilters;
  apply: (next: VisitFilters) => void;
  search: string;
  onSearch: (value: string) => void;
  submit: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const yesterday = daysBefore(today, 1);
  const ranges = [
    { name: "Today", from: today, to: today },
    { name: "Yesterday", from: yesterday, to: yesterday },
    { name: "Last 7 days", from: daysBefore(today, 6), to: today },
  ];
  const matches = ({ from, to }: Pick<VisitFilters, "from" | "to">) =>
    from === filters.from && to === filters.to;
  const outcome = completed.find((s) => s === filters.outcome);
  const active = [
    ...(!ranges.some(matches)
      ? [{ name: filters.from + " – " + filters.to, reset: { from: today, to: today } }]
      : []),
    ...(outcome ? [{ name: labels[outcome], reset: { outcome: "" } }] : []),
    ...(filters.purpose
      ? [
          {
            name: filters.purpose[0].toUpperCase() + filters.purpose.slice(1),
            reset: { purpose: "" },
          },
        ]
      : []),
  ];
  return (
    <div className="history-tools">
      <form
        role="search"
        className="visit-search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          enterKeyHint="search"
          aria-label="Search"
          placeholder="Search visits"
          title="Search by name, company, vehicle or reference"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
      </form>
      <button
        className="secondary open-filters"
        aria-haspopup="dialog"
        onClick={() => setEditing(true)}
      >
        <SlidersHorizontal size={18} aria-hidden="true" />
        Filters
      </button>
      <div className="history-ranges" role="group" aria-label="Arrival date">
        {ranges.map(({ name, from, to }) => (
          <button
            key={name}
            type="button"
            aria-pressed={matches({ from, to })}
            onClick={() => apply({ ...filters, from, to })}
          >
            {name}
          </button>
        ))}
      </div>
      {!!active.length && (
        <div className="actions applied-filters">
          {active.map(({ name, reset }) => (
            <button
              key={name}
              className="secondary"
              aria-label={"Remove " + name}
              onClick={() => apply({ ...filters, ...reset })}
            >
              {name}
              <X size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      {editing && (
        <FilterDialog
          filters={filters}
          today={today}
          close={() => setEditing(false)}
          apply={apply}
        />
      )}
    </div>
  );
}
