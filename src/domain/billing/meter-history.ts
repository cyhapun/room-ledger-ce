import { eq } from "drizzle-orm";

import type { Database } from "@/db/client";
import { contracts, rooms } from "@/db/schema";
import { periodOf } from "./period";
import { listReadings } from "./statistics";

export async function meterHistory(db: Database, during?: string) {
  const [readings, leases] = await Promise.all([
    listReadings(db, during),
    db
      .select({
        id: contracts.id,
        handover: contracts.handover,
        roomNumber: rooms.number,
        startDate: contracts.startDate,
        endedOn: contracts.endedOn,
        startIndex: contracts.startMeterIndex,
      })
      .from(contracts)
      .innerJoin(rooms, eq(rooms.id, contracts.roomId)),
  ]);
  const byId = new Map(leases.map((l) => [l.id, l]));
  const starts = leases
    .filter((l) => !during || l.startDate.startsWith(during))
    .map((lease) => {
      const prior = lease.handover;
      const vacancy = prior?.reason === "Điện phòng trống";
      const difference = prior ? lease.startIndex - prior.previousIndex : 0;
      return {
        id: lease.id,
        roomNumber: lease.roomNumber,
        period: periodOf(lease.startDate),
        day: lease.startDate,
        leaseStart: lease.startDate,
        order: 0,
        event: "Nhận phòng",
        previousIndex: prior?.previousIndex ?? null,
        currentIndex: lease.startIndex,
        usage: null,
        needsReview: vacancy && difference < 0,
        replacedMeterUsage: 0,
        note:
          vacancy && difference >= 0
            ? `Chủ trọ chịu ${difference} kWh khi phòng trống`
            : prior?.reason,
      };
    });
  const billed = readings.map((reading) => {
    const lease = byId.get(reading.contractId ?? "");
    const closing = reading.kind === "settlement";
    return {
      ...reading,
      day: closing ? lease?.endedOn : null,
      leaseStart: lease?.startDate ?? "",
      order: closing ? 2 : 1,
      event: closing ? "Trả phòng" : "Định kỳ",
      note: undefined,
    };
  });
  return [...starts, ...billed].sort(
    (a, b) =>
      b.period.localeCompare(a.period) ||
      a.roomNumber.localeCompare(b.roomNumber, "vi", { numeric: true }) ||
      b.leaseStart.localeCompare(a.leaseStart) ||
      b.order - a.order,
  );
}
