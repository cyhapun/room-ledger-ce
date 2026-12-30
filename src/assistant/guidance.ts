import type { State } from "./workflow";

// Owner-approved casebook at 6087f1e. Keep this catalog aligned with Spec 045.
const rules = {
  R1: "Xác định phòng, hợp đồng và kỳ tính tiền.",
  R2: "Kiểm tra hóa đơn đã có và các kỳ còn thiếu.",
  R3: "Tính phòng, nước và điện theo kỳ tương ứng.",
  R4: "Kiểm tra chỉ số và lịch sử điện.",
  R5: "Đối chiếu bản xem trước và xác nhận.",
  R6: "Hỏi lại khi mục đích chưa rõ.",
  Q1: "Ghi riêng hoặc lập hóa đơn cùng lúc.",
  Q2: "Hiện ngày đến hạn và hỏi khi lập sớm.",
  Q3: "Dùng biểu mẫu hiện có để xử lý thay công tơ.",
  D1: "Xử lý riêng chỉ số đã lưu hoặc đã dùng trên hóa đơn.",
  D2: "Hỏi lại cách hiểu dấu chấm trong chỉ số.",
} as const;

type RuleId = keyof typeof rules;

const workflows = {
  invoice: {
    domain: "Hóa đơn",
    title: "Lập hóa đơn tháng",
    required: ["R1", "R2", "R3", "R5"],
  },
  meter: {
    domain: "Điện",
    title: "Ghi điện định kỳ",
    required: ["R1", "R4", "R5", "Q1"],
  },
  clarify: {
    domain: "Trợ lý",
    title: "Làm rõ yêu cầu",
    required: ["R6"],
  },
} satisfies Record<
  string,
  { domain: string; title: string; required: RuleId[] }
>;

export type GuidanceReason = "recorded" | "replacement" | "ambiguous";
const exceptions: Partial<Record<State["status"], RuleId[]>> = {
  early: ["Q2"],
  reading: ["R4"],
  meterFormat: ["R4", "D2"],
  unusual: ["R4"],
  falling: ["R4", "Q3"],
  choice: ["R4", "Q1"],
  unclear: ["R6"],
  switch: ["R6"],
};
const reasonRules: Record<GuidanceReason, RuleId[]> = {
  recorded: ["R4", "D1"],
  replacement: ["R4", "Q3"],
  ambiguous: ["R6"],
};

/** Select a workflow using server state and add guidance for verified outcomes. */
export function guidanceFor(state: State) {
  const id =
    state.mode ??
    (state.status === "choice" ||
    (state.status === "meterFormat" && state.room !== undefined)
      ? "meter"
      : "clarify");
  const workflow = workflows[id];
  const ids = new Set<RuleId>([
    ...workflow.required,
    ...(exceptions[state.status] ?? []),
    ...(state.reason ? (reasonRules[state.reason] ?? []) : []),
  ]);
  return {
    domain: workflow.domain,
    title: workflow.title,
    rules: [...ids].map((id) => ({ id, label: rules[id] })),
  };
}
