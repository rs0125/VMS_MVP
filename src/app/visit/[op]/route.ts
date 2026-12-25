import { z } from "zod";
import { visitorAction } from "@/server/visitor";
import { ApiError, failure, privateHeaders, requireJson } from "@/server/supabase";

// All receipt-dependent actions must run under the cookie's /visit path.
export async function POST(request: Request, { params }: RouteContext<"/visit/[op]">) {
  try {
    requireJson(request);
    const { op } = await params;
    const data = z.record(z.string(), z.unknown()).parse(await request.json());
    const result = await visitorAction(op, data, request.headers);
    return Response.json(result, { headers: privateHeaders });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return failure(new ApiError("Check the form and try again."));
    return failure(error);
  }
}
