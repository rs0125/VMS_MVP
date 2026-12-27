"use client";
import { Loading } from "@/components/skeleton";
import { PassRow } from "./list-skeletons";
import { useState, useEffect, useRef } from "react";
import { useResource } from "./use-resource";
import { api, explanation } from "../api";
import { vendorPass, type Pass } from "@/domain/property";
import { vendorExample } from "@/domain/examples.mjs";
import { reveal } from "./reveal";
import { Ticket, Plus } from "lucide-react";
import { Sign } from "../setup/sign";
export function Vendors() {
  const { data: passes, loadError, reload } = useResource<Pass[]>("passes");
  const [selected, setSelected] = useState<Pass>();
  const feedback = useRef<HTMLParagraphElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected) reveal(preview.current);
  }, [selected]);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (error) reveal(feedback.current);
  }, [error]);
  async function save(data: object, form?: HTMLFormElement) {
    setError("");
    setBusy(true);
    try {
      const pass = await api<Pass>(form ? "issue_pass" : "revoke_pass", data);
      setSelected(form ? pass : undefined);
      form?.reset();
      reload();
    } catch (e) {
      setError(explanation(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-title">
        <h1>Vendor passes</h1>
        <p>Verify the pass and record entry and checkout on every visit.</p>
      </div>
      {(error || loadError) && (
        <p className="error" role="alert" tabIndex={-1} ref={feedback}>
          {error || loadError}
          {loadError && (
            <button className="secondary" onClick={reload}>
              Retry
            </button>
          )}
        </p>
      )}
      <div className="grid vendor-layout">
        <form
          id="issue-pass"
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget;
            const data = vendorPass.safeParse(Object.fromEntries(new FormData(f)));
            if (!data.success) return setError(data.error.issues[0].message);
            void save(data.data, f);
          }}
        >
          <div className="row pass-title">
            <h2>Issue a pass</h2>
            <a href="#issued" className="button secondary">
              View passes
            </a>
          </div>
          <label>
            Vendor name
            <input name="name" placeholder={vendorExample.name} maxLength={100} required />
          </label>
          <label>
            Company
            <input name="company" maxLength={100} required />
          </label>
          <label>
            Vehicle (optional)
            <input name="vehicle" placeholder={vendorExample.vehicle} maxLength={30} />
          </label>
          <div className="date-pair">
            <label>
              Start date
              <input name="starts" type="date" required />
            </label>
            <label>
              End date
              <input name="ends" type="date" required />
            </label>
          </div>
          <small>The pass includes both dates.</small>
          <button disabled={busy}>Issue pass</button>
        </form>
        <div className="stack issued-passes">
          {selected && (
            <div tabIndex={-1} ref={preview} className="pass-preview">
              <Sign title={selected.name + " · " + selected.company} value={selected.code} pass />
            </div>
          )}
          <div className="row pass-title" id="issued">
            <h2>Issued passes</h2>
            <a href="#issue-pass" className="button">
              <Plus size={17} aria-hidden="true" />
              Issue a pass
            </a>
          </div>
          {!passes ? (
            !loadError && (
              <Loading label="Loading passes…">
                <PassRow />
              </Loading>
            )
          ) : !passes.length ? (
            <div className="staff-empty card">
              <Ticket size={30} aria-hidden="true" />
              <p>No passes yet.</p>
            </div>
          ) : (
            passes.map((p) => (
              <article key={p.id} className="row card no-print">
                <div>
                  <h3>
                    {p.name} · {p.company}
                  </h3>
                  <p>
                    {p.vehicle && p.vehicle + " · "}
                    {p.starts} through {p.ends}
                  </p>
                  <small>
                    Issued by {p.issuer}
                    {p.revoked_at && " · Revoked " + new Date(p.revoked_at).toLocaleString()}
                  </small>
                </div>
                {p.revoked_at ? (
                  <span className="tag cancelled">Revoked</span>
                ) : (
                  <div className="actions">
                    <button
                      className="secondary"
                      onClick={() => {
                        if (selected?.id === p.id) reveal(preview.current);
                        else setSelected(p);
                      }}
                    >
                      Show pass
                    </button>
                    <button
                      disabled={busy}
                      className="danger"
                      onClick={() => {
                        if (
                          confirm(
                            "Revoke pass and cancel any unused approval? On-site visits stay open.",
                          )
                        )
                          void save({ id: p.id });
                      }}
                    >
                      Revoke pass
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      </div>
    </>
  );
}
