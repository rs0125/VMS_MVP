"use client";
import { SettingsSkeleton } from "./settings-skeleton";
import { usePathname } from "next/navigation";
import { FieldSkeleton, Loading, Skeleton, SkeletonTitle, TextLine } from "@/components/skeleton";
import { HistoryRows, PassRow, QueueRows } from "./list-skeletons";
import "./history.css";
import "./workspace-skeleton.css";

function QueueSkeleton() {
  return (
    <>
      <div className="row queue-title">
        <SkeletonTitle width="calc(5.15 * var(--text-page))" />
        <div className="actions desktop-arrivals">
          <Skeleton width={180} height={44} />
          <Skeleton width={160} height={44} />
        </div>
        <span className="search-toggle">
          <Skeleton width={22} height={22} className="circle" />
        </span>
        <span className="mobile-arrival">
          <Skeleton width={100} height={44} />
        </span>
      </div>
      <div className="live-row">
        <TextLine width={220} height="1.18rem" thickness={12} />
      </div>
      <div className="row queue-tools">
        <div className="visit-search">
          <Skeleton height="var(--field-height)" className="skeleton-field" />
        </div>
        <div className="queue-filters">
          {[70, 84, 62].map((size) => (
            <TextLine key={size} width={size} height="var(--submit-height)" />
          ))}
        </div>
      </div>
      <QueueRows />
    </>
  );
}
function HistorySkeleton() {
  return (
    <>
      <div className="page-title history-heading">
        <SkeletonTitle width="calc(3.2 * var(--text-page))" />
        <p>
          <TextLine width={220} height="1.55em" />
        </p>
      </div>
      <div className="history-tools">
        <Skeleton className="skeleton-field" height="100%" />
        <Skeleton width={92} height={48} />
        <div className="history-ranges">
          {[0, 1, 2].map((i) => (
            <TextLine key={i} width={90} height={44} thickness={12} />
          ))}
        </div>
      </div>
      <HistoryRows />
    </>
  );
}
function VendorsSkeleton() {
  return (
    <>
      <div className="page-title">
        <SkeletonTitle width="calc(6.62 * var(--text-page))" />
        <p className="vendor-description">
          <TextLine height="1.55em" />
          <TextLine width="34%" height="1.55em" />
        </p>
      </div>
      <div className="grid vendor-layout">
        <div className="card stack issue-loading">
          <div className="row pass-title">
            <Skeleton width={130} height={21} />
            <Skeleton width={110} height={44} />
          </div>
          <FieldSkeleton label={98} />
          <FieldSkeleton label={76} />
          <FieldSkeleton label={116} />
          <div className="date-pair">
            <FieldSkeleton label={85} />
            <FieldSkeleton label={75} />
          </div>
          <TextLine width={191} height={12} />
          <Skeleton height="var(--submit-height)" />
        </div>
        <div className="stack issued-passes">
          <div className="row pass-title">
            <Skeleton width={134} height={21} />
            <Skeleton width={130} height={44} />
          </div>
          <PassRow />
        </div>
      </div>
    </>
  );
}

export function WorkspaceSkeleton() {
  const path = usePathname();
  return (
    <Loading label="Loading workspace…">
      {path === "/app/history" ? (
        <HistorySkeleton />
      ) : path === "/app/vendors" ? (
        <VendorsSkeleton />
      ) : path === "/app/settings" ? (
        <SettingsSkeleton />
      ) : (
        <QueueSkeleton />
      )}
    </Loading>
  );
}
