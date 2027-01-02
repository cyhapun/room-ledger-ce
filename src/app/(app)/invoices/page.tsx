import { randomUUID } from "node:crypto";
import { Eye, HandCoins, ImageDown, Plus, ReceiptText } from "lucide-react";
import { ledgerView } from "@/assistant/guest-view";
import { type Column, DataTable } from "@/components/data-table";
import { FilterLinks } from "@/components/filter-links";
import { LinkButton } from "@/components/link-button";
import {
  ActionLink,
  PeriodLabel,
  Person,
  Toolbar,
} from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { Badge } from "@/components/ui/badge";

import { contractsToBill, listInvoices } from "@/domain/billing/overview";
import { formatPeriod, periodOf } from "@/domain/billing/period";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { privateSearch } from "@/lib/private-search";
import { matches } from "@/lib/search";
import { CollectButton } from "./collect-button";
import { InvoiceBadges, invoiceTitle } from "./labels";
import { RoomsToBill } from "./rooms-to-bill";

const FILTERS = [
  { value: "month", label: "Tháng này" },
  { value: "open", label: "Chưa xong" },
  { value: "all", label: "Tất cả" },
  { value: "void", label: "Đã hủy" },
] as const;

type Invoice = Awaited<ReturnType<typeof listInvoices>>[number];

const COLUMNS: Column<Invoice>[] = [
  {
    header: "Khách thuê và phòng",
    cell: (invoice) => (
      <Person
        name={invoice.contract.tenants[0]?.fullName ?? "Chưa rõ khách thuê"}
      >
        <span className="mt-1 flex flex-wrap gap-1">
          <Badge variant="muted">
            {invoice.kind === "monthly" ? "Tiền phòng" : "Thanh lý"}
          </Badge>
          <Badge variant="outline">Phòng {invoice.contract.roomNumber}</Badge>
        </span>
      </Person>
    ),
  },
  {
    header: "Kỳ thu",
    align: "center",
    cell: ({ period }) => <PeriodLabel>{formatPeriod(period)}</PeriodLabel>,
  },
  {
    header: "Tổng tiền",
    align: "right",
    cell: ({ total }) => (
      <span className="font-semibold tabular-nums">
        {total < 0 ? "Trả " : ""}
        {formatMoney(Math.abs(total))}
      </span>
    ),
  },
  {
    header: "Đã thu / trả",
    align: "right",
    cell: ({ paid }) => (
      <span className="font-semibold text-emerald-700 tabular-nums">
        {paid < 0 ? "Trả " : ""}
        {formatMoney(Math.abs(paid))}
      </span>
    ),
  },
  {
    header: "Còn lại",
    align: "right",
    cell: ({ voidedAt, due }) =>
      !voidedAt &&
      due !== 0 && (
        <span className="font-bold text-red-700 tabular-nums">
          {due > 0
            ? `Thu ${formatMoney(due)}`
            : `Trả khách ${formatMoney(Math.abs(due))}`}
        </span>
      ),
  },
  {
    header: "Trạng thái",
    align: "center",
    inCard: "corner",
    cell: (invoice) => <InvoiceBadges invoice={invoice} />,
  },
];

function Actions({
  invoice,
  editable,
}: {
  invoice: Invoice;
  editable: boolean;
}) {
  const href = `/invoices/${invoice.id}`;
  const subject = `hóa đơn phòng ${invoice.contract.roomNumber}, ${invoiceTitle(invoice)}`;
  return (
    <>
      <ActionLink href={href} icon={Eye} label="Xem" subject={subject} />
      {!invoice.voidedAt && (
        <>
          {editable && invoice.due > 0 && (
            <CollectButton
              payment={{
                invoiceId: invoice.id,
                amount: invoice.due,
                idempotencyKey: randomUUID(),
              }}
              roomNumber={invoice.contract.roomNumber}
              title={invoiceTitle(invoice)}
            />
          )}
          {editable && invoice.due < 0 && (
            <ActionLink
              href={`${href}#payment`}
              icon={HandCoins}
              label="Trả tiền"
              subject={subject}
              tone="yellow"
            />
          )}
          <ActionLink
            href={`${href}/send`}
            icon={ImageDown}
            label="Gửi khách"
            subject={subject}
            tone="green"
          />
        </>
      )}
    </>
  );
}

export default async function InvoicesPage({
  searchParams,
}: PageProps<"/invoices">) {
  const user = await requireUser();
  const editable = canWrite(user);
  const { status, q, kind } = await searchParams;
  const search = privateSearch(user.sessionId).read(q);
  const filter =
    FILTERS.find(({ value }) => value === status)?.value ?? "month";
  const day = today();
  const period = periodOf(day);
  const [invoices, open, toBill] = await ledgerView(user, (db) =>
    Promise.all([
      listInvoices(db, filter, period),
      listInvoices(db, "open", period),
      contractsToBill(db, period),
    ]),
  );
  const type = kind === "monthly" || kind === "settlement" ? kind : "all";
  const query: Record<string, string> =
    search && typeof q === "string" ? { q } : {};
  const shown = invoices.filter(
    ({ contract, kind }) =>
      (type === "all" || type === kind) &&
      matches(
        search,
        contract.roomNumber,
        ...contract.tenants.map(({ fullName }) => fullName),
      ),
  );

  return (
    <>
      <PageHeader
        icon={ReceiptText}
        title="Quản lý hóa đơn"
        description="Theo dõi, tạo mới và quản lý các khoản thu hàng tháng"
      >
        {editable && (
          <LinkButton href="/invoices/new">
            <Plus aria-hidden /> Tạo hóa đơn
          </LinkButton>
        )}
      </PageHeader>
      {toBill.length > 0 && (
        <RoomsToBill toBill={toBill} day={day} editable={editable} wide />
      )}
      <Toolbar>
        <FilterLinks
          path="/invoices"
          filters={FILTERS}
          current={filter}
          counts={{
            open: open.filter((row) => type === "all" || row.kind === type)
              .length,
          }}
          keep={{ ...query, kind: type }}
        />
        <FilterLinks
          path="/invoices"
          param="kind"
          label="Loại hóa đơn"
          filters={[
            { value: "all", label: "Cả hai loại" },
            { value: "monthly", label: "Tiền phòng" },
            { value: "settlement", label: "Thanh lý" },
          ]}
          current={type}
          keep={{ ...query, status: filter }}
        />
        <SearchBox current={search} placeholder="Tìm tên, phòng..." />
      </Toolbar>
      <DataTable
        rows={shown}
        columns={COLUMNS}
        empty="Không có hóa đơn nào."
        actions={(invoice) => <Actions invoice={invoice} editable={editable} />}
      />
    </>
  );
}
