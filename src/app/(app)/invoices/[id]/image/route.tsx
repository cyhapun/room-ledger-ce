import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { getDatabase } from "@/db/client";
import { findInvoice } from "@/domain/billing/overview";
import { getCurrentUser } from "@/lib/auth/session";
import { getBankAccount } from "@/lib/env";
import { InvoiceImage, imageHeight, WIDTH } from "./invoice-image";

const SCALE = 2;

const FONTS = join(process.cwd(), "node_modules/@fontsource/inter/files");

const fonts = Promise.all(
  (["latin", "vietnamese"] as const).flatMap((subset) =>
    ([400, 700] as const).map(async (weight) => ({
      name: `Inter ${subset}`,
      weight,
      style: "normal" as const,
      data: await readFile(
        join(FONTS, `inter-${subset}-${weight}-normal.woff`),
      ),
    })),
  ),
);

/** The invoice as a picture, to send to the tenant or to print. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/invoices/[id]/image">,
) {
  if (!(await getCurrentUser())) {
    return new Response(null, { status: 401 });
  }
  const invoice = await findInvoice(getDatabase(), (await params).id);
  if (!invoice || invoice.voidedAt) {
    return new Response(null, { status: 404 });
  }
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
