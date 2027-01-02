import { formatPeriod } from "@/domain/billing/period";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import type { contractListData } from "../list-data";
import { paymentLabel } from "../status";

const WIDTHS = [72, 250, 112, 112, 176, 115, 115, 152];
export const WIDTH = 1168;
const HEADINGS = [
  "Phòng",
  "Khách thuê",
  "Tiền thuê",
  "Cọc đã nhận",
  "Thời hạn",
  "Chỉ số điện",
  "Tiêu thụ",
  "Tình trạng",
];

type Data = Awaited<ReturnType<typeof contractListData>>;

export function imageRows({ shown, electricity, statuses }: Data) {
  return shown.map((contract) => {
    const reading = electricity.get(contract.id);
    const status = statuses.get(contract.id);
    const end = contract.endedOn ?? contract.plannedEndDate;
    return [
      [contract.roomNumber],
      contract.tenants.length
        ? contract.tenants.map(({ fullName }) => fullName.normalize("NFC"))
        : ["Chưa rõ khách thuê"],
      [formatMoney(contract.rent)],
      [formatMoney(contract.deposit)],
      [formatDate(contract.startDate), end ? formatDate(end) : "—"],
      [reading ? formatNumber(reading.index) : "—"],
      [reading ? `${formatNumber(reading.usage)} kWh` : "—"],
      [status ? paymentLabel(status) : "—"],
    ];
  });
}

/** Width permits normal Vietnamese names to fit. Long words can wrap. */
function lineCount(cell: string[], column: number) {
  const chars = Math.floor(WIDTHS[column] / 9);
  return cell.reduce(
    (sum, line) => sum + Math.max(1, Math.ceil(line.length / chars)),
    0,
  );
}
function rowHeight(row: string[][]) {
  return Math.max(...row.map(lineCount)) * 21 + 18;
}
export function imageHeight(rows: string[][][]) {
  return 188 + rows.reduce((height, row) => height + rowHeight(row), 0);
}

export function ContractListImage({
  data,
  logo,
  ended,
  rows,
}: {
  data: Data;
  logo: string;
  ended: boolean;
  rows: string[][][];
}) {
  const { previousMonth, day } = data;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#fff",
        color: "#172336",
        padding: 32,
        fontSize: 15,
        fontFamily: "Inter latin, Inter vietnamese",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          height: 68,
          marginBottom: 14,
        }}
      >
        {/* biome-ignore lint/performance/noImgElement: ImageResponse needs a plain embedded image */}
        <img src={logo} alt="" width={52} height={52} />
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 27, fontWeight: 700, color: "#1d4ed8" }}>
            Danh sách hợp đồng
          </span>
          <span style={{ color: "#475569" }}>
            {ended ? "Đã kết thúc" : "Đang thuê"} · {rows.length} hợp đồng ·
            Điện tháng {formatPeriod(previousMonth)} · Xuất ngày{" "}
            {formatDate(day)}
          </span>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          background: "#eaf1ff",
          minHeight: 42,
          alignItems: "center",
          fontWeight: 700,
        }}
      >
        {HEADINGS.map((title, i) => (
          <div
            key={title}
            style={{ display: "flex", width: WIDTHS[i], padding: "0 8px" }}
          >
            {title}
          </div>
        ))}
      </div>
      {rows.map((row, i) => (
        <div
          key={data.shown[i].id}
          style={{
            display: "flex",
            height: rowHeight(row),
            alignItems: "center",
            background: i % 2 ? "#f7f9fc" : "#fff",
            borderBottom: "1px solid #dbe2ec",
          }}
        >
          {row.map((cell, col) => (
            <div
              key={HEADINGS[col]}
              style={{
                display: "flex",
                flexDirection: "column",
                width: WIDTHS[col],
                padding: "0 8px",
                lineHeight: "21px",
                wordBreak: "break-word",
                whiteSpace: "pre-wrap",
              }}
            >
              {cell.join("\n")}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
