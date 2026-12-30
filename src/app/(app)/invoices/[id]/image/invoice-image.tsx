import { renderSVG } from "uqr";
import { invoiceDisplayAmount } from "@/domain/billing/calculate";
import type { findInvoice } from "@/domain/billing/overview";
import { formatPeriod } from "@/domain/billing/period";
import { type BankAccount, vietQr } from "@/domain/billing/vietqr";
import { vietnamDate } from "@/lib/dates";
import { formatDate, formatMoney } from "@/lib/format";
import { breakdown } from "../../breakdown";
import { lineDetail } from "../../lines";

type Invoice = NonNullable<Awaited<ReturnType<typeof findInvoice>>>;
type Bank = BankAccount & { bankName: string; holder: string };

export const WIDTH = 540;
const PADDING = 28;
const HEADER = 104;
const INFO = 116;
const LINE = 44;
const DETAIL = 20;
const SUMMARY = 34;
const TOTAL = 104;
const DEBT = 32;
const QR = 220;
const BANK = 132;

/** Long names and descriptions stay on one line. */
const oneLine = (width: number) =>
  ({
    width,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  }) as const;

const BLUE = "#2563eb";
const GRAY = "#526077";
const BORDER = "#dbe2ec";

function displayedReading(invoice: Invoice) {
  return invoice.lines.filter((line) => line.kind === "electricity").length > 1
    ? null
    : invoice.reading;
}

/** The image format has a fixed height, so every part has a known one. */
export function imageHeight(invoice: Invoice, hasBank: boolean): number {
  const { rows, groups } = breakdown(invoice);
  const lines = groups
    .flatMap((group) => group.lines)
    .map(
      (line) =>
        LINE + (lineDetail(line, displayedReading(invoice)) ? DETAIL : 0),
    )
    .reduce((sum, height) => sum + height, 0);
  return (
    HEADER +
    PADDING * 2 +
    INFO +
    (rows.length + groups.length + noteRows(invoice).length) * SUMMARY +
    lines +
    summary(invoice).length * SUMMARY +
    TOTAL +
    (invoice.otherDebt > 0 ? DEBT : 0) +
    (hasBank && invoice.due > 0 ? QR + BANK : 0)
  );
}

function noteRows(invoice: Invoice) {
  if (!invoice.note) return [];
  // Preserve words while reserving a predictable height for long unbroken text.
  const words = `Ghi chú: ${invoice.note}`.normalize("NFC").split(/\s+/u);
  const rows: string[] = [];
  for (const word of words) {
    const last = rows.at(-1);
    if (last && Array.from(`${last} ${word}`).length <= 30) {
      rows[rows.length - 1] = `${last} ${word}`;
    } else {
      rows.push(...(word.match(/.{1,30}/gu) ?? []));
    }
  }
  return rows;
}
function summary(invoice: Invoice): [string, string][] {
  const rows: [string, string][] = [];
  if (invoice.due === 0 && invoice.movedToSettlement === 0) return rows;
  if (invoice.paid !== 0 || invoice.movedToSettlement > 0) {
    rows.push([
      invoice.total < 0 ? "Tổng trả khách" : "Tổng cộng",
      formatMoney(Math.abs(invoice.total)),
    ]);
  }
  if (invoice.paid > 0) {
    rows.push(["Đã thu", formatMoney(invoice.paid)]);
  }
  if (invoice.paid < 0) {
    rows.push(["Đã trả khách", formatMoney(-invoice.paid)]);
  }
  if (invoice.movedToSettlement > 0) {
    rows.push(["Chuyển sang thanh lý", formatMoney(invoice.movedToSettlement)]);
  }
  return rows;
}

function totalLabel(invoice: Invoice): string {
  if (invoice.due < 0) {
    return "Trả lại khách";
  }
  if (invoice.movedToSettlement > 0) {
    return "Còn phải trả ở hóa đơn này";
  }
  if (invoice.due === 0 && invoice.total < 0) return "Đã trả khách";
  return invoice.due === 0 ? "Đã thanh toán đủ" : "Cần thanh toán";
}

