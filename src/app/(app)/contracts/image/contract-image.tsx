import type { CSSProperties } from "react";
import { depositShortfall } from "@/domain/billing/calculate";
import { formatPeriod } from "@/domain/billing/period";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import type { contractListData } from "../list-data";
import { paymentBadgeDetails, termBadgeDetails } from "../status";

const COLUMNS = [
  ["Khách thuê", 300, "flex-start"],
  ["Phòng", 76, "center"],
  ["Tiền thuê", 136, "flex-end"],
  ["Cọc đã nhận", 144, "flex-end"],
  ["Chỉ số điện tháng trước", 208, "flex-end"],
  ["Tiêu thụ tháng trước", 196, "flex-end"],
  ["Tình trạng", 205, "center"],
  ["Thời hạn", 162, "flex-start"],
] as const;
export const WIDTH = 64 + COLUMNS.reduce((sum, [, width]) => sum + width, 0);
const FRAME_HEIGHT = 174;

const PALETTES = {
  light: {
    background: "#f4f7fb",
    card: "#ffffff",
    header: "#f8fafc",
    text: "#0f172a",
    muted: "#526077",
    border: "#e2e8f0",
    start: "#04714f",
    end: "#b51b1b",
    amber: "#a34a08",
    secondary: ["#dbeafe", "#1e40af", "#bfdbfe"],
    warning: ["#fef3c7", "#78350f", "#fde68a"],
    destructive: ["#fee2e2", "#991b1b", "#fecaca"],
    success: ["#d1fae5", "#065f46", "#a7f3d0"],
    quiet: ["#f1f5f9", "#334155", "#e2e8f0"],
    avatar: ["#dbeafe", "#1d4ed8"],
  },
  dark: {
    background: "#0b1120",
    card: "#151e2e",
    header: "#1b2638",
    text: "#e6ebf4",
    muted: "#a3b2c8",
    border: "#2a3850",
    start: "#6ee7b7",
    end: "#fca5a5",
    amber: "#fcd34d",
    secondary: ["#1b3157", "#bfdbfe", "#274679"],
    warning: ["#40300f", "#fde68a", "#5c4614"],
    destructive: ["#4a1f26", "#fecaca", "#6a2b33"],
    success: ["#0f3a30", "#a7f3d0", "#185244"],
    quiet: ["#243146", "#cbd5e1", "#34445d"],
    avatar: ["#1b3157", "#93c5fd"],
  },
};
type Data = Awaited<ReturnType<typeof contractListData>>;
type Palette = (typeof PALETTES)[keyof typeof PALETTES];

export function imageRows({ shown, electricity, statuses, day }: Data) {
  return shown.map((contract) => ({
    contract,
    reading: electricity.get(contract.id),
    payment: statuses.get(contract.id),
    name: (contract.tenants[0]?.fullName ?? "Chưa rõ khách thuê").normalize(
      "NFC",
    ),
    others: contract.tenants
      .slice(1)
      .map(({ fullName }) => fullName.normalize("NFC"))
      .join(", "),
    end: contract.endedOn ?? contract.plannedEndDate,
    shortfall: contract.endedOn ? 0 : depositShortfall(contract),
    terms: termBadgeDetails(contract, day),
  }));
}
type Row = ReturnType<typeof imageRows>[number];

function rowHeight(row: Row) {
  // Reserve space for wrapped names and each term badge, even in a dense export.
  const nameLines = Math.max(1, Math.ceil(row.name.length / 24));
  const othersLines = row.others ? Math.ceil((row.others.length + 8) / 28) : 0;
  return (
    22 +
    Math.max(
      38,
      nameLines * 21 + othersLines * 17,
      (row.end ? 2 : 1) * 20 + row.terms.length * 25,
    )
  );
}

export function imageHeight(rows: Row[]) {
  return (
    FRAME_HEIGHT + rows.reduce((height, row) => height + rowHeight(row), 0)
  );
}

function CalendarMark({
  color,
  end = false,
}: {
  color: string;
  end?: boolean;
}) {
  return (
    <svg
      aria-hidden="true"
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
      <path d={end ? "m10 13 4 4m0-4-4 4" : "M12 12v6m-3-3h6"} />
    </svg>
  );
}

function Pill({
  label,
  colors,
  marked = false,
}: {
  label: string;
  colors: string[];
  marked?: boolean;
}) {
  return (
    <span
      style={{
        display: "flex",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 5,
        borderRadius: 16,
        padding: "2px 9px",
        background: colors[0],
        color: colors[1],
        border: `1px solid ${colors[2]}`,
        fontSize: 12,
        fontWeight: 700,
        whiteSpace: "nowrap",
      }}
    >
      {marked && (
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            background: colors[1],
          }}
        />
      )}
      {label}
    </span>
  );
}

