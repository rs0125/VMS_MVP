import Image from "next/image";
import { QRCodeSVG } from "@rc-component/qrcode";
import {
  BadgeCheck,
  Clock3,
  CircleCheck,
  CircleX,
  DoorOpen,
  BatteryFull,
  Smartphone,
  Signal,
  Wifi,
  ClipboardPenLine,
} from "lucide-react";
import { origin, signText } from "@/domain/config";
import { guidance, labels, type Status, type Arrival } from "@/domain/visits";

const sceneSizes = "(max-width: 800px) 96vw, (max-width: 1320px) 50vw, 638px";

export function SampleSign({ property, open }: { property: string; open: () => void }) {
  return (
    <>
      <Image src="/home/entrance.png" alt="" fill sizes={sceneSizes} />
      <button
        type="button"
        className="sample-paper"
        aria-label="Open sample QR link"
        onClick={open}
      >
        <strong>Scan to check in</strong>
        <QRCodeSVG
          value={origin + "/#driver-check-in"}
          title="Sample QR code for the driver check-in step"
          size={170}
          level="M"
          marginSize={4}
        />
        <span>{property}</span>
        <small>{signText}</small>
      </button>
    </>
  );
}

export function DriverPreview({
  property,
  status,
  instruction,
  withdrawn,
  requestAgain,
  reference,
  checkIn,
}: {
  property: string;
  status: Status;
  instruction: string;
  withdrawn: boolean;
  requestAgain: () => void;
  reference: string;
  checkIn?: Arrival;
}) {
  const Icon = checkIn
    ? ClipboardPenLine
    : status === "approved"
      ? BadgeCheck
      : status === "waiting"
        ? Clock3
        : status === "checked_out"
          ? CircleCheck
          : status === "on_site"
            ? DoorOpen
            : CircleX;
  return (
    <>
      <Image src="/home/docks.png" alt="" fill sizes={sceneSizes} />
      <span className="device-label">
        <Smartphone size={16} aria-hidden="true" />
        Driver’s phone
      </span>
      <aside className="driver-preview" aria-label="Visitor view">
        <div className="device-top" aria-hidden="true">
          <span>9:41</span>
          <Signal />
          <Wifi />
          <BatteryFull />
        </div>
        <div className="preview-status" key={checkIn ? "check-in" : status} aria-live="polite">
          <small>{property}</small>
          <Icon strokeWidth={1.55} aria-hidden="true" />
          <h3>{checkIn ? "Check-in" : withdrawn ? "Approval withdrawn" : labels[status]}</h3>
          {checkIn ? (
            <>
              <strong>{checkIn.name || "Full name"}</strong>
              <p>{[checkIn.company, checkIn.vehicle].filter(Boolean).join(" · ")}</p>
            </>
          ) : (
            <>
              {status === "approved" && instruction && <strong>{instruction}</strong>}
              <p>
                {withdrawn ? "Wait outside. Staff must review any new request." : guidance[status]}
              </p>
              {withdrawn && (
                <button type="button" onClick={requestAgain}>
                  Request entry again
                </button>
              )}
              <small className="preview-reference">Ref. {reference}</small>
            </>
          )}
        </div>
      </aside>
    </>
  );
}
