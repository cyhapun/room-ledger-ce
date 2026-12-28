import { ChevronRight, ReceiptText } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LinkButton } from "@/components/link-button";
import { RoomTag, Toolbar } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { getDatabase } from "@/db/client";
import { listContracts } from "@/domain/contracts/queries";
import { canWrite, requireUser } from "@/lib/auth/session";
import { matches, searchText } from "@/lib/search";

/** Chooses the room. The month and amounts come on the next screen. */
export default async function NewInvoicePage({
  searchParams,
}: PageProps<"/invoices/new">) {
  if (!canWrite(await requireUser())) {
    redirect("/invoices");
  }
  const search = searchText((await searchParams).q);
  const contracts = await listContracts(getDatabase(), { ended: false });
  const shown = contracts.filter(({ roomNumber, tenants }) =>
    matches(search, roomNumber, ...tenants.map(({ fullName }) => fullName)),
  );
  return (
    <>
      <PageHeader
        icon={ReceiptText}
        title="Tạo hóa đơn"
        description="Chọn phòng cần lập hóa đơn"
      >
        <LinkButton href="/invoices" variant="outline">
          Quay lại
        </LinkButton>
      </PageHeader>
      <Toolbar>
        <SearchBox placeholder="Tìm tên, phòng..." />
      </Toolbar>
      {shown.length === 0 ? (
        <p className="text-muted-foreground">Không có hợp đồng nào.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map(({ id, roomNumber, tenants }) => (
            <li key={id}>
              <Link
                href={`/contracts/${id}/bill`}
                className="flex items-center gap-3 rounded-2xl bg-card p-4 shadow-panel transition-shadow hover:shadow-lg"
              >
                <RoomTag number={roomNumber} />
                <span className="min-w-0 flex-1 truncate font-semibold">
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
