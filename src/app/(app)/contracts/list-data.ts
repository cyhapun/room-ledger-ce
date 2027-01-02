import { ledgerView } from "@/assistant/guest-view";
import { paymentStatuses } from "@/domain/billing/overview";
import { addMonths, periodOf } from "@/domain/billing/period";
import { monthlyElectricityByContract } from "@/domain/billing/queries";
import { listContracts } from "@/domain/contracts/queries";
import type { CurrentUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { matches } from "@/lib/search";

export async function contractListData(
  user: CurrentUser,
  ended: boolean,
  search: string,
) {
  const day = today();
  const previousMonth = addMonths(periodOf(day), -1);
  return ledgerView(user, async (db) => {
    const contracts = await listContracts(db, { ended });
    const shown = contracts.filter(({ roomNumber, tenants }) =>
      matches(search, roomNumber, ...tenants.map(({ fullName }) => fullName)),
    );
    const statuses = await paymentStatuses(db, shown, day);
    const electricity = await monthlyElectricityByContract(
      db,
      shown.map(({ id }) => id),
      previousMonth,
    );
    return { contracts, shown, statuses, electricity, day, previousMonth };
  });
}
