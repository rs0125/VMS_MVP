import { database } from "@/server/wag";
import { failure, privateHeaders } from "@/server/supabase";

export async function GET(request: Request) {
  if (process.env.VMS_DEMO_ONLY === "1")
    return new Response(null, { status: 204, headers: privateHeaders });
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret)
    return new Response(null, { status: 401, headers: privateHeaders });
  try {
    await database()`select vms_mvp.cleanup()`;
    return new Response(null, { status: 204, headers: privateHeaders });
  } catch (error) {
    return failure(error);
  }
}
