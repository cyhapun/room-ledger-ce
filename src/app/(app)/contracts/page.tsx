import { FilterLinks } from "@/components/filter-links";
import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getDatabase } from "@/db/client";
import { debtByContract } from "@/domain/billing/overview";
import {
  type ContractSummary,
  listContracts,
} from "@/domain/contracts/queries";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { formatDate, formatMoney } from "@/lib/format";
import { ContractStatus } from "./status";

const FILTERS = [
  { value: "active", label: "Còn hiệu lực" },
  { value: "ended", label: "Đã kết thúc" },
] as const;

function names(contract: ContractSummary) {
  return contract.tenants.map(({ fullName }) => fullName).join(", ");
}

function Debt({ amount }: { amount?: number }) {
  return (
    amount !== undefined && (
      <p className="font-semibold">Còn nợ {formatMoney(amount)}</p>
    )
  );
}

function OpenLink({ contract }: { contract: ContractSummary }) {
  return (
    <LinkButton
      href={`/contracts/${contract.id}`}
      aria-label={`Xem hợp đồng phòng ${contract.roomNumber}`}
      variant="outline"
      size="sm"
    >
      Xem
    </LinkButton>
  );
}

export default async function ContractsPage({
  searchParams,
}: PageProps<"/contracts">) {
  const user = await requireUser();
  const { status } = await searchParams;
  const filter = status === "ended" ? "ended" : "active";
  const [contracts, debts] = await Promise.all([
    listContracts(getDatabase(), { ended: filter === "ended" }),
    debtByContract(getDatabase()),
  ]);
  const day = today();

  return (
    <>
      <PageHeader title="Hợp đồng">
        {canWrite(user) && (
          <LinkButton href="/contracts/new">Hợp đồng mới</LinkButton>
        )}
      </PageHeader>
      <FilterLinks path="/contracts" filters={FILTERS} current={filter} />
      {contracts.length === 0 ? (
        <p className="text-muted-foreground">Không có hợp đồng nào.</p>
      ) : (
        <>
          <ul className="space-y-3 md:hidden">
            {contracts.map((contract) => (
              <li key={contract.id}>
                <Card className="gap-2 px-4">
                  <h2 className="font-semibold text-lg">
                    Phòng {contract.roomNumber}
                  </h2>
                  <ContractStatus contract={contract} day={day} />
                  <p>{names(contract)}</p>
                  <Debt amount={debts.get(contract.id)} />
                  <div className="flex items-end justify-between gap-2">
                    <p className="text-muted-foreground text-sm">
                      Tiền thuê {formatMoney(contract.rent)}
                      <br />
                      Bắt đầu {formatDate(contract.startDate)}
                    </p>
                    <OpenLink contract={contract} />
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          <Card className="hidden py-0 md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Phòng</TableHead>
                  <TableHead>Khách thuê</TableHead>
                  <TableHead>Tình trạng</TableHead>
                  <TableHead>Bắt đầu</TableHead>
                  <TableHead className="text-right">Tiền thuê</TableHead>
                  <TableHead className="text-right">Còn nợ</TableHead>
                  <TableHead>
                    <span className="sr-only">Thao tác</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contracts.map((contract) => (
                  <TableRow key={contract.id}>
                    <TableCell className="font-semibold">
                      {contract.roomNumber}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {names(contract)}
                    </TableCell>
                    <TableCell>
                      <ContractStatus contract={contract} day={day} />
                    </TableCell>
                    <TableCell>{formatDate(contract.startDate)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(contract.rent)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {debts.has(contract.id) &&
                        formatMoney(debts.get(contract.id) ?? 0)}
                    </TableCell>
                    <TableCell className="text-right">
                      <OpenLink contract={contract} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </>
      )}
    </>
  );
}
