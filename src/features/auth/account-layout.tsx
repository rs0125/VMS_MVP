import type { ReactNode } from "react";
import Image from "next/image";
import { Brand } from "@/components/brand";
import type { Session } from "@/domain/property";
import { HeaderSkeleton } from "../staff/header-skeleton";
import { StaffHeader } from "../staff/staff-header";
import "./account.css";

export function AccountLayout({
  children,
  session,
  pending = false,
  next,
}: {
  children: ReactNode;
  pending?: boolean;
  session?: Session | null;
  next?: string;
}) {
  return (
    <>
      {pending ? <HeaderSkeleton /> : session && <StaffHeader session={session} next={next} />}
      <main className="wrap account-layout">
        <div className="account-body">
          {!pending && !session && <Brand />}
          <div className="stack">{children}</div>
        </div>
        <Image
          src="/home/depot.png"
          width={1672}
          height={941}
          sizes="(max-width: 800px) 1px, (max-width: 1320px) 46vw, 600px"
          alt=""
        />
      </main>
    </>
  );
}
