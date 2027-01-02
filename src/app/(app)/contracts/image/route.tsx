import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { getCurrentUser } from "@/lib/auth/session";
import { imageFonts } from "@/lib/image-fonts";
import { privateSearch } from "@/lib/private-search";
import { readTheme } from "@/lib/theme";
import { contractListData } from "../list-data";
import {
  ContractListImage,
  imageHeight,
  imageRows,
  WIDTH,
} from "./contract-image";

const PRIVATE = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401, headers: PRIVATE });
  const params = new URL(request.url).searchParams;
  const q = params.get("q");
  const search = privateSearch(user.sessionId).read(q ?? undefined);
  if (q !== null && !search)
    return new Response("Tìm kiếm đã hết hạn. Hãy mở lại danh sách hợp đồng.", {
      status: 400,
      headers: { ...PRIVATE, "Content-Type": "text/plain; charset=utf-8" },
    });
  const ended = params.get("status") === "ended";
  const data = await contractListData(user, ended, search);
  const rows = imageRows(data);
  const scheme = params.get("scheme");
  const theme =
    scheme === "light" || scheme === "dark"
      ? scheme
      : (await readTheme()) === "dark"
        ? "dark"
        : "light";
  const logo = await readFile(join(process.cwd(), "public/logo.png"));
  return new ImageResponse(
    <ContractListImage
      data={data}
      ended={ended}
      theme={theme}
      rows={rows}
      logo={`data:image/png;base64,${logo.toString("base64")}`}
    />,
    {
      width: WIDTH,
      height: imageHeight(rows),
      fonts: await imageFonts(),
      headers: {
        ...PRIVATE,
        "Content-Disposition": 'inline; filename="danh-sach-hop-dong.png"',
      },
    },
  );
}
