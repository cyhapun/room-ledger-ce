import { expect, it } from "vitest";
import { vietQr } from "./vietqr";

it("matches the example of the NAPAS specification", () => {
  const account = { bankCode: "970403", accountNumber: "0011012345678" };
  expect(vietQr(account)).toBe(
    "00020101021138570010A00000072701270006970403011300110123456780208QRIBFTTA53037045802VN63049E6F",
  );
});

it("holds the amount and an unaccented description", () => {
  const text = vietQr(
    { bankCode: "970403", accountNumber: "0011012345678" },
    { amount: 2_400_000, description: "Tiền phòng Đ1, tháng 06/2027" },
  );
  expect(text).toContain("54072400000");
  expect(text).toContain("0827Tien phong d1 thang 06 2027");
  expect(text).toMatch(/^000201010212/);
});
