export const knowledgeStatuses = {
  draft: "Bản nháp",
  published: "Đang sử dụng",
  disabled: "Đã tắt",
  archived: "Đã lưu trữ",
} as const;

export const knowledgeKinds = {
  guide: "Hướng dẫn",
  rule: "Quy tắc",
  evaluation: "Tình huống đánh giá",
} as const;

export function knowledgeDate(date: Date) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}