function Cell({
  index,
  children,
  style,
}: {
  index: number;
  children: React.ReactNode;
  style?: CSSProperties;
}) {
  const [, width, alignItems] = COLUMNS[index];
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
        alignItems,
        width,
        padding: "0 12px",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function ContractRow({ row, palette }: { row: Row; palette: Palette }) {
  const { contract, name, others, reading, end, payment, terms, shortfall } =
    row;
  const badge = payment ? paymentBadgeDetails(payment) : undefined;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        height: rowHeight(row),
        background: palette.card,
        borderTop: `1px solid ${palette.border}`,
      }}
    >
      <Cell index={0}>
        <div
          style={{
            display: "flex",
            gap: 12,
            alignItems: "center",
            width: "100%",
          }}
        >
          <span
            style={{
              display: "flex",
              flexShrink: 0,
              alignItems: "center",
              justifyContent: "center",
              width: 36,
              height: 36,
              borderRadius: 10,
              background: palette.avatar[0],
              color: palette.avatar[1],
              fontWeight: 700,
            }}
          >
            {name.charAt(0).toUpperCase()}
          </span>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: 228,
              wordBreak: "break-word",
            }}
          >
            <span style={{ fontWeight: 700, lineHeight: "21px" }}>{name}</span>
            {others && (
              <span
                style={{
                  color: palette.muted,
                  fontSize: 12,
                  lineHeight: "17px",
                }}
              >
                Ở cùng: {others}
              </span>
            )}
          </div>
        </div>
      </Cell>
      <Cell index={1}>
        <span
          style={{
            display: "flex",
            minWidth: 42,
            justifyContent: "center",
            borderRadius: 9,
            border: `1px solid ${palette.border}`,
            background: palette.header,
            padding: "5px 10px",
            fontWeight: 700,
          }}
        >
          {contract.roomNumber}
        </span>
      </Cell>
      <Cell index={2} style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
        {formatMoney(contract.rent)}
      </Cell>
      <Cell index={3} style={{ whiteSpace: "nowrap" }}>
        <span>{formatMoney(contract.deposit)}</span>
        {shortfall > 0 && (
          <span style={{ color: palette.amber, fontSize: 12 }}>
            Thiếu {formatMoney(shortfall)}
          </span>
        )}
      </Cell>
      <Cell index={4}>{reading ? formatNumber(reading.index) : "—"}</Cell>
      <Cell index={5}>
        {reading ? `${formatNumber(reading.usage)} kWh` : "—"}
      </Cell>
      <Cell index={6}>
        {badge ? (
          <div style={{ display: "flex" }}>
            <Pill
              label={badge.label}
              marked
              colors={
                badge.variant === "muted"
                  ? palette.quiet
                  : palette[badge.variant]
              }
            />
          </div>
        ) : (
          "—"
        )}
      </Cell>
      <Cell index={7} style={{ gap: 4, fontSize: 13, fontWeight: 700 }}>
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            color: palette.start,
          }}
        >
          <CalendarMark color={palette.start} />{" "}
          {formatDate(contract.startDate)}
        </span>
        {end && (
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              color: palette.end,
            }}
          >
            <CalendarMark color={palette.end} end /> {formatDate(end)}
          </span>
        )}
        {terms.map(({ label, variant }) => (
          <Pill key={label} label={label} colors={palette[variant]} />
        ))}
      </Cell>
    </div>
  );
}

export function ContractListImage({
  data,
  logo,
  ended,
  rows,
  theme,
}: {
  data: Data;
  logo: string;
  ended: boolean;
  rows: Row[];
  theme: keyof typeof PALETTES;
}) {
  const { previousMonth, day } = data;
  const palette = PALETTES[theme];
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: palette.background,
        color: palette.text,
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
          height: 54,
          marginBottom: 14,
        }}
      >
        {/* biome-ignore lint/performance/noImgElement: ImageResponse needs a plain embedded image */}
        <img src={logo} alt="" width={50} height={50} />
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 26, fontWeight: 700 }}>
            Danh sách hợp đồng
          </span>
          <span style={{ color: palette.muted }}>
            {ended ? "Đã kết thúc" : "Đang thuê"} · {rows.length} hợp đồng ·
            Điện tháng {formatPeriod(previousMonth)} · Xuất ngày{" "}
            {formatDate(day)}
          </span>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          borderRadius: 16,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            height: 42,
            background: palette.header,
            color: palette.muted,
            fontWeight: 700,
            fontSize: 12,
            letterSpacing: 0.4,
          }}
        >
          {COLUMNS.map(([heading], index) => (
            <Cell key={heading} index={index}>
              {heading.toUpperCase()}
            </Cell>
          ))}
        </div>
        {rows.map((row) => (
          <ContractRow key={row.contract.id} row={row} palette={palette} />
        ))}
      </div>
    </div>
  );
}
