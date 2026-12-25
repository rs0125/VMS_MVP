import { Brand } from "@/components/brand";
import { Loading, Skeleton, SkeletonTitle, TextLine } from "@/components/skeleton";
import { ArrivalSkeleton } from "@/features/visits/arrival-skeleton";
import "@/features/visits/visitor.css";

export default function LoadingGate() {
  return (
    <main className="visitor stack">
      <Brand />
      <Loading label="Loading gate…">
        <div>
          <SkeletonTitle width={182} />
          <div className="gate-place">
            <TextLine width={112} height={23} />
          </div>
        </div>
        <Skeleton height={47} />
        <ArrivalSkeleton />
      </Loading>
    </main>
  );
}
