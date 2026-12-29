import { ChevronRight, ReceiptText } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RoomTag, Toolbar } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { getDatabase } from "@/db/client";
import { listContracts } from "@/domain/contracts/queries";
import { canWrite, requireUser } from "@/lib/auth/session";
import { privateSearch } from "@/lib/private-search";
import { matches } from "@/lib/search";

/** Chooses the room. The month and amounts come on the next screen. */
export default async function NewInvoicePage({
  searchParams,
}: PageProps<"/invoices/new">) {
  const user = await requireUser();
  if (!canWrite(user)) {
    redirect("/invoices");
  }
  const search = privateSearch(user.sessionId).read((await searchParams).q);
  const contracts = await listContracts(getDatabase(), { ended: false });
  const shown = contracts.filter(({ roomNumber, tenants }) =>
    matches(search, roomNumber, ...tenants.map(({ fullName }) => fullName)),
  );
  return (
    <>
      <PageHeader
        icon={ReceiptText}
        back={{ href: "/invoices", label: "Hóa đơn" }}
        title="Tạo hóa đơn"
        description="Chọn phòng cần lập hóa đơn"
      />
      <Toolbar>
        <SearchBox current={search} placeholder="Tìm tên, phòng..." />
      </Toolbar>
      {shown.length === 0 ? (
        <p className="text-muted-foreground">Không có hợp đồng nào.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 md:gap-3 xl:grid-cols-3">
          {shown.map(({ id, roomNumber, tenants }) => (
            <li key={id}>
              <Link
                href={`/contracts/${id}/bill`}
                className="flex items-center gap-3 rounded-2xl bg-card px-4 py-3 shadow-panel transition-shadow hover:shadow-lg"
              >
                <RoomTag number={roomNumber} />
                <span className="min-w-0 flex-1 font-semibold">
                  {tenants[0]?.fullName}
                </span>
                <ChevronRight
                  className="size-5 text-muted-foreground"
                  aria-hidden
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
