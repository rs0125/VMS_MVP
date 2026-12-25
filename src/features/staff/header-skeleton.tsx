import { Skeleton } from "@/components/skeleton";
import "./staff.css";
import "./header-skeleton.css";

export function HeaderSkeleton({ navigation = false }: { navigation?: boolean }) {
  return (
    <header className="staff-header" aria-hidden="true">
      <div className="wrap staff-bar">
        <div className="brand">
          <Skeleton width={25} height={24} />
          <Skeleton width="6.7em" height={17} />
        </div>
        {navigation && (
          <nav className="skeleton-dock">
            {[0, 1, 2, 3].map((i) => (
              <span key={i}>
                <Skeleton width={21} height={21} />
                <Skeleton width="3.25em" height={10} />
              </span>
            ))}
          </nav>
        )}
        <Skeleton className="circle account-placeholder" width={26} height={26} />
      </div>
    </header>
  );
}
