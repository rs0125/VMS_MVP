import { useSyncExternalStore } from "react";
import { FieldSkeleton, Skeleton, SkeletonTitle, TextLine } from "@/components/skeleton";
import { PropertyFieldsSkeleton } from "../setup/property-skeleton";
import { Members } from "./list-skeletons";
import { sectionFromHash } from "./settings-navigation";
import "./settings.css";

const titleWidths = {
  "gate-sign": 117,
  property: 188,
  team: 67,
  retention: 201,
  account: 105,
};

function listen(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}
export function SettingsSkeleton() {
  const active = useSyncExternalStore(listen, sectionFromHash, () => undefined);
  return (
    <div className="settings-page stack" data-section={active}>
      <div className="row settings-overview">
        <SkeletonTitle width="calc(3.67 * var(--text-page))" />
        <nav className="settings-links">
          {[92, 137, 59, 143, 84].map((width, i) => (
            <a key={width}>
              <span className="setting-icon">
                <Skeleton height={40} />
              </span>
              <span className="setting-label">
                <TextLine height={24} width={width} thickness={16} />
                <small>
                  <TextLine width={i === 1 ? 138 : 182} height={20} thickness={12} />
                </small>
              </span>
              <Skeleton width={10} height={16} />
            </a>
          ))}
        </nav>
      </div>
      {active && (
        <div className="settings-detail-title">
          <span className="back-loading">
            <Skeleton width={22} height={22} />
          </span>
          <TextLine width={titleWidths[active]} thickness={24} height={44} />
        </div>
      )}
      <div className="grid settings-property">
        <div className="card stack property-loading" data-open={active === "property"}>
          <TextLine width={172} height="calc(1.22 * var(--text-section))" thickness={21} />
          <PropertyFieldsSkeleton />
        </div>
        <div className="stack sign-loading" data-open={active === "gate-sign"}>
          <div className="card stack qr-panel">
            <div className="sign stack">
              <TextLine width={145} height="calc(1.22 * var(--text-section))" thickness={20} />
              <Skeleton className="qr-square" height="auto" />
              <div className="sign-copy">
                <TextLine height={23} />
                <TextLine width="36%" height={22} />
              </div>
              <div className="sign-copy">
                <TextLine height={19} thickness={12} />
                <TextLine width="23%" height={19} thickness={12} />
              </div>
            </div>
            <div className="actions">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} height={44} />
              ))}
            </div>
          </div>
          <div className="card stack replace-code">
            <TextLine width={158} thickness={18} />
            <div>
              <TextLine height={23} />
              <TextLine height={23} width="66%" />
            </div>
            <Skeleton height={44} />
          </div>
        </div>
      </div>
      {active === "team" && (
        <div className="stack team-loading">
          <div className="card stack team-invite">
            <TextLine width={114} height={25} thickness={18} />
            <div>
              <TextLine height={23} />
              <TextLine height={23} width="76%" />
            </div>
            <div className="stack invite-fields">
              <FieldSkeleton label={80} />
              <FieldSkeleton label={42} />
              <Skeleton height={48} />
            </div>
          </div>
          <Members />
        </div>
      )}
      {active === "account" && (
        <div className="card stack preferences-loading account-loading">
          <div>
            <TextLine width={84} thickness={12} />
            <TextLine width={168} height={25} />
          </div>
          {[138, 233].map((width) => (
            <div key={width} className="row">
              <Skeleton className="circle" width={19} height={19} />
              <TextLine width={width} />
            </div>
          ))}
        </div>
      )}
      {active === "retention" && (
        <div className="card stack preferences-loading retention-loading">
          <div>
            <TextLine width={219} height={37} thickness={19} />
            {[68, 76, 83].map((width) => (
              <div key={width} className="row choice-loading">
                <Skeleton className="circle" width={20} height={20} />
                <TextLine width={width} />
              </div>
            ))}
          </div>
          <div className="retention-description">
            <TextLine height={23} />
            <TextLine height={23} />
            <TextLine height={23} width="42%" />
          </div>
          <Skeleton height={48} />
        </div>
      )}
    </div>
  );
}
