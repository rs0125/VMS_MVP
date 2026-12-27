import { Loading } from "@/components/skeleton";
import { Members } from "./list-skeletons";
import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import type { Invite, Member } from "@/domain/property";
import { origin } from "@/domain/config";
import { Copy } from "../setup/sign";
import { useResource } from "./use-resource";
import { api, explanation } from "../api";

function Person({ person, children }: { person: Member; children?: ReactNode }) {
  const identity = (
    <span className="team-person">
      <b>{person.email}</b>
      <small>{person.role}</small>
    </span>
  );
  if (!children) return <div className="team-owner">{identity}</div>;
  return (
    <details
      onToggle={(event) => {
        if (event.currentTarget.open) event.currentTarget.scrollIntoView?.({ block: "nearest" });
      }}
    >
      <summary>
        {identity}
        <ChevronDown aria-hidden="true" size={19} />
      </summary>
      <div className="actions">{children}</div>
    </details>
  );
}

export function Team({ demo = false }: { demo?: boolean } = {}) {
  const {
    data: team,
    loadError,
    reload,
  } = useResource<{ members: Member[]; invites: Invite[] }>("team");
  const [link, setLink] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function change(op: string, d: object) {
    setError("");
    setBusy(true);
    setLink("");
    try {
      const result = await api<{ token?: string }>(op, d);
      if (result.token) setLink(origin + "/join/" + result.token);
      reload();
    } catch (e) {
      setError(explanation(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="card stack team-invite">
        <h2>Invite staff</h2>
        <p>
          {demo
            ? "Use a fictional email. Demo invitations are previews and cannot be accepted."
            : "Share the one-use link. Staff must verify their email within 48 hours."}
        </p>
        <form
          className="actions filters"
          onSubmit={(e) => {
            e.preventDefault();
            void change("invite", Object.fromEntries(new FormData(e.currentTarget)));
          }}
        >
          <label>
            Staff email
            <input type="email" name="email" placeholder="name@company.com" required />
          </label>
          <label>
            Role
            <select name="role">
              <option value="guard">Guard</option>
              <option value="manager">Manager</option>
            </select>
          </label>
          <button disabled={busy}>Create invite link</button>
        </form>
        {link && (
          <div className="notice" role="status">
            <p>{link}</p>
            <Copy key={link} value={link} />
          </div>
        )}
        {(error || loadError) && (
          <p role="alert" className="error">
            {error || loadError}
            {loadError && (
              <button className="secondary" onClick={reload}>
                Retry
              </button>
            )}
          </p>
        )}
      </div>
      {!team && !loadError && (
        <Loading label="Loading team…">
          <Members />
        </Loading>
      )}
      {team && team.invites.length > 0 && (
        <div className="card team-list">
          <h2>Pending invitations</h2>
          {team.invites.map((i) => (
            <Person key={i.id} person={i}>
              <button
                disabled={busy}
                className="secondary"
                onClick={() => change("invite", { email: i.email, role: i.role })}
              >
                Replace link
              </button>
              <button
                disabled={busy}
                className="danger"
                onClick={() => change("uninvite", { id: i.id })}
              >
                Revoke invitation
              </button>
            </Person>
          ))}
        </div>
      )}
      {team && (
        <div className="card team-list">
          <h2>Members</h2>
          {team.members.map((m) => (
            <Person key={m.id} person={m}>
              {m.role !== "owner" && (
                <>
                  <button
                    disabled={busy}
                    className="secondary"
                    onClick={() =>
                      change("role", { id: m.id, role: m.role === "manager" ? "guard" : "manager" })
                    }
                  >
                    Make {m.role === "manager" ? "guard" : "manager"}
                  </button>
                  {!demo && (
                    <button
                      disabled={busy}
                      className="danger"
                      onClick={() => {
                        if (confirm("Remove access for " + m.email + "?"))
                          void change("remove", { id: m.id });
                      }}
                    >
                      Remove
                    </button>
                  )}
                </>
              )}
            </Person>
          ))}
        </div>
      )}
    </>
  );
}
