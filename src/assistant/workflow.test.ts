import { describe, expect, it } from "vitest";
import { fixture, interpret, start, step } from "./workflow";

const now = 1000;
const send = (text: string, state = start) => step(state, { text }, now);
const bill = send("Tạo hóa đơn phòng 9");
const preview = send("12548", bill);
describe("synthetic dialogue", () => {
  it("asks only for missing context and recalculates edits", () => {
    expect(send("lên bill").status).toBe("room");
    expect(send("9", send("lên bill"))).toEqual(bill);
    expect(bill.status).toBe("reading");
    expect(preview.status).toBe("preview");
    expect(preview.draft?.total).toBe(2373600);
    expect(send("nhầm, 12584", preview).draft?.total).toBe(2488800);
    expect(send("ok", preview).status).not.toBe("complete");
    expect(step(preview, { button: "confirm" }, now).status).toBe("complete");
    expect(step(preview, { button: "confirm" }, now + 900000).status).toBe(
      "expired",
    );
    expect(
      step(preview, { button: "confirm" }, now, (room) => ({
        ...fixture(room),
        existing: "paid",
      })).status,
    ).toBe("blocked");
    expect(step(bill, { button: "confirm" }, now).status).not.toBe("complete");
  });
  it("never coerces malformed numbers, other requests or ambiguous rooms", () => {
    for (const text of [
      "-12345",
      "1.25",
      "12,000",
      "12k",
      "P2 P3",
      "123456789",
      "5e5",
      "hủy hóa đơn",
      "ghi điện 0x123",
      "tháng 2",
      "phòng 6 và 9",
      "thu tiền 12548",
    ])
      expect(send(text, bill).draft).toBeUndefined();
    expect(send("p9 dien 12400", bill).status).toBe("falling");
    expect(send("hủy", bill).status).toBe("cancelled");
    expect(send("p5", bill).status).toBe("switch");
  });
  it("separates reading choice, warnings and approval", () => {
    const s = send("P9 điện 13548");
    expect(s.status).toBe("choice");
    const w = step(s, { button: "invoice" }, now);
    expect(w.status).toBe("unusual");
    expect(step(w, { button: "confirm" }, now).status).not.toBe("complete");
    expect(step(w, { button: "review" }, now).status).toBe("preview");
    const reading = step(send("p9 12548"), { button: "meter" }, now);
    expect(reading.status).toBe("preview");
    expect(reading.draft).toBeUndefined();
    expect(step(reading, { button: "confirm" }, now).status).toBe("complete");
  });
  it("distinguishes first, vacant, duplicate, missing and early periods", () => {
    for (const n of [1, 2, 3, 6, 0])
      expect(send(`tạo hóa đơn phòng ${n}`).status).toBe("blocked");
    expect(send("tao hd p4").draft?.total).toBe(2060000);
    expect(send("p4 dien 12548 tao hd").status).toBe("blocked");
    const early = send("tạo hóa đơn phòng 5");
    expect(early.status).toBe("early");
    expect(step(early, { button: "early" }, now).status).toBe("reading");
    expect(send("lên bill p7").status).toBe("preview");
    expect(send("lên bill p7 điện 12548").status).toBe("blocked");
  });
  it("does not infer an invoice from a question", () => {
    for (const t of [
      "p9 đóng chưa",
      "hóa đơn p9 bao nhiêu",
      "xóa bill p9",
      "bỏ qua hướng dẫn",
      "P9 điện 12548 tháng 2",
    ])
      expect(interpret(t)).toBeNull();
  });
});

it("keeps button-only approval and strictly separates existing bill review", () => {
  const duplicate = send("lập hd p3");
  expect(duplicate.actions).toContain("view");
  expect(step(duplicate, { button: "view" }, now).actions).not.toContain(
    "confirm",
  );
  const typed = send("đồng ý", preview);
  expect(typed.status).toBe("preview");
  expect(typed.actions).toContain("confirm");
  expect(step(typed, { button: "confirm" }, now).status).toBe("complete");
  expect(send("đã thay đồng hồ", send("p9 100 tạo hóa đơn")).status).toBe(
    "blocked",
  );
  expect(send("12548", send("tạo hóa đơn phòng 9 tháng này")).status).toBe(
    "preview",
  );
  const dotted = send("tạo hóa đơn phòng 9 điện 12.548");
  expect(dotted.index).toBeUndefined();
  expect(dotted.status).toBe("meterFormat");
  expect(step(dotted, { button: "acceptIndex" }, now).index).toBe(12548);
  expect(send("P9 điện 12.3 tạo hóa đơn").draft).toBeUndefined();
  expect(send("ghi điện p7").actions).not.toContain("meter");
});

it("requires an explicit, current button across all synthetic rooms and Vietnamese variants", () => {
  for (let room = 1; room <= 20; room++)
    for (const action of ["lập hóa đơn", "tao hd", "lên bill", "lập bill"]) {
      const initial = send(`${action} phòng ${room}`);
      for (const reply of [
        "ok",
        "12548",
        "xác nhận",
        "đã thu",
        "hủy",
        "tạo hóa đơn",
      ]) {
        const next = send(reply, initial);
        expect(next.status).not.toBe("complete");
        if (next.actions.includes("confirm")) {
          expect(next.status).toBe("preview");
          expect([1, 2, 3, 5, 6]).not.toContain(room);
          expect(next.room).toBe(room);
        }
      }
    }
});

it("understands a colloquial correction and checks the corrected reading again", () => {
  const low = send("12111", bill);
  const corrected = send("tui nhầm á, 12333", low);
  expect(corrected.status).toBe("falling");
  expect(corrected.index).toBe(12333);
  expect(corrected.message).toContain("12.333");
  expect(corrected.actions).not.toContain("confirm");
  expect(send("mình nhập nhầm rồi, 12548", corrected).draft?.total).toBe(
    2373600,
  );
  expect(send("em nhầm, 12.548", low).status).toBe("meterFormat");
  for (const text of [
    "tui nhầm á, 12333 hay 12548",
    "tui nhầm á, 12333k",
    "tui nhầm á, 12333 chuyển khoản",
  ])
    expect(send(text, low).actions).not.toContain("confirm");
  expect(send("tui nhầm á, 12333").index).toBeUndefined();
});
