"use client";
import { HeaderSkeleton } from "./header-skeleton";
import { WorkspaceSkeleton } from "./workspace-skeleton";
import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import "./queue.css";
import { Brand } from "@/components/brand";
import { useSession } from "../auth/session";
import type { Staff } from "@/domain/property";
import { StaffHeader, workspacePages } from "./staff-header";
import { subscribe } from "./realtime";
const Context = createContext<{
  staff: Staff;
  live?: boolean;
  refresh: () => Promise<void>;
} | null>(null);
export function useStaff() {
  const data = useContext(Context);
  if (!data) throw Error("Missing dashboard session");
  return data;
}
export function StaffShell({ children }: { children: React.ReactNode }) {
  const { session, error, refresh } = useSession({ keepDrafts: true });
  const path = usePathname();
  const [live, setLive] = useState<boolean>();
  const role = session?.role;
  const channel = session?.workspace?.channel_id;
  const permitted = workspacePages(role ?? null).some(({ href }) => path === href);
  useEffect(() => {
    if (!session) return;
    if (!session.workspace) location.replace("/setup");
    else if (!permitted) location.replace("/app");
  }, [session, permitted]);
  useEffect(() => {
    if (!role) return;
    return subscribe(() => {
      void refresh();
      window.dispatchEvent(new Event("queue-change"));
    }, setLive);
  }, [role, channel, refresh]);
  if (!session?.workspace || !role || !permitted) {
    if (error)
      return (
        <main className="narrow">
          <Brand />
          <p role="alert" className="panel">
            {error}
          </p>
          <button onClick={refresh}>Retry</button>
        </main>
      );
    return (
      <div className="staff-shell">
        <HeaderSkeleton navigation />
        <main className="wrap stack panel">
          <div className="stack">
            <WorkspaceSkeleton />
          </div>
        </main>
      </div>
    );
  }
  const staff = { ...session, role, workspace: session.workspace };
  return (
    <Context.Provider value={{ staff, refresh, live }}>
      <div className="staff-shell">
        <StaffHeader session={staff} />
        <main className="wrap stack panel" key={role + session.workspace.id + session.email}>
          {error && (
            <div role="alert" className="warning">
              Access check failed. Data may be outdated.{" "}
              <button className="secondary" onClick={refresh}>
                Retry
              </button>
            </div>
          )}
          <div inert={!!error} className="stack">
            {children}
          </div>
        </main>
      </div>
    </Context.Provider>
  );
}
