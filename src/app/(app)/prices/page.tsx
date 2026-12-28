import { ConfirmButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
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
        title="Giá điện nước"
        description="Giá mới không làm thay đổi hóa đơn đã lập."
      />
      {editable && (
        <Card>
          <CardHeader>
            <CardTitle>Thêm giá mới</CardTitle>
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
      <h2 className="font-semibold text-lg">Các mức giá</h2>
      {tariffs.length === 0 ? (
        <p className="text-muted-foreground">
          Chưa có giá nào. Cần có giá trước khi lập hóa đơn điện nước.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {tariffs.map((tariff) => (
            <li key={tariff.id}>
              <Card className="h-full gap-3 px-4">
                <h3 className="font-semibold">
                  Từ tháng {formatPeriod(periodOf(tariff.effectiveFrom))}
                  {" · "}
                  {tariff.roomNumber
                    ? `Riêng phòng ${tariff.roomNumber}`
                    : "Tất cả phòng"}
                </h3>
                <p>
                  Điện {formatMoney(tariff.electricityPrice)}/kWh
                  <br />
                  Nước {formatMoney(tariff.waterFee)}/tháng
                </p>
                {editable && (
                  <ConfirmButton
                    action={deletePrice.bind(null, tariff.id)}
                    label="Xóa"
                    question="Xóa mức giá này?"
                    confirmLabel="Xóa"
                    size="sm"
                  />
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
