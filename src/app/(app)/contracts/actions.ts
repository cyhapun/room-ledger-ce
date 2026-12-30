"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDatabase } from "@/db/client";
import { MAX_METER_INDEX } from "@/domain/billing/reading";
import { addPhoto, removePhoto } from "@/domain/contracts/photos";
import {
  addOccupant,
  createContract,
  removeOccupant,
  renewContract,
  updateContract,
} from "@/domain/contracts/service";
import {
  nationalIdSchema,
  phoneSchema,
  withNewTenants,
} from "@/domain/tenants/service";
import { requirePermission } from "@/lib/auth/session";
import {
  type FormState,
  optional,
  requiredText,
  submitForm,
  wholeNumber,
} from "@/lib/forms";
import { finish, leaveNotice } from "@/lib/notice";
import { getVault } from "@/lib/vault";

const DATE_ERROR = "Cần chọn ngày";

/** The rest can be added later on the page of the tenant. */
const newTenantForm = z
  .object({
    fullName: requiredText(100),
    phone: optional(phoneSchema),
    nationalId: optional(nationalIdSchema),
  })
  .transform(({ fullName, phone, nationalId }) => ({
    fullName,
    phone: phone ?? undefined,
    nationalId: nationalId ?? undefined,
    gender: null,
    birthYear: null,
  }));

const termsForm = z.object({
  rent: wholeNumber(),
  deposit: wholeNumber(),
  agreedDeposit: wholeNumber(),
  plannedEndDate: optional(z.iso.date(DATE_ERROR)),
});

const startForm = z.object({
  roomId: z.uuid("Cần chọn phòng"),
  startDate: z.iso.date(DATE_ERROR),
  startMeterIndex: wholeNumber(MAX_METER_INDEX),
  handoverReason: z
    .enum(
      ["", "Điện phòng trống", "Thay công tơ", "Đã đối chiếu lại chỉ số"],
      "Chọn lý do chênh lệch",
    )
    .optional()
    .transform((value) => value || undefined),
});

/** Fields named `newTenants.<row>.<field>`, by row. */
const NEW_TENANT_FIELD = /^newTenants\.(\d+)\.(\w+)$/;

function readPeople(formData: FormData) {
  const newTenants: Record<string, Record<string, unknown>> = {};
  for (const [name, value] of formData) {
    const [, row, field] = NEW_TENANT_FIELD.exec(name) ?? [];
    if (row) {
      newTenants[row] = { ...newTenants[row], [field]: value };
    }
  }
  const { tenantIds, ...people } = z
    .object({
      tenantIds: z.array(z.uuid()),
      newTenants: z.record(z.string(), newTenantForm),
    })
    .refine(
      (people) =>
        people.tenantIds.length + Object.keys(people.newTenants).length > 0,
      { path: ["tenantIds"], error: "Cần chọn ít nhất một khách thuê" },
    )
    .parse({ tenantIds: formData.getAll("tenantIds"), newTenants });
  return { tenantIds, newTenants: Object.values(people.newTenants) };
}

export async function addContract(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const actor = { id: user.id, source: "ui" as const };
    const values = termsForm
      .extend(startForm.shape)
      .parse(Object.fromEntries(formData));
    const { tenantIds, newTenants } = readPeople(formData);
    const { id } = await withNewTenants(
      getDatabase(),
      getVault(),
      actor,
      newTenants,
      (tx, newIds) =>
        createContract(tx, actor, {
          ...values,
          tenantIds: [...tenantIds, ...newIds],
        }),
    );
    return finish(`/contracts/${id}`, "Đã tạo hợp đồng");
  });
}

export async function changeContract(
  id: string,
  version: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const actor = { id: user.id, source: "ui" as const };
    const values = termsForm
      .extend(startForm.partial().shape)
      .parse(Object.fromEntries(formData));
    const { tenantIds, newTenants } = readPeople(formData);
    await withNewTenants(
      getDatabase(),
      getVault(),
      actor,
      newTenants,
      (tx, newIds) =>
        updateContract(
          tx,
          actor,
          id,
          {
            ...values,
            tenantIds: [...tenantIds, ...newIds],
          },
          version,
        ),
    );
    return finish(`/contracts/${id}`, "Đã lưu hợp đồng");
  });
}

/** The page stays open, so that the next contract can be renewed. */
export async function renew(
  id: string,
  expectedEnd: string | null,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const plannedEndDate = formData.has("withoutEnd")
      ? null
      : z
          .object({ plannedEndDate: z.iso.date(DATE_ERROR) })
          .parse(Object.fromEntries(formData)).plannedEndDate;
    await renewContract(
      getDatabase(),
      { id: user.id, source: "ui" },
      id,
      plannedEndDate,
      expectedEnd,
    );
    await leaveNotice(
      plannedEndDate ? "Đã gia hạn hợp đồng" : "Hợp đồng không hẹn ngày",
    );
    refresh();
    return {};
  });
}

/** Adds someone new to the room. The page they were added from stays open. */
export async function addPerson(
  contractId: string,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const actor = { id: user.id, source: "ui" as const };
    const values = Object.fromEntries(formData);
    const person = newTenantForm.parse(values);
    const { relation } = z
      .object({ relation: optional(z.string().max(50, "Tối đa 50 ký tự")) })
      .parse(values);
    await withNewTenants(
      getDatabase(),
      getVault(),
      actor,
      [person],
      (tx, [tenantId]) =>
        addOccupant(tx, actor, contractId, { tenantId, relation }),
    );
    await leaveNotice("Đã thêm người ở");
    refresh();
    return {};
  });
}

export async function removePerson(
  contractId: string,
  tenantId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    await removeOccupant(
      getDatabase(),
      { id: user.id, source: "ui" },
      contractId,
      tenantId,
    );
    await leaveNotice("Đã ghi là chuyển đi");
    refresh();
    return {};
  });
}

export async function uploadPhoto(
  contractId: string,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const photo = z.instanceof(File).parse(formData.get("photo"));
    await addPhoto(
      getDatabase(),
      getVault(),
      { id: user.id, source: "ui" },
      contractId,
      new Uint8Array(await photo.arrayBuffer()),
    );
    await leaveNotice("Đã thêm ảnh hợp đồng");
    refresh();
    return {};
  });
}

export async function takeOffPhoto(
  contractId: string,
  photoId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    await removePhoto(
      getDatabase(),
      { id: user.id, source: "ui" },
      contractId,
      photoId,
    );
    await leaveNotice("Đã gỡ ảnh");
    refresh();
    return {};
  });
}
