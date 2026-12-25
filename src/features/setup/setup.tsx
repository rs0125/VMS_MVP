"use client";
import { HeaderSkeleton } from "../staff/header-skeleton";
import { PropertyFieldsSkeleton } from "./property-skeleton";
import { Loading, SkeletonTitle, TextLine } from "@/components/skeleton";
import Link from "next/link";
import { StaffHeader } from "../staff/staff-header";
import { gateUrl } from "@/domain/config";
import { useSession } from "../auth/session";
import { PropertyForm } from "./property-form";
import { Sign } from "./sign";
export function Setup() {
  const { session, error, refresh } = useSession();
  if (!session && !error)
    return (
      <>
        <HeaderSkeleton />
        <main className="narrow stack setup-page">
          <Loading label="Checking your account…">
            <SkeletonTitle width={222} />
            <div className="setup-description">
              <TextLine height={25} />
              <TextLine width="34%" height={25} />
            </div>
            <PropertyFieldsSkeleton />
          </Loading>
        </main>
      </>
    );
  const w = session?.workspace;
  return (
    <>
      {session && <StaffHeader session={session} />}
      <main className="narrow stack setup-page">
        {!session ? (
          <>
            <p className="error" role="alert">
              {error}
            </p>
            <button onClick={refresh}>Retry</button>
          </>
        ) : w ? (
          <>
            <h1>{w.code ? "Your gate sign" : "Property set up"}</h1>
            {w.code && (
              <>
                <Sign title={w.name} value={gateUrl(w.code)} />
                <Link className="button" href="/app/settings#team">
                  Invite staff
                </Link>
              </>
            )}
            <Link href="/app">Go to dashboard</Link>
          </>
        ) : (
          <>
            <h1>Set up your gate</h1>
            <p>Use the time zone at the gate for history and vendor passes.</p>
            <PropertyForm key={session.email} account={session.email} done={refresh} />
          </>
        )}
      </main>
    </>
  );
}
