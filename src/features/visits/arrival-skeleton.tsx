import { FieldSkeleton, Skeleton, TextLine } from "@/components/skeleton";

export function ArrivalSkeleton() {
  return (
    <div className="arrival-loading stack">
      <FieldSkeleton label={72} />
      <FieldSkeleton label={60} />
      <FieldSkeleton label={78} />
      <FieldSkeleton label={204} />
      <FieldSkeleton label={236} />
      <div>
        <TextLine height={20} thickness={12} />
        <TextLine height={20} thickness={12} width="45%" />
      </div>
      <Skeleton height="var(--submit-height)" />
    </div>
  );
}
