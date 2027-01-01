import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { ledgerView } from "@/assistant/guest-view";

import { findInvoice } from "@/domain/billing/overview";
import { getCurrentUser } from "@/lib/auth/session";
import { getBankAccount } from "@/lib/env";
import { InvoiceImage, imageHeight, WIDTH } from "./invoice-image";

const SCALE = 2;

// `next.config.ts` leaves the other files of this folder out of the build.
const fonts = Promise.all([
  font("Inter latin", 400, "inter-latin-400-normal.woff"),
  font("Inter latin", 700, "inter-latin-700-normal.woff"),
  font("Inter vietnamese", 400, "inter-vietnamese-400-normal.woff"),
  font("Inter vietnamese", 700, "inter-vietnamese-700-normal.woff"),
]);

async function font(name: string, weight: 400 | 700, file: string) {
  const path = join(
    process.cwd(),
    "node_modules/@fontsource/inter/files",
    file,
  );
  return { name, weight, style: "normal" as const, data: await readFile(path) };
}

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
      fonts: await fonts,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
