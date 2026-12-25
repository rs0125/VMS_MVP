"use client";
import { QRCodeCanvas } from "@rc-component/qrcode";
import { useRef, useState } from "react";
import "./setup.css";
import { signText } from "@/domain/config";

export function Copy({ value, label = "Copy link" }: { value: string; label?: string }) {
  const [notice, setNotice] = useState("");
  return (
    <>
      <button
        className="secondary"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setNotice("Copied");
          } catch {
            setNotice("Select the text above to copy manually.");
          }
        }}
      >
        {label}
      </button>
      {notice && <small role="status">{notice}</small>}
    </>
  );
}
export function Sign({
  title,
  value,
  pass = false,
}: {
  title: string;
  value: string;
  pass?: boolean;
}) {
  const qr = useRef<HTMLCanvasElement>(null);
  const caption = pass ? "Show this pass to gate staff for verification." : signText;
  function download() {
    if (!qr.current) return;
    const paper = document.createElement("canvas");
    paper.width = 1700;
    paper.height = 2200;
    const ctx = paper.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 1700, 2200);
    ctx.fillStyle = "#000710";
    ctx.textAlign = "center";
    const lines = title.replace(/\s+/gu, " ").match(/.{1,32}(?:\s|$)|.{1,32}/gu) || [];
    const spacing = Math.min(92, Math.floor(410 / Math.max(1, lines.length)));
    ctx.font = "bold " + Math.floor(spacing * 0.85) + "px Arial";
    lines.forEach((line, i) => ctx.fillText(line, 850, 45 + (i + 1) * spacing, 1520));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qr.current, 250, 500, 1200, 1200);
    ctx.font = "bold 54px Arial";
    ctx.fillText(caption, 850, 1800, 1550);
    ctx.font = "48px monospace";
    ctx.fillText(value, 850, 1950, 1550);
    const link = document.createElement("a");
    link.download = pass ? "vendor-pass.png" : "gate-sign.png";
    link.href = paper.toDataURL();
    link.click();
  }
  return (
    <section className="card stack qr-panel">
      <div className="sign stack">
        <h2>{title}</h2>
        <QRCodeCanvas
          ref={qr}
          value={value}
          title={pass ? "Pass code" : "Arrival link"}
          marginSize={4}
          level="M"
          size={1000}
          style={{ width: "100%", maxWidth: 340, height: "auto" }}
        />
        <strong>{caption}</strong>
        <small>{value}</small>
      </div>
      <div className="actions">
        <button onClick={() => window.print()}>Print {pass ? "pass" : "sign"}</button>
        <button className="secondary" onClick={download}>
          Download PNG
        </button>
        <Copy key={value} value={value} label={pass ? "Copy code" : "Copy link"} />
        {!pass && (
          <a href={value} target="_blank" rel="noreferrer">
            Preview form
          </a>
        )}
      </div>
    </section>
  );
}
