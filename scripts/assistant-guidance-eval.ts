import { guidanceFor } from "@/assistant/guidance";
import { retrieve } from "@/assistant/retrieve";
import { start, step } from "@/assistant/workflow";

// Compare only topics that have equivalents in both catalogs. Replay the
// preceding turns for both variants and keep the review set out of the catalogs.
const review = [
  { turns: ["Tạo hóa đơn phòng 8"], baseline: "reading", required: "R4" },
  { turns: ["Lập bill P2"], baseline: "existing", required: "R2" },
  { turns: ["Lên bill P3"], baseline: "existing", required: "R2" },
  { turns: ["Lập hóa đơn phòng 6"], baseline: "missing", required: "R2" },
  { turns: ["Tạo hóa đơn phòng 4"], baseline: "invoice", required: "R3" },
  { turns: ["P9 điện 12548"], baseline: "reading", required: "R4" },
  {
    turns: ["Tạo hóa đơn phòng 9", "12400"],
    baseline: "replacement",
    required: "Q3",
  },
  {
    turns: ["Tạo hóa đơn phòng 9", "13548"],
    baseline: "warning",
    required: "R4",
  },
  {
    turns: ["Lên bill P9", "Chuyển khoản rồi"],
    baseline: "payment",
    required: "R6",
  },
] as const;

let baseline = 0;
let hierarchical = 0;
for (const item of review) {
  const plain = retrieve(item.turns.join(" "), "workflow");
  const state = item.turns.reduce(
    (prior, text) => step(prior, { text }, 1000),
    start,
  );
  const selected = guidanceFor(state);
  if (plain.some((guide) => guide.id === item.baseline)) baseline++;
  if (selected.rules.some((rule) => rule.id === item.required)) hierarchical++;
}
console.log({ cases: review.length, baseline, hierarchical });
if (hierarchical !== review.length) process.exitCode = 1;
