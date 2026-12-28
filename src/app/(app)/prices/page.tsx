import { Droplets, Plus, Tag, Zap } from "lucide-react";
import { ConfirmButton } from "@/components/form";
import { PeriodLabel } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { addMonths, formatPeriod, periodOf } from "@/domain/billing/period";
import { listRooms } from "@/domain/rooms/service";
import { listTariffs } from "@/domain/tariffs/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { deletePrice } from "./actions";
import { PriceForm } from "./price-form";

function Price({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="flex items-center gap-2 text-muted-foreground">
        {icon}
        {label}
      </dt>
      <dd className="font-bold tabular-nums">{value}</dd>
    </div>
  );
}

export default async function PricesPage() {
  const editable = canWrite(await requireUser());
  const [tariffs, rooms] = await Promise.all([
    listTariffs(getDatabase()),
    listRooms(getDatabase(), { archived: false }),
  ]);
  const currentPeriod = periodOf(today());
  const periods = Array.from({ length: 16 }, (_, index) => {
    const value = addMonths(currentPeriod, 3 - index);
    return { value, label: `Tháng ${formatPeriod(value)}` };
  });

  return (
    <>
      <PageHeader
        icon={Tag}
        title="Giá điện nước"
        description="Giá mới không làm thay đổi hóa đơn đã lập."
      />
      {editable && (
        <Card>
          <CardHeader>
            <CardTitle>
              <Plus aria-hidden /> Thêm giá mới
            </CardTitle>
          </CardHeader>
          <CardContent>
            <PriceForm
              rooms={rooms.map(({ id, number }) => ({
                value: id,
                label: `Riêng phòng ${number}`,
              }))}
              periods={periods}
              currentPeriod={currentPeriod}
            />
          </CardContent>
        </Card>
      )}
      <h2 className="font-bold text-lg">Các mức giá</h2>
      {tariffs.length === 0 ? (
        <p className="text-muted-foreground">
          Chưa có giá nào. Cần có giá trước khi lập hóa đơn điện nước.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {tariffs.map((tariff) => (
            <li key={tariff.id}>
              <Card className="h-full gap-3 border-l-4 border-l-blue-500 px-5">
                <h3 className="flex flex-wrap items-center justify-between gap-2">
                  <PeriodLabel>
                    Từ tháng {formatPeriod(periodOf(tariff.effectiveFrom))}
                  </PeriodLabel>
                  <Badge variant={tariff.roomNumber ? "warning" : "secondary"}>
                    {tariff.roomNumber
                      ? `Riêng phòng ${tariff.roomNumber}`
                      : "Tất cả phòng"}
                  </Badge>
                </h3>
                <dl className="space-y-2">
                  <Price
                    icon={
                      <Zap className="size-4 fill-amber-400 text-amber-500" />
                    }
                    label="Điện"
                    value={`${formatMoney(tariff.electricityPrice)}/kWh`}
                  />
                  <Price
                    icon={<Droplets className="size-4 text-cyan-600" />}
                    label="Nước"
                    value={`${formatMoney(tariff.waterFee)}/tháng`}
                  />
                </dl>
                {editable && (
                  <div>
                    <ConfirmButton
                      action={deletePrice.bind(null, tariff.id)}
                      label="Xóa"
                      question={`Xóa giá ${tariff.roomNumber ? `riêng phòng ${tariff.roomNumber}` : "cho tất cả phòng"} từ tháng ${formatPeriod(periodOf(tariff.effectiveFrom))}?`}
                      confirmLabel="Xóa"
                      size="sm"
                    />
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
