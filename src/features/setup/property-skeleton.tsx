import { FieldSkeleton, Skeleton } from "@/components/skeleton";
import "./setup.css";

export function PropertyFieldsSkeleton() {
  return (
    <div className="property-form">
      <FieldSkeleton label={110} />
      <FieldSkeleton label={118} />
      <FieldSkeleton label={42} />
      <FieldSkeleton label={98} />
      <FieldSkeleton label={75} />
      <FieldSkeleton label={165} />
      <FieldSkeleton label={200} height="var(--instructions-height, 88px)" />
      <Skeleton height="var(--submit-height)" />
    </div>
  );
}
