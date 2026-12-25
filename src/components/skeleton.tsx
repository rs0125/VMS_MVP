import type { CSSProperties, ReactNode } from "react";
import "./skeleton.css";

// Announce the load once. Placeholder shapes are never controls or private data.
export function Loading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <span role="status" className="loading-status">
        {label}
      </span>
      <div aria-hidden="true" inert className="loading-shapes">
        {children}
      </div>
    </>
  );
}

type Size = CSSProperties["width"];
export function Skeleton({
  width = "100%",
  height = 14,
  className = "",
}: {
  width?: Size;
  height?: Size;
  className?: string;
}) {
  return <span className={"skeleton " + className} style={{ width, height }} />;
}

export function TextLine({
  width = "100%",
  height = 24,
  thickness = 14,
}: {
  width?: Size;
  height?: Size;
  thickness?: Size;
}) {
  return (
    <span className="skeleton-line" style={{ width, height }}>
      <Skeleton height={thickness} />
    </span>
  );
}

export function FieldSkeleton({
  label,
  height = "var(--field-height)",
}: {
  label: Size;
  height?: Size;
}) {
  return (
    <div className="field-loading">
      <TextLine width={label} height="1.27rem" thickness={12} />
      <Skeleton className="skeleton-field" height={height} />
    </div>
  );
}

export function SkeletonTitle({ width }: { width: Size }) {
  return (
    <div className="skeleton-title">
      <Skeleton width={width} height={26} />
    </div>
  );
}
