import { Brand } from "@/components/brand";
import { MapPin } from "lucide-react";
import "@/features/visits/visitor.css";
import { rpc, ApiError } from "@/server/supabase";
import { gateCode } from "@/server/visitor";
import { showcase } from "@/server/wag-config.mjs";
import { GateArrival } from "@/features/visits/gate-arrival";
export const metadata = { title: "Request entry" };
export default async function Gate({ params }: PageProps<"/g/[code]">) {
  const { code } = await params;
  let gate;
  try {
    if (gateCode.safeParse(code).success)
      gate = await rpc<{ name: string; city: string; instructions: string }>("public", "gate", {
        code,
      });
  } catch (error) {
    if (error instanceof ApiError && error.status === 503)
      return (
        <main className="visitor stack">
          <Brand />
          <h1>Check-in unavailable</h1>
          <p>Please speak to gate staff.</p>
        </main>
      );
  }
  return (
    <main className="visitor stack">
      <Brand />
      {gate ? (
        <>
          <div>
            <h1>{gate.name}</h1>
            <p className="gate-place">
              <MapPin size={16} aria-hidden="true" />
              {gate.city}
            </p>
          </div>
          {gate.instructions && <p className="notice">{gate.instructions}</p>}
          {showcase() && <p>Demo gate. Please use fictional details only.</p>}
          <GateArrival key={code} code={code} />
        </>
      ) : (
        <>
          <h1>Check-in unavailable</h1>
          <p>Please speak to gate staff.</p>
        </>
      )}
    </main>
  );
}
