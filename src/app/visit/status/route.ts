import { failure, privateHeaders } from "@/server/supabase";
import { receipt } from "@/server/visitor";
export async function GET() {
  try {
    return Response.json(await receipt(), { headers: privateHeaders });
  } catch (error) {
    return failure(error);
  }
}
