import { expect, it } from "vitest";
import { privateContactReply } from "./contact";

const tenant = {
  alias: "@ref_0_1",
  kind: "tenant",
  entityId: "fixture-tenant",
  room: 9,
};

it("handles a contact request locally and emits only the tenant link target", () => {
  expect(
    privateContactReply("Cho xem CCCD và SĐT của @ref_0_1?", [tenant]),
  ).toEqual({
    localContact: true,
    contactTenantId: "fixture-tenant",
    answer: expect.any(String),
  });
});

it("asks for a matching mention and leaves ordinary ledger questions alone", () => {
  expect(
    privateContactReply("địa chỉ khách này?", [tenant])?.contactTenantId,
  ).toBeUndefined();
  expect(privateContactReply("hóa đơn của @ref_0_1", [tenant])).toBeUndefined();
});
