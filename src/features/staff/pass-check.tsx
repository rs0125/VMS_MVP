"use client";
import { useRef, useState, useEffect } from "react";
import type { Pass } from "@/domain/property";
import { api, explanation } from "../api";
type Detector = new (options: { formats: string[] }) => {
  detect: (video: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
};
export function PassCheck({ done }: { done: (ref: string) => void }) {
  const [code, setCode] = useState(""),
    [pass, setPass] = useState<Pass>(),
    [error, setError] = useState(""),
    [camera, setCamera] = useState(false),
    [busy, setBusy] = useState(false);
  const key = useRef<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!camera) return;
    let stopped = false,
      stream: MediaStream | undefined,
      timer: ReturnType<typeof setTimeout>;
    async function scan() {
      try {
        const BarcodeDetector = (window as Window & { BarcodeDetector?: Detector }).BarcodeDetector;
        if (!BarcodeDetector) throw Error();
        const detector = new BarcodeDetector({ formats: ["qr_code"] });
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.current!.srcObject = stream;
        await video.current!.play();
        async function read() {
          if (stopped) return;
          const [result] = await detector.detect(video.current!).catch(() => []);
          if (stopped) return;
          if (result) {
            setCode(result.rawValue);
            setCamera(false);
          } else if (!stopped) timer = setTimeout(read, 350);
        }
        await read();
      } catch {
        if (stopped) return;
        setError("Camera scanning unavailable here. Enter the pass code.");
        setCamera(false);
      }
    }
    void scan();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [camera]);
  async function submit() {
    setError("");
    setBusy(true);
    setCamera(false);
    try {
      if (!pass) {
        setPass(await api<Pass>("check_pass", { code: code.trim() }));
        key.current = crypto.randomUUID();
      } else {
        const result = await api<{ reference: string }>("use_pass", {
          code: pass.code,
          key: key.current,
        });
        done(result.reference);
      }
    } catch (e) {
      setError(explanation(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      {!pass ? (
        <>
          <label>
            Pass code
            <input value={code} disabled={busy} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button className="secondary" disabled={busy} onClick={() => setCamera(!camera)}>
            {camera ? "Stop camera" : "Scan QR with camera"}
          </button>
          {camera && <video muted playsInline ref={video} />}
        </>
      ) : (
        <>
          <strong>
            {pass.name} · {pass.company}
          </strong>
          <p>
            {pass.vehicle && pass.vehicle + " · "}
            {pass.starts} through {pass.ends}
          </p>
          <p>
            Verify these details with the vendor before continuing. Record physical entry
            separately.
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button disabled={busy || !code.trim()} onClick={submit}>
        {pass ? "Confirm match and create approved visit" : "Find pass"}
      </button>
    </div>
  );
}
