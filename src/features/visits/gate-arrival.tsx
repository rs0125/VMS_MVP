"use client";
import { useEffect, useState } from "react";
import { api, explanation } from "../api";
import { Loading } from "@/components/skeleton";
import { ArrivalSkeleton } from "./arrival-skeleton";
import { ArrivalForm } from "./arrival";

export function GateArrival({ code }: { code: string }) {
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    api<{ resume: boolean }>("resume", { code })
      .then(({ resume }) => {
        if (!current) return;
        if (resume) location.replace("/visit");
        else setReady(true);
      })
      .catch((e) => {
        if (current) setError(explanation(e));
      });
    return () => {
      current = false;
    };
  }, [code, attempt]);
  if (error)
    return (
      <>
        <p className="error" role="alert">
          {error}
        </p>
        <button
          className="secondary"
          onClick={() => {
            setError("");
            setAttempt((n) => n + 1);
          }}
        >
          Retry
        </button>
      </>
    );
  if (!ready)
    return (
      <Loading label="Checking for an existing visit…">
        <ArrivalSkeleton />
      </Loading>
    );
  return <ArrivalForm code={code} />;
}
