import { getDatabase } from "@/db/client";
import { listRooms } from "@/domain/rooms/service";
import { listTenants } from "@/domain/tenants/service";
import { getVault } from "@/lib/vault";

/** Rooms and tenants to choose from. The end of the ID tells namesakes apart. */
export async function contractOptions() {
  const [rooms, tenants] = await Promise.all([
    listRooms(getDatabase(), { archived: false }),
    listTenants(getDatabase(), getVault(), { archived: false }),
  ]);
  return {
    rooms: rooms.map(({ id, number, status, listPrice, meterIndex }) => ({
      id,
      label: `Phòng ${number}${status === "empty" ? "" : " (đang có hợp đồng)"}`,
      listPrice,
      meterIndex,
    })),
    tenants: tenants.map(({ id, fullName, nationalId }) => ({
      id,
      fullName: nationalId ? `${fullName} (CCCD ${nationalId})` : fullName,
    })),
  };
}
