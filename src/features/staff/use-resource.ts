import { useState, useEffect } from "react";
import { api, explanation } from "../api";

// Only display responses for the current query. A late page must never replace a newer page.
export function useResource<T>(op: string, params: object = {}) {
  const [revision, setRevision] = useState(0);
  const key = JSON.stringify([op, params, revision]);
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  useEffect(() => {
    let current = true;
    const [name, body] = JSON.parse(key);
    api<T>(name, body)
      .then((data) => {
        if (current) setResult({ key, data });
      })
      .catch((e) => {
        if (current) setResult({ key, error: explanation(e) });
      });
    return () => {
      current = false;
    };
  }, [key]);
  const loadError = result?.key === key ? result.error : undefined;
  useEffect(() => {
    if (!loadError) return;
    const retry = () => setRevision((n) => n + 1);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [loadError]);
  return {
    data: result?.key === key ? result.data : undefined,
    loadError,
    reload: () => setRevision((n) => n + 1),
  };
}
