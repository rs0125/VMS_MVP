import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { api, explanation } from "../api";
import { credentials, forget } from "./credentials";
import { withReceiptLock } from "./receipt-lock";

export function Resubmit({
  reference,
  refresh,
}: {
  reference: string;
  refresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send() {
    if (busy) return;
    setBusy(true);
    setError("");
    const pending = "resubmit-" + reference;
    try {
      await withReceiptLock("exclusive", () =>
        api("resubmit", { reference, secret: credentials(pending).secret }),
      );
      forget(pending);
    } catch (e) {
      setError(explanation(e));
    } finally {
      // A different tab may already have replaced the ticket, even on a conflict.
      await refresh();
      setBusy(false);
    }
  }
  return (
    <div className="stack request-again">
      <p>
        Wait outside. If the approval was withdrawn by mistake, send the same details to staff for a
        new decision.
      </p>
      <button type="button" disabled={busy} onClick={send}>
        <RotateCcw size={18} aria-hidden="true" />
        {busy ? "Sending request…" : "Request entry again"}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
