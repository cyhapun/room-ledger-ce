import { getDatabase } from "@/db/client";
import { readPhoto } from "@/domain/contracts/photos";
import { canWrite, getCurrentUser } from "@/lib/auth/session";
import { getVault } from "@/lib/vault";

/** A photo of the contract. It shows national IDs, so not everyone may see it. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/contracts/[id]/photos/[photoId]">,
) {
  const user = await getCurrentUser();
  if (!user) {
    return new Response(null, { status: 401 });
  }
  if (!canWrite(user)) {
    return new Response(null, { status: 403 });
  }
  const { id, photoId } = await params;
  const photo = await readPhoto(getDatabase(), getVault(), id, photoId);
  if (!photo) {
    return new Response(null, { status: 404 });
  }
  return new Response(new Uint8Array(photo), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
