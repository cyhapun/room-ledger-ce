import { retrieve, type Strategy } from "@/assistant/retrieve";

// Held out from the knowledge catalog and model smoke prompts.
const queries: Record<string, string[]> = {
  invoice: [
    "lập hd p5",
    "cho tôi tính tiền phòng chín",
    "xuất bill p4",
    "lên bill cho phòng 6",
    "làm phiếu tháng này",
  ],
  existing: [
    "p3 bị lập trùng rồi",
    "P2 đã thu chưa",
    "đóng chưa phòng 8",
    "đã tạo tháng này chưa",
    "p7 có hóa đơn nào",
  ],
  reading: [
    "ghi điện giúp p3",
    "phòng số năm điện 123",
    "công tơ p6",
    "nhập số điện của p9",
    "p9 12548",
  ],
  replacement: [
    "đổi công tơ rồi",
    "chỉ số nhỏ hơn kỳ trước",
    "điện giảm so với tháng rồi",
    "phải thay đồng hồ à",
    "vừa lắp đồng hồ khác",
  ],
  warning: [
    "P1 tăng mạnh",
    "điện cao quá",
    "tiêu thụ bất thường",
    "chỉ số tăng vọt",
    "tiền điện gấp mười",
  ],
  missing: [
    "sót tháng trước",
    "thiếu tháng 1",
    "quên lập hóa đơn",
    "bỏ sót kỳ trước",
    "p8 thiếu kỳ tháng này",
  ],
  payment: [
    "đã chuyển khoản cho tôi",
    "thu tiền p3",
    "phòng 5 đóng tiền",
    "p9 trả trước",
    "đã nhận đủ",
  ],
  settlement: [
    "p6 trả phòng hôm nay",
    "hoàn cọc p5",
    "tiền cọc giữ lại",
    "thanh lý p6",
    "khách dọn đi",
  ],
};
const modes: Strategy[] = ["all", "keywords", "workflow"];
for (const mode of modes) {
  let top = 0,
    found = 0,
    size = 0,
    count = 0;
  for (const [id, inputs] of Object.entries(queries))
    for (const text of inputs) {
      const guides = retrieve(text, mode);
      const ids = guides.map((g) => g.id);
      if (ids[0] === id) top++;
      if (ids.includes(id)) found++;
      size += JSON.stringify(guides).length;
      count++;
    }
  console.log({
    mode,
    count,
    top: mode === "all" ? null : top,
    found,
    meanCharacters: Math.round(size / count),
  });
}
