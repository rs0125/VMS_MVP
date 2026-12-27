"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  QrCode,
  Send,
  DoorOpen,
  ArrowRight,
  RotateCcw,
  Pencil,
  Check,
  Building2,
  Truck,
  UserRoundCheck,
  ShieldCheck,
  ClipboardList,
} from "lucide-react";
import { arrival, required, purposes, type Arrival } from "@/domain/visits";
import { defaults, stages, sampleRecord, type Outcome } from "./sample";
import { ShiftLog } from "./shift-log";
import { DriverPreview, SampleSign } from "./visit-preview";
import { VisitSteps } from "./visit-steps";

const roles = [
  { icon: Building2, label: "Property owner" },
  { icon: Truck, label: "Driver" },
  { icon: UserRoundCheck, label: "Manager" },
  { icon: ShieldCheck, label: "Guard" },
  { icon: ShieldCheck, label: "Guard" },
  { icon: ClipboardList, label: "Visit history" },
];
const titles = [
  "Post a QR sign",
  "Check in at the gate",
  "Review the request",
  "Confirm entry",
  "Confirm departure",
  "Completed visit",
];

export default function Demo() {
  const [step, setStep] = useState(0);
  const [property, setProperty] = useState(defaults.property);
  const [directions, setDirections] = useState(defaults.directions);
  const [visitor, setVisitor] = useState<Arrival>(defaults.visitor);
  const [note, setNote] = useState(defaults.note);
  const [outcome, setOutcome] = useState<Outcome>("checked_out");
  const [error, setError] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [edit, setEdit] = useState(false);
  const [withdrawals, setWithdrawals] = useState<string[][]>([]);
  const [logRevision, setLogRevision] = useState(0);
  const { icon: RoleIcon, label: role } = roles[step];
  const rules = required(visitor.purpose);
  const { status, row, withdrawn, events } = sampleRecord(step, visitor, outcome);
  const title =
    step === 5 && status === "declined"
      ? withdrawn
        ? "Approval withdrawn"
        : "Request declined"
      : titles[step];

  useEffect(() => {
    // A scan opens only this sample. No visitor identifiers travel in the QR.
    const scan = () => {
      if (location.hash === "#driver-check-in") {
        setProperty((current) => current.trim() || defaults.property);
        setOutcome("checked_out");
        setStep(1);
        setError("");
        panel.current?.scrollIntoView({ block: "start" });
      }
    };
    scan();
    window.addEventListener("hashchange", scan);
    return () => window.removeEventListener("hashchange", scan);
  }, []);

  // Focus the new step before it can receive input. A later animation frame
  // can steal focus after the visitor has already selected a field.
  const previousStep = useRef(step);
  useLayoutEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    if (panel.current && panel.current.getBoundingClientRect().top < 0)
      panel.current.scrollIntoView({ block: "start" });
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  function go(next: number, result: Outcome = "checked_out") {
    setError("");
    if (next > 0 && !property.trim()) {
      setEdit(true);
      setError("Enter a property name for the sample sign.");
      return setStep(0);
    }
    if (next > 1) {
      const parsed = arrival.safeParse(visitor);
      if (!parsed.success) {
        setError(parsed.error.issues[0].message);
        return setStep(1);
      }
      setVisitor(parsed.data);
    }
    setEdit(false);
    setOutcome(result);
    setStep(next);
  }
  function reset() {
    setProperty(defaults.property);
    setDirections(defaults.directions);
    setVisitor(defaults.visitor);
    setNote(defaults.note);
    setWithdrawals([]);
    go(0);
  }
  const fields = [
    { key: "company", label: "Company", max: 100, needed: rules.company },
    { key: "vehicle", label: "Plate or truck number", max: 30, needed: rules.vehicle },
    { key: "reason", label: "Host, reference or reason", max: 120, needed: rules.reason },
  ] as const;
  const primary = [
    "Continue to check-in",
    "Request entry",
    visitor.purpose === "delivery" ? "Approve delivery" : "Approve request",
    "Record entry",
    "Check out",
  ];
  return (
    <>
      <section id="how" className="walkthrough" aria-labelledby="sample-title">
        <div className="wrap home-block" id="sample">
          <div className="walk-heading">
            <h2 id="sample-title">From arrival to checkout.</h2>
            <div className="walk-progress">
              <span aria-live="polite">
                Sample visit · Step {step + 1} of {stages.length}
              </span>
              <button className="quiet" onClick={reset}>
                <RotateCcw size={15} aria-hidden="true" />
                Reset
              </button>
            </div>
          </div>
          <div className="stage-track" ref={panel}>
            <VisitSteps
              current={step}
              outcome={outcome}
              onSelect={(index) => go(index, index === 5 ? outcome : "checked_out")}
            />
            <div className="stage-body">
              <div className="scene">
                {step === 0 ? (
                  <SampleSign property={property.trim() || "Property name"} open={() => go(1)} />
                ) : (
                  <DriverPreview
                    property={property.trim()}
                    status={status}
                    checkIn={step === 1 ? visitor : undefined}
                    instruction={note.trim()}
                    withdrawn={withdrawn}
                    reference={"G-" + (1042 + withdrawals.length)}
                    requestAgain={() => {
                      setWithdrawals((previous) => [...previous, row]);
                      setNote("");
                      go(2);
                    }}
                  />
                )}
              </div>
              <div className="stage-panel">
                <form
                  key={step}
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (step < 5) go(step + 1);
                  }}
                  autoComplete="off"
                >
                  <div className="step-heading">
                    <div className="stage-role">
                      <RoleIcon size={18} strokeWidth={1.8} aria-hidden="true" />
                      {role}
                    </div>
                    <h3 ref={heading} tabIndex={-1}>
                      {title}
                    </h3>
                  </div>
                  {step === 0 && (
                    <>
                      <p>
                        Print a sign for your gate. Once parked, drivers can scan it to request
                        entry from their phones.
                      </p>
                      <button
                        type="button"
                        className="quiet edit-sign"
                        aria-expanded={edit}
                        aria-controls="property-fields"
                        onClick={() => setEdit(!edit)}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        {edit ? "Hide property details" : "Edit sample property"}
                      </button>
                      <div className="property-fields" id="property-fields" hidden={!edit}>
                        <label>
                          Property name
                          <input
                            value={property}
                            maxLength={100}
                            required={edit}
                            onChange={(e) => setProperty(e.target.value)}
                          />
                        </label>
                        <label>
                          Arrival instructions
                          <input
                            value={directions}
                            maxLength={240}
                            onChange={(e) => setDirections(e.target.value)}
                          />
                        </label>
                      </div>
                    </>
                  )}
                  {step === 1 && (
                    <>
                      <p>
                        {property.trim()} {directions.trim() && " · " + directions.trim()}
                      </p>
                      <div className="checkin-fields">
                        <label>
                          Full name
                          <input
                            required
                            maxLength={100}
                            placeholder={defaults.visitor.name}
                            value={visitor.name}
                            onChange={(e) => setVisitor({ ...visitor, name: e.target.value })}
                          />
                        </label>
                        <label>
                          Purpose
                          <select
                            value={visitor.purpose}
                            onChange={(e) =>
                              setVisitor({
                                ...visitor,
                                purpose: e.target.value as Arrival["purpose"],
                              })
                            }
                          >
                            {purposes.map((p) => (
                              <option key={p} value={p}>
                                {p[0].toUpperCase() + p.slice(1)}
                              </option>
                            ))}
                          </select>
                        </label>
                        {fields.map(({ key, label, max, needed }) => (
                          <label key={key}>
                            {label}
                            {!needed && " (optional)"}
                            <input
                              required={needed}
                              maxLength={max}
                              placeholder={defaults.visitor[key] || undefined}
                              value={visitor[key]}
                              onChange={(e) => setVisitor({ ...visitor, [key]: e.target.value })}
                            />
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                  {step >= 2 && (
                    <>
                      <div className="sample-person">
                        <span className="initials" aria-hidden="true">
                          {visitor.name
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((part) => part[0])
                            .join("")
                            .toUpperCase()}
                        </span>
                        <div>
                          <strong>{visitor.name}</strong>
                          <p>
                            {[row[1], visitor.company, visitor.vehicle, visitor.reason]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      </div>
                      {step === 2 && (
                        <div>
                          <label>
                            Driver instructions
                            <input
                              aria-describedby="instructions-hint"
                              maxLength={160}
                              value={note}
                              onChange={(e) => setNote(e.target.value)}
                            />
                          </label>
                          <small id="instructions-hint">
                            The driver sees this message once you approve.
                          </small>
                        </div>
                      )}
                      {step === 3 && (
                        <p>
                          Check the driver and vehicle at the gate. Record entry only as they cross.
                        </p>
                      )}
                      {step === 4 && (
                        <p>
                          The driver entered at 8:08 AM. Confirm they’ve left the property to close
                          the visit.
                        </p>
                      )}
                      {step === 5 && (
                        <>
                          <ol className="sample-events">
                            {events.map(([event, time]) => (
                              <li className="row" key={event}>
                                <span className="inline">
                                  <Check size={16} />
                                  {event}
                                </span>
                                {time}
                              </li>
                            ))}
                          </ol>
                          {status === "checked_out" && <p>6 min waiting · 37 min on site</p>}
                        </>
                      )}
                    </>
                  )}
                  {error && (
                    <div role="alert" className="error">
                      {error}
                    </div>
                  )}
                  <div className="actions">
                    {step < 5 ? (
                      <button type="submit" className="primary">
                        {primary[step]}
                        <ArrowRight size={17} aria-hidden="true" />
                      </button>
                    ) : (
                      <a
                        className="button"
                        href="#log"
                        onClick={() => setLogRevision((value) => value + 1)}
                      >
                        View shift log
                        <ArrowRight size={17} aria-hidden="true" />
                      </a>
                    )}
                    {step === 2 && (
                      <button type="button" className="quiet" onClick={() => go(5, "declined")}>
                        Decline
                      </button>
                    )}
                    {step === 3 && (
                      <button type="button" className="quiet" onClick={() => go(5, "withdrawn")}>
                        Revoke approval
                      </button>
                    )}
                    {step === 5 && (
                      <button type="button" className="quiet" onClick={reset}>
                        Start again
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
        <div className="wrap role-summary" aria-label="Who does what" role="group">
          <div>
            <h3>
              <QrCode aria-hidden="true" />
              Drivers check in
            </h3>
            <p>
              Drivers scan the sign from a parked vehicle. A guard can check in anyone without a
              phone.
            </p>
          </div>
          <div>
            <h3>
              <Send aria-hidden="true" />
              Managers review visits
            </h3>
            <p>
              A manager approves or declines each request and can send a bay number to the driver.
            </p>
          </div>
          <div>
            <h3>
              <DoorOpen aria-hidden="true" />
              Guards record crossings
            </h3>
            <p>
              The guard verifies the visitor and records when they enter and leave the property.
            </p>
          </div>
        </div>
      </section>
      <ShiftLog
        key={step + "-" + logRevision}
        sample={step >= 2 ? row : undefined}
        withdrawals={withdrawals}
      />
    </>
  );
}
