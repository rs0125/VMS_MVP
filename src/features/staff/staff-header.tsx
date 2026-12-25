"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ListChecks, History, Ticket, Settings, CircleUserRound } from "lucide-react";
import { Brand } from "@/components/brand";
import type { Session } from "@/domain/property";
import { Logout } from "../auth/session";
import { StaffDialog } from "./staff-dialog";
import "./staff.css";

export function workspacePages(role: Session["role"]) {
  if (!role) return [];
  const pages = [{ href: "/app", title: "Queue", icon: ListChecks }];
  if (role !== "guard") {
    pages.push(
      { href: "/app/history", title: "History", icon: History },
      { href: "/app/vendors", title: "Vendors", icon: Ticket },
    );
  }
  if (role === "owner") pages.push({ href: "/app/settings", title: "Settings", icon: Settings });
  return pages;
}

export function StaffHeader({ session, next }: { session: Session; next?: string }) {
  const [account, setAccount] = useState(false);
  const path = usePathname();
  const pages = workspacePages(session.role);
  const property = session.workspace?.name;
  return (
    <header className="staff-header">
      <div className="wrap staff-bar">
        <Brand label={property} />
        {pages.length > 0 && (
          <nav aria-label="Workspace">
            {pages.map(({ href, title, icon: Icon }) => (
              <Link
                key={href}
                aria-current={path === href ? "page" : undefined}
                href={href}
                onNavigate={(event) => {
                  // Keep the mounted form and notify fragment listeners when returning to the index.
                  if (path === href && location.hash) {
                    event.preventDefault();
                    location.hash = "";
                  }
                }}
              >
                <Icon aria-hidden="true" size={17} />
                {title}
              </Link>
            ))}
          </nav>
        )}
        <button
          type="button"
          className="quiet"
          aria-label="Staff account"
          aria-haspopup="dialog"
          onClick={() => setAccount(true)}
        >
          <CircleUserRound size={25} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>
      {account && (
        <StaffDialog title="Staff account" close={() => setAccount(false)}>
          <div className="stack staff-account">
            <div>
              {property && <h3>{property}</h3>}
              <p>
                {session.email}
                {session.role && " · " + session.role}
              </p>
            </div>
            <Logout next={next} />
          </div>
        </StaffDialog>
      )}
    </header>
  );
}
