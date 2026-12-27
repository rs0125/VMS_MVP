"use client";
import { useRef, useState } from "react";
import { arrival, purposes, required } from "@/domain/visits";
import { visitorExample } from "@/domain/examples.mjs";
import { api, explanation, RequestError } from "../api";
import { withReceiptLock } from "./receipt-lock";
import { credentials, forget } from "./credentials";
export function ArrivalForm({ code, done }: { code?: string; done?: (ref: string) => void }) {
  const [purpose, setPurpose] = useState("delivery");
  const rules = required(purpose);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [needsRestart, setNeedsRestart] = useState(false);
  const key = useRef<string | null>(null);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = arrival.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
        if (!data.success) return setError(data.error.issues[0].message);
        setBusy(true);
        setError("");
        try {
          if (code) {
            await withReceiptLock("exclusive", () =>
              api("arrive", { ...data.data, ...credentials(code), code }),
            );
            forget(code);
            location.replace("/visit");
          } else {
            key.current ??= crypto.randomUUID();
            const result = await api<{ reference: string }>("manual", {
              ...data.data,
              key: key.current,
            });
            done?.(result.reference);
          }
        } catch (e) {
          setNeedsRestart(e instanceof RequestError && [409, 410].includes(e.status));
          setError(explanation(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Full name
        <input
          autoComplete="name"
          name="name"
          placeholder={visitorExample.name}
          maxLength={100}
          required
        />
      </label>
      <label>
        Purpose
        <select name="purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)}>
          {purposes.map((p) => (
            <option key={p} value={p}>
              {p[0].toUpperCase() + p.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Company{!rules.company && " (optional)"}
        <input
          name="company"
          autoComplete="organization"
          maxLength={100}
          required={rules.company}
        />
      </label>
      <label>
        Vehicle plate or truck number{!rules.vehicle && " (optional)"}
        <input
          name="vehicle"
          placeholder={visitorExample.vehicle}
          maxLength={30}
          required={rules.vehicle}
        />
      </label>
      <label>
        Host, reference or reason{!rules.reason && " (optional)"}
        <input name="reason" maxLength={120} required={rules.reason} />
      </label>
      {code && (
        <small>
          Gate staff use these details to manage and record your visit.{" "}
          <a href="/privacy" target="_blank" rel="noreferrer">
            Privacy policy
          </a>
        </small>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {needsRestart && (
        <button
          className="secondary"
          type="button"
          onClick={() => {
            if (
              !confirm(
                "Start a different request? Check with gate staff to avoid duplicate visits.",
              )
            )
              return;
            if (code) forget(code);
            key.current = null;
            setNeedsRestart(false);
            setError("");
          }}
        >
          Start a different request
        </button>
      )}
      <button disabled={busy}>
        {busy ? "Submitting…" : code ? "Request entry" : "Register arrival"}
      </button>
    </form>
  );
}
