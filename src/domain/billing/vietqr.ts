export type BankAccount = {
  /** The six-digit code of the bank, such as 970436 for Vietcombank. */
  bankCode: string;
  accountNumber: string;
};

/**
 * The text of a VietQR code (EMVCo format, NAPAS transfer to an account), which
 * fills in the account, the amount and the description in a banking app.
 */
export function vietQr(
  { bankCode, accountNumber }: BankAccount,
  transfer?: { amount: number; description: string },
): string {
  const account = field("00", bankCode) + field("01", accountNumber);
  const content = [
    field("00", "01"),
    // 12 marks a code made for one transfer.
    field("01", transfer ? "12" : "11"),
    field(
      "38",
      field("00", "A000000727") +
        field("01", account) +
        field("02", "QRIBFTTA"),
    ),
    field("53", "704"),
    transfer ? field("54", String(transfer.amount)) : "",
    field("58", "VN"),
    transfer ? field("62", field("08", plainText(transfer.description))) : "",
    "6304",
  ].join("");
  return content + checksum(content);
}

function field(id: string, value: string): string {
  return id + String(value.length).padStart(2, "0") + value;
}

/** Banks accept only unaccented letters, digits and spaces. */
function plainText(text: string): string {
  return text
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .replace(/[^0-9a-z]+/gi, " ")
    .slice(0, 50)
    .trim();
}

/** CRC-16/CCITT-FALSE, as the EMVCo format asks for. */
function checksum(text: string): string {
  let crc = 0xffff;
  for (const byte of Buffer.from(text, "ascii")) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}
