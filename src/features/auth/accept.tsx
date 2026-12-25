"use client";
import { Loading, Skeleton, TextLine } from "@/components/skeleton";
import { AccountLayout } from "./account-layout";
import { useState } from "react";
import { useSession } from "./session";
import { api, explanation } from "../api";
export function Accept({ token }: { token: string }) {
  const { session, error, refresh } = useSession();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <AccountLayout pending={!session && !error} session={session} next={"/join/" + token}>
      <h1>Join a property</h1>
      {session ? (
        <>
          <p>
            Signed in as {session.email}. Only accept an invitation from a property you recognize.
          </p>
          <button
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setNotice("");
              api("accept", { token })
                .then(() => location.replace("/app"))
                .catch((e) => {
                  setBusy(false);
                  setNotice(explanation(e));
                });
            }}
          >
            Accept invitation
          </button>
        </>
      ) : error ? (
        <>
          <p className="error" role="alert">
            {error}
          </p>
          <button onClick={refresh}>Retry</button>
        </>
      ) : (
        <Loading label="Checking account…">
          <div className="invite-description">
            <TextLine height="1.55rem" />
            <TextLine height="1.55rem" />
            <TextLine height="1.55rem" width="56%" />
          </div>
          <Skeleton height={44} />
        </Loading>
      )}
      {notice && (
        <p className="error" role="alert">
          {notice}
        </p>
      )}
    </AccountLayout>
  );
}
