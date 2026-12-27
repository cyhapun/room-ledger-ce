import { handleAuthRequest } from "@/lib/auth/auth";
import { getAuth } from "@/lib/auth/session";

export function POST(request: Request): Promise<Response> {
  return handleAuthRequest(getAuth(), request);
}