// The image library lays out with flexbox only. Sizes are multiplied by
// `scale` to stay sharp on phones.
export function InvoiceImage({
  invoice,
  bank,
  scale,
}: {
  invoice: Invoice;
  bank: Bank | null;
  scale: number;
}) {
  const { rows, groups } = breakdown(invoice);
  const px = (value: number) => value * scale;
  const { contract } = invoice;
  const settlement = invoice.kind === "settlement";
  const info: [string, string][] = [
    ["Người thuê", contract.tenants[0]?.fullName ?? ""],
    ["Phòng", contract.roomNumber],
    ["Ngày lập", formatDate(vietnamDate(invoice.issuedAt))],
  ];
  const amount = invoiceDisplayAmount(invoice);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        backgroundColor: "white",
        color: "#0f172a",
        fontFamily: "Inter latin, Inter vietnamese",
        fontSize: px(16),
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: px(HEADER),
          backgroundColor: BLUE,
          color: "white",
        }}
      >
        <div style={{ fontSize: px(24), fontWeight: 700 }}>
          {settlement ? "THANH LÝ HỢP ĐỒNG" : "HÓA ĐƠN TIỀN TRỌ"}
        </div>
        <div>{`Tháng ${formatPeriod(invoice.period)}`}</div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          padding: px(PADDING),
        }}
      >
        <div
          style={{ display: "flex", flexDirection: "column", height: px(INFO) }}
        >
          {info.map(([label, value]) => (
            <div key={label} style={{ display: "flex", height: px(32) }}>
              <div style={{ width: px(110), color: GRAY }}>{label}</div>
              <div style={{ ...oneLine(px(370)), fontWeight: 700 }}>
                {value}
              </div>
            </div>
          ))}
        </div>
        {rows.map(([label, value]) => (
          <div
            key={label}
            style={{
              display: "flex",
              height: px(SUMMARY),
              justifyContent: "space-between",
              color: GRAY,
            }}
          >
            <div>{label}</div>
            <div>{value}</div>
          </div>
        ))}
        {groups.map((group) => (
          <div
            key={group.title}
            style={{ display: "flex", flexDirection: "column" }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                color: BLUE,
                height: px(SUMMARY),
                fontWeight: 700,
              }}
            >
              <div>{group.title}</div>
              {settlement ? <div>{formatMoney(group.subtotal)}</div> : null}
            </div>
            {group.lines.map((line) => {
              const detail = lineDetail(line, displayedReading(invoice));
              return (
                <div
                  key={line.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    height: px(LINE + (detail ? DETAIL : 0)),
                    borderTop: `${px(1)}px solid ${BORDER}`,
                  }}
                >
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    <div style={oneLine(px(360))}>{line.description}</div>
                    {detail ? (
                      <div
                        style={{
                          ...oneLine(px(360)),
                          color: GRAY,
                          fontSize: px(13),
                        }}
                      >
                        {detail}
                      </div>
                    ) : null}
                  </div>
                  <div>{formatMoney(line.amount)}</div>
                </div>
              );
            })}
          </div>
        ))}
        {noteRows(invoice).map((note, index) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: Static image rows keep their order.
            key={`note-${index}-${note}`}
            style={{ height: px(SUMMARY), color: GRAY }}
          >
            {note}
          </div>
        ))}
        {summary(invoice).map(([label, value]) => (
          <div
            key={label}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              height: px(SUMMARY),
              borderTop: `${px(1)}px solid ${BORDER}`,
              color: GRAY,
            }}
          >
            <div>{label}</div>
            <div>{value}</div>
          </div>
        ))}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            height: px(TOTAL),
            borderTop: `${px(2)}px solid ${BLUE}`,
            color: BLUE,
          }}
        >
          <div>{totalLabel(invoice)}</div>
          <div style={{ fontSize: px(34), fontWeight: 700 }}>
            {formatMoney(amount)}
          </div>
        </div>
        {invoice.otherDebt > 0 ? (
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              height: px(DEBT),
              color: GRAY,
            }}
          >
            {`Chưa gồm ${formatMoney(invoice.otherDebt)} còn nợ ở hóa đơn khác`}
          </div>
        ) : null}
        {bank && invoice.due > 0 ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
            }}
          >
            {/* biome-ignore lint/performance/noImgElement: drawn into a PNG */}
            <img
              alt=""
              width={px(QR)}
              height={px(QR)}
              src={qrImage(bank, invoice)}
            />
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                height: px(BANK),
              }}
            >
              <div style={{ color: GRAY }}>Quét mã bằng ứng dụng ngân hàng</div>
              <div>{bank.bankName}</div>
              <div style={{ fontSize: px(20), fontWeight: 700 }}>
                {bank.accountNumber}
              </div>
              <div>{bank.holder}</div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function qrImage(bank: Bank, invoice: Invoice): string {
  const text = vietQr(bank, {
    amount: invoice.due,
    description: `Tien phong ${invoice.contract.roomNumber} thang ${formatPeriod(invoice.period)}`,
  });
  const svg = renderSVG(text, { ecc: "M", border: 2 });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
