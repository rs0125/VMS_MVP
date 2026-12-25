"use client";
import { useCallback, useEffect, useState } from "react";
import { watchSessionChange } from "./session-change";
import { useRefresh } from "../use-refresh";
import type { Session } from "@/domain/property";
import { api, explanation, RequestError } from "../api";
export function useSession({ keepDrafts = false, optional = false } = {}) {
  const [session, setSession] = useState<Session | null>(null),
    [error, setError] = useState("");
  const read = useCallback(
    async (current: () => boolean) => {
      try {
        const data = await api<Session>("session");
        if (!current()) return;
        setSession(data);
        setError("");
      } catch (e) {
        if (!current()) return;
        if (!optional && e instanceof RequestError && e.status === 401)
          location.replace("/login?next=" + encodeURIComponent(location.pathname));
        setError(explanation(e));
        // Keep unsent form values mounted during a temporary outage. Lose access immediately on denial.
        const transient = !(e instanceof RequestError) || e.status === 0 || e.status >= 500;
        if (!keepDrafts || !transient) setSession(null);
      }
    },
    [keepDrafts, optional],
  );
  const { refresh, invalidate } = useRefresh(read);
  useEffect(() => {
    // Once this tab has signed out, only the logout response should choose
    // its destination. A cross-tab refresh can otherwise race that redirect.
    let leaving = false;
    const signedOut = () => {
      leaving = true;
      invalidate();
      setSession(null);
    };
    const load = () => {
      if (!leaving) void refresh();
    };
    const recheck = () => {
      invalidate();
      setSession(null);
      load();
    };
    load();
    const id = setInterval(load, 15000);
    const stop = watchSessionChange(recheck);
    window.addEventListener("gate-signed-out", signedOut);
    window.addEventListener("access-changed", recheck);
    window.addEventListener("online", load);
    window.addEventListener("pageshow", load);
    window.addEventListener("focus", load);
    return () => {
      stop();
      clearInterval(id);
      window.removeEventListener("gate-signed-out", signedOut);
      window.removeEventListener("access-changed", recheck);
      window.removeEventListener("online", load);
      window.removeEventListener("pageshow", load);
      window.removeEventListener("focus", load);
    };
  }, [refresh, invalidate]);
  return { session, refresh, error };
}
export function Logout({ next = "/app" }: { next?: string }) {
  const [error, setError] = useState("");
  return (
    <>
      <button
        className="quiet"
        onClick={() =>
          api<{ next: string }>("logout", { next })
            .then(({ next }) => {
              window.dispatchEvent(new Event("gate-signed-out"));
              try {
                sessionStorage.removeItem("setup-draft");
              } finally {
                location.replace(next);
              }
            })
            .catch((e) => setError(explanation(e)))
        }
      >
        Sign out
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
