import { ISSUES } from "./issues";
import type { ImportResult } from "./run";
import { PROBLEMS } from "./survey";

/** Markdown for the owner. It holds no names, national IDs or phone numbers. */
export function formatReport(result: ImportResult): string {
  const { counts, issues, differences, findings, currentPrices } = result;
  const unexplained = differences.filter(({ explained }) => !explained);
  const out = [
    "# Báo cáo chuyển dữ liệu",
    "",
    result.saved
      ? "**Kết quả: đã lưu.**"
      : unexplained.length > 0
        ? "**Kết quả: không lưu, vì có khác biệt chưa giải thích được.**"
        : "**Kết quả: chạy thử, chưa lưu gì.**",
    "",
    "| Dữ liệu cũ | Số bản ghi |",
    "| --- | --- |",
    ...counts.map((row) => `| ${row.collection} | ${row.documents} |`),
    "",
    currentPrices
      ? `Giá áp dụng tiếp: điện ${currentPrices.electricity} đ/kWh, nước ${currentPrices.water} đ/phòng. Cần kiểm tra trong mục Bảng giá.`
      : "Không tìm thấy giá điện trong dữ liệu cũ. Cần nhập trong mục Bảng giá.",
    "",
    `## Khác biệt chưa giải thích được (${unexplained.length})`,
    "",
    ...(unexplained.length > 0 ? differenceTable(unexplained) : ["Không có."]),
    "",
    `## Dữ liệu ngoài dự kiến (${findings.length})`,
    "",
    ...(findings.length > 0
      ? [
          "Bản gốc vẫn được giữ nguyên, nhưng app mới không hiện các dữ liệu này.",
          "",
          "| Loại | Cột | Vấn đề | Số bản ghi | Mã cũ, ví dụ |",
          "| --- | --- | --- | --- | --- |",
          ...findings.map((row) =>
            tableRow([
              row.collection,
              row.field,
              PROBLEMS[row.problem],
              String(row.documents),
              row.example,
            ]),
          ),
        ]
      : ["Không có."]),
    "",
    `## Cần xem lại (${issues.length})`,
  ];
  const groups = Object.entries(Object.groupBy(issues, ({ code }) => code));
  for (const [code, group = []] of groups) {
    out.push(
      "",
      `### ${ISSUES[code as keyof typeof ISSUES]} (${group.length})`,
      "",
      "| Loại | Phòng | Tháng | Chi tiết | Mã cũ |",
      "| --- | --- | --- | --- | --- |",
      ...group.map((issue) =>
        tableRow([
          issue.collection,
          issue.room,
          issue.period,
          issue.detail,
          issue.legacyId,
        ]),
      ),
    );
  }
  const explained = differences.filter((difference) => difference.explained);
  if (explained.length > 0) {
    out.push(
      "",
      `## Khác biệt đã giải thích (${explained.length})`,
      "",
      ...differenceTable(explained),
    );
  }
  return `${out.join("\n")}\n`;
}

function differenceTable(differences: ImportResult["differences"]) {
  return [
    "| Loại | Mã cũ | Cột | App cũ | App mới |",
    "| --- | --- | --- | --- | --- |",
    ...differences.map((row) =>
      tableRow([
        row.collection,
        row.legacyId,
        row.field,
        row.legacy,
        row.current,
      ]),
    ),
  ];
}

function tableRow(cells: (string | undefined)[]) {
  const escaped = cells.map((cell) =>
    (cell ?? "").replaceAll("|", "\\|").replaceAll("\n", " "),
  );
  return `| ${escaped.join(" | ")} |`;
}
