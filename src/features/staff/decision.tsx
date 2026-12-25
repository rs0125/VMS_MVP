import { useLayoutEffect, useRef } from "react";
import { transitions, type Action, type Visit } from "@/domain/visits";

const decisions = {
  approve: [
    "Approve visit",
    "Send directions to the visitor. The guard will record entry when they cross.",
  ],
  enter: [
    "Confirm entry",
    "Verify the visitor and vehicle. Record entry only as they pass the gate.",
  ],
  checkout: [
    "Confirm checkout",
    "Confirm the visitor has left the property. This will close their visit.",
  ],
  cancel: [
    "Confirm cancellation",
    "Close this request if it’s a duplicate or the visitor didn’t arrive.",
  ],
  decline: ["Decline request", "The visitor will be asked to contact gate staff."],
  revoke: [
    "Withdraw approval",
    "The visitor will lose approval and be asked to contact gate staff.",
  ],
} as const;

type Props = {
  visit: Visit;
  action: Action;
  stale: boolean;
  close: () => void;
  confirm: (instruction: string, note: string) => void;
};

export function Decision({ visit, action, stale, close, confirm }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [submit, description] = decisions[action];
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const dialog = modal.current!;
    title.current?.setAttribute("autofocus", "");
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="visit-decision"
      ref={modal}
      aria-labelledby="decision-title"
      onCancel={close}
    >
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (stale) return;
          const data = new FormData(e.currentTarget);
          confirm(
            String(data.get("instruction") || "").trim(),
            String(data.get("note") || "").trim(),
          );
        }}
      >
        <h2 id="decision-title" tabIndex={-1} ref={title}>
          {transitions[action].title} for {visit.name}?
        </h2>
        <p>
          {[visit.company, visit.vehicle, "Ref. " + visit.reference].filter(Boolean).join(" · ")}
        </p>
        <p>{description}</p>
        {action === "approve" && (
          <label>
            Visitor instructions (optional)
            <input name="instruction" maxLength={160} placeholder="Proceed to Bay 3" />
          </label>
        )}
        {["decline", "revoke", "cancel"].includes(action) && (
          <label>
            Staff-only reason{action !== "cancel" && " (optional)"}
            <input
              name="note"
              maxLength={500}
              required={action === "cancel"}
              pattern={action === "cancel" ? ".*\\S.*" : undefined}
            />
          </label>
        )}
        {stale && (
          <p role="alert" className="warning">
            The queue changed or disconnected. Close this window and check the latest status.
          </p>
        )}
        <div className="actions">
          <button type="button" className="secondary" onClick={close}>
            Go back
          </button>
          <button type="submit" disabled={stale}>
            {submit}
          </button>
        </div>
      </form>
    </dialog>
  );
}
