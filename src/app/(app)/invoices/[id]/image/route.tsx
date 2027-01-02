import { ImageResponse } from "next/og";
import { ledgerView } from "@/assistant/guest-view";

import { findInvoice } from "@/domain/billing/overview";
import { getCurrentUser } from "@/lib/auth/session";
import { getBankAccount } from "@/lib/env";
import { imageFonts } from "@/lib/image-fonts";
import { InvoiceImage, imageHeight, WIDTH } from "./invoice-image";

const SCALE = 2;

/** The invoice as a picture, to send to the tenant or to print. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/invoices/[id]/image">,
) {
  const user = await getCurrentUser();
  if (!user) {
    return new Response(null, { status: 401 });
  }
  const { id } = await params;
  const invoice = await ledgerView(user, (db) => findInvoice(db, id));
  if (!invoice || invoice.voidedAt) {
    return new Response(null, { status: 404 });
  }
  if (new URL(_request.url).searchParams.get("note") !== "1")
    invoice.note = null;
  const bank = getBankAccount();
  return new ImageResponse(
    <InvoiceImage invoice={invoice} bank={bank} scale={SCALE} />,
    {
      width: WIDTH * SCALE,
      height: imageHeight(invoice, bank !== null) * SCALE,
      fonts: await imageFonts(),
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
