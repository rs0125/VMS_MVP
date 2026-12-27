import { z } from "zod";
import { origin } from "@/domain/config";
import { gateCode } from "@/server/visitor";
import { arrival, transitions } from "@/domain/visits";
import { csv, type HistoryResult } from "@/domain/history";
import { property, vendorPass } from "@/domain/property";
import { authenticate } from "@/server/auth";
import { showcase } from "@/server/wag-config.mjs";
import {
  accessToken,
  connection,
  ApiError,
  requireJson,
  privateHeaders,
  failure,
  rpc,
} from "@/server/supabase";
export async function POST(request: Request, { params }: RouteContext<"/api/[op]">) {
  try {
    requireJson(request);
    const { op } = await params;
    // Preserve the POST from previously opened forms while including the scoped receipt.
    if (op === "arrive")
      return new Response(null, {
        status: 307,
        headers: { ...privateHeaders, Location: origin + "/visit/arrive" },
      });
    const d = z.record(z.string(), z.unknown()).parse(await request.json());
    const json = (value: unknown) => Response.json(value, { headers: privateHeaders });
    if (["signup", "login", "logout", "verify", "resend", "forgot", "reset"].includes(op))
      return json(await authenticate(op, d));
    if (
      [
        "session",
        "setup",
        "property",
        "rotate",
        "retention",
        "invite",
        "accept",
        "uninvite",
        "team",
        "role",
        "remove",
      ].includes(op)
    ) {
      if (op === "invite") z.email().parse(d.email);
      return json(
        await rpc("account", op, ["setup", "property"].includes(op) ? property.parse(d) : d),
      );
    }
    if (op === "realtime") {
      const session = await rpc<{ workspace: { channel_id: string } | null }>(
        "account",
        "session",
        {},
      );
      if (!session.workspace) throw new ApiError("Access removed.", 403);
      // WAG uses polling to avoid changes to shared Realtime policies.
      if (process.env.VMS_DATABASE_URL || showcase()) return json(null);
      return json({
        ...connection(),
        token: await accessToken(),
        topic: "VMS_MVP:" + session.workspace.channel_id,
      });
    }
    if (op === "gate") return json(await rpc("public", op, { code: gateCode.parse(d.code) }));
    if (op === "manual")
      return json(await rpc("visits", op, { ...arrival.parse(d), key: z.uuid().parse(d.key) }));
    if (op === "queue" || op === "correct" || Object.hasOwn(transitions, op)) {
      const text = z.string().trim().max(500);
      const note =
        op === "cancel" || op === "correct"
          ? text.min(1).parse(d.note)
          : text.optional().parse(d.note);
      const instruction =
        op === "approve" ? z.string().trim().max(160).optional().parse(d.instruction) : undefined;
      return json(await rpc("visits", op, { ...d, note, instruction }));
    }
    if (op === "issue_pass") return json(await rpc("passes", op, vendorPass.parse(d)));
    if (["passes", "revoke_pass", "use_pass", "check_pass"].includes(op))
      return json(await rpc("passes", op, d));
    if (["history", "events"].includes(op)) return json(await rpc("history", op, d));
    if (op === "export") {
      const data = await rpc<HistoryResult>("history", op, d);
      return new Response(csv(data), {
        headers: {
          ...privateHeaders,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="visits.csv"',
        },
      });
    }
    throw new ApiError("Unknown action.", 404);
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return failure(new ApiError("Check the form and try again."));
    return failure(error);
  }
}
