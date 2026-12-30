import { expect, it } from "vitest";
import { dueDate } from "@/domain/billing/period";
import { guidanceFor } from "./guidance";
import { fixture, type State, start, step } from "./workflow";

const now = 1000;
const text = (value: string, prior: State = start) =>
  step(prior, { text: value }, now);
const act = (button: State["actions"][number], prior: State) =>
  step(prior, { button }, now);
const bill = (room: number) => text(`Tạo hóa đơn phòng ${room}`);
const preview = () => text("12548", bill(9));
const guides = (state: State) =>
  guidanceFor(state).rules.map((rule) => rule.id);

it("C01 C02 C03 C04 resolve one room before amounts", () => {
  expect(bill(9).status).toBe("reading");
  expect(text("9", text("Tạo hóa đơn"))).toEqual(bill(9));
  expect(text("Tạo hóa đơn phòng 6 và 9").message).toContain("phòng nào trước");
  expect(bill(0).actions).not.toContain("confirm");
});
it("C05 C06 C07 C08 resolve contract and period", () => {
  expect(bill(1).message).toContain("Phòng trống");
  expect(text("Lập hóa đơn phòng 9 tháng 1").message).toContain("tháng và năm");
  expect(text("Tạo hóa đơn phòng 9 tháng 1 năm 2027").status).toBe("reading");
  expect(text("tháng 1/2027", text("Lập hóa đơn phòng 9 tháng 1")).status).toBe(
    "reading",
  );
  expect(dueDate("2027-01-31", "2027-02")).toBe("2027-02-28");
  const early = bill(5);
  expect(early.message).toContain("15/01/2027");
  expect(guides(early)).toContain("Q2");
  expect(act("early", early).actions).not.toContain("confirm");
});
it("C09 C10 C11 C12 preserve existing bills and later readings", () => {
  expect(bill(3).message).toContain("đang chờ thu");
  expect(bill(2).message).toContain("đã thanh toán");
  expect(act("view", bill(2)).actions).not.toContain("confirm");
  expect(bill(6).message).toContain("12/2026");
  const existing = fixture(9);
  const utilities = existing.month.utilities;
  if (!utilities) throw Error("Missing fixture utilities");
  const result = step(
    start,
    { text: "P9 điện 12548 tạo hóa đơn" },
    now,
    () => ({
      ...existing,
      month: {
        ...existing.month,
        utilities: {
          ...utilities,
          next: { period: "2027-02", previousIndex: 12550 },
        },
      },
    }),
  );
  expect(result.message).toContain("12550");
  expect(result.actions).not.toContain("confirm");
});
it("C13 C14 C15 calculate first and normal bills with separate periods", () => {
  expect(bill(4).draft?.lines.map((line) => line.kind)).toEqual([
    "rent",
    "water",
  ]);
  const lines = preview().draft?.lines;
  expect(
    lines?.find((line) => line.kind === "electricity")?.description,
  ).toContain("12/2026");
  expect(lines?.find((line) => line.kind === "water")?.description).toContain(
    "01/2027",
  );
  expect(lines?.some((line) => line.kind === "debt")).toBe(false);
});
it("C16 C17 C18 C19 offer distinct operations and preserve recorded readings", () => {
  expect(text("P9 điện 12548").actions).toEqual(["meter", "invoice", "cancel"]);
  expect(preview().index).toBe(12548);
  expect(bill(7).index).toBe(12520);
  expect(guides(text("P7 điện 12548 lập hóa đơn"))).toContain("D1");
});
it("C20 C21 C22 C23 distinguish falling, zero, unusual and ambiguous usage", () => {
  expect(guides(text("12449", bill(9)))).toContain("Q3");
  expect(text("12450", bill(9)).draft?.total).toBe(2060000);
  expect(text("13548", bill(9)).actions).toEqual(["review", "cancel"]);
  expect(text("12.3", bill(9)).draft).toBeUndefined();
  const dotted = text("12.548", bill(9));
  expect(guides(dotted)).toContain("D2");
  expect(dotted.actions).not.toContain("confirm");
  expect(act("acceptIndex", dotted).draft?.total).toBe(2373600);
  expect(text("không, 12584", dotted).draft?.total).toBe(2488800);
});
it("C24 C25 C26 C27 show safe boundaries, revise and recheck", () => {
  // True vacancy attribution is covered in statistics.test.ts. The rehearsal
  // stops when there is no lease.
  expect(bill(1).draft).toBeUndefined();
  const draft = preview();
  expect(text("nhầm, 12584", draft).draft?.total).toBe(2488800);
  expect(text("ok", draft).status).toBe("preview");
  const changed = step(draft, { button: "confirm" }, now, (room) => ({
    ...fixture(room),
    existing: "paid",
  }));
  expect(changed.status).toBe("blocked");
});
it("C28 C29 C30 reject replay, separate payments and keep the current room", () => {
  // Persisted stale revisions and repeated confirmations are checked in history.test.ts.
  const draft = preview();
  const done = act("confirm", draft);
  expect(act("confirm", done)).toBe(done);
  const payment = text("Chuyển khoản rồi", draft);
  expect(payment.actions).not.toContain("confirm");
  expect(payment.draft).toEqual(draft.draft);
  expect(guides(payment)).toContain("R6");
  const switched = text("lập hóa đơn phòng 6", draft);
  expect(switched.room).toBe(9);
  expect(switched.status).toBe("switch");
});
