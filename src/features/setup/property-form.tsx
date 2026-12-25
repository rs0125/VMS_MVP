"use client";
import { useState } from "react";
import { property, type Property } from "@/domain/property";
import { api, explanation } from "../api";
const fields = [
  ["name", "Property name", 100],
  ["street", "Street address", 160],
  ["city", "City", 80],
  ["state", "State (2 letters)", 2],
  ["zip", "ZIP code", 10],
] as const;
export function PropertyForm({
  initial,
  done,
  account,
}: {
  initial?: Property;
  done: () => void;
  account?: string;
}) {
  const [defaults] = useState<Partial<Property>>(() => {
    if (initial) return initial;
    try {
      const draft = JSON.parse(sessionStorage.getItem("setup-draft") || "null");
      if (account && draft?.account === account) return draft.fields;
    } catch {
      /* A disabled storage area should not block setup. */
    }
    return {};
  });
  function draft(form?: HTMLFormElement) {
    if (!account) return;
    try {
      if (!form) sessionStorage.removeItem("setup-draft");
      else
        sessionStorage.setItem(
          "setup-draft",
          JSON.stringify({ account, fields: Object.fromEntries(new FormData(form)) }),
        );
    } catch {
      /* Saving drafts is optional. */
    }
  }
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      className="property-form"
      onChange={(e) => draft(e.currentTarget)}
      onSubmit={async (e) => {
        e.preventDefault();
        const data = property.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
        if (!data.success) return setError(data.error.issues[0].message);
        setBusy(true);
        setError("");
        try {
          await api(initial ? "property" : "setup", data.data);
          draft();
          done();
        } catch (e) {
          setError(explanation(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      {fields.map(([key, label, max]) => (
        <label key={key}>
          {label}
          <input name={key} defaultValue={defaults?.[key]} required maxLength={max} />
        </label>
      ))}
      <label>
        Confirm property time zone
        <select name="timezone" defaultValue={defaults?.timezone || ""} required>
          <option value="">Select time zone</option>
          {Intl.supportedValuesOf("timeZone")
            .filter((t) => /^(America|Pacific)\//.test(t))
            .map((t) => (
              <option key={t}>{t}</option>
            ))}
        </select>
      </label>
      <label>
        Arrival instructions (optional)
        <textarea
          name="instructions"
          defaultValue={defaults?.instructions}
          maxLength={240}
          placeholder="Park in the waiting area before checking in."
        />
      </label>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button disabled={busy}>
        {busy ? "Saving…" : initial ? "Save property" : "Create property and show sign"}
      </button>
    </form>
  );
}
