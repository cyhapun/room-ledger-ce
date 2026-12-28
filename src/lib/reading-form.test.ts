import { expect, it } from "vitest";
import { draftMonthlyInvoice } from "@/domain/billing/draft";
import { previewInvoice, readCorrection, readReading } from "./reading-form";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    data.set(name, value);
  }
  return data;
}

const month = {
  rent: 2000000,
  period: "2027-06",
  utilities: {
    usedIn: "2027-05",
    previousIndex: 1000,
    electricityPrice: 3000,
    waterFee: 50000,
    usualUsage: null,
  },
};

it("previews the submitted meter fields and names a missing replacement reading", () => {
  const data = form({
    currentIndex: "20",
    meterReplaced: "on",
    newStartIndex: "5",
  });
  const preview = () =>
    previewInvoice(() => draftMonthlyInvoice(month, readReading(data)));
  expect(preview().error).toContain("Số cuối của công tơ cũ");
  data.set("finalIndex", "999");
  expect(preview().error).toContain("nhỏ hơn");
  data.set("finalIndex", "1.005");
  expect(preview().draft?.total).toBe(2110000);
  data.delete("meterReplaced");
  expect(preview().error).toContain("nhỏ hơn");
  data.set("currentIndex", "100000000");
  expect(preview().error).toContain("quá lớn");
});

it("does not replace a malformed correction with the old amount", () => {
  const data = form({ currentIndex: "1.050", rent: "2.5" });
  const preview = () => previewInvoice(() => readCorrection(data));
  expect(preview().draft).toBeUndefined();
  expect(preview().error).toContain("Tiền phòng");
  data.set("rent", "2.500.000");
  expect(preview().draft).toEqual({ currentIndex: 1050, rent: 2500000 });
  expect(() =>
    previewInvoice(() => {
      throw new Error("unexpected");
    }),
  ).toThrow("unexpected");
});
