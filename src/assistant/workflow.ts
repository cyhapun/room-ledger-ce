import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import {
  draftMonthlyInvoice,
  type MonthlyDraft,
  type MonthToBill,
} from "@/domain/billing/draft";
import { BusinessRuleError } from "@/domain/errors";
import { formatNumber } from "@/lib/format";
import { buttons } from "./labels";

function sameSnapshot(a: unknown, b: unknown) {
  // Compare the persisted representation. Optional undefined fields disappear in JSON.
  return isDeepStrictEqual(
    JSON.parse(JSON.stringify(a)),
    JSON.parse(JSON.stringify(b)),
  );
}

export const eventSchema = z.union([
  z.strictObject({ text: z.string().trim().min(1).max(180) }),
  z.strictObject({ button: z.enum(buttonsKeys()) }),
]);
function buttonsKeys() {
  return Object.keys(buttons) as (keyof typeof buttons)[];
}
type Event = z.infer<typeof eventSchema>;
type Input = { room?: number; index?: number; mode?: "invoice" | "meter" };
export const start: State = {
  status: "idle",
  message: "Bạn muốn thử lập hóa đơn hay ghi điện?",
  actions: [],
};
export type State = Input & {
  status:
    | "idle"
    | "reading"
    | "room"
    | "choice"
    | "preview"
    | "early"
    | "unusual"
    | "blocked"
    | "falling"
    | "switch"
    | "unclear"
    | "complete"
    | "cancelled"
    | "expired";
  message: string;
  actions: (keyof typeof buttons)[];
  draft?: MonthlyDraft;
  expires?: number;
  early?: boolean;
  checked?: boolean;
  context?: Context;
};

export function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .trim()
    .replace(/\s+/g, " ");
}
// Deliberately bounded grammar. Never extract a plausible number from arbitrary prose.
export function interpret(text: string): Input | null {
  let t = normalize(text)
    .replace(/^nham,? /, "")
    .replace(/ thang nay$/, "")
    .replace(
      /(^| )(\d{1,3}(?:\.\d{3}){1,2})$/,
      (_, prefix, value) => prefix + value.replaceAll(".", ""),
    )
    .replace(/^(?:giup toi |cho toi )/, "")
    .replace(/ (?:giup toi|nhe|di)$/, "");
  const room = t.match(/\b(?:phong|p) *(\d{1,2})\b/);
  if (room) t = t.replace(room[0], " ").trim();
  const invoice = /\b(?:tao|len|lap) (?:hoa don|hd|bill)\b/;
  const requested = invoice.test(t);
  t = t.replace(invoice, " ").trim().replace(/\s+/g, " ");
  const meter = /^(?:ghi )?(?:chi so )?dien(?: moi)?(?: la)?(?: |$)/;
  const measured = meter.test(t);
  t = t.replace(meter, "").trim();
  if ((!room && !requested && !measured && !t) || (t && !/^\d{1,8}$/.test(t)))
    return null;
  return {
    room: room ? Number(room[1]) : undefined,
    mode: requested ? "invoice" : undefined,
    index: t ? Number(t) : undefined,
  };
}

type Context = {
  month: MonthToBill;
  existing?: "paid" | "open";
  vacant?: boolean;
  early?: boolean;
  missing?: boolean;
  recorded?: number;
};
export function fixture(room: number): Context {
  return {
    month: {
      period: "2027-01",
      rent: 2000000,
      waterFee: 60000,
      utilities:
        room === 4
          ? null
          : {
              usedIn: "2026-12",
              electricityPrice: 3200,
              previousIndex: 12450,
              usualUsage: 95,
            },
    },
    vacant: room === 1,
    existing: room === 2 ? "paid" : room === 3 ? "open" : undefined,
    early: room === 5,
    missing: room === 6,
    recorded: room === 7 ? 12520 : undefined,
  };
}

export function step(
  s: State,
  event: Event,
  now: number,
  lookup: (room: number) => Context = fixture,
): State {
  const stop = (status: State["status"], message: string): State => ({
    status,
    message,
    actions: [],
  });
  if (["cancelled", "complete", "expired"].includes(s.status)) return s;
  if (s.expires !== undefined && s.expires <= now)
    return stop("expired", "Phiên thử đã hết hạn. Hãy mở cuộc trò chuyện mới.");
  const button = "button" in event ? event.button : undefined;
  if (
    button === "cancel" ||
    ("text" in event && normalize(event.text) === "huy")
  )
    return stop("cancelled", "Đã hủy. Không có thay đổi nghiệp vụ.");
  if (button && !s.actions.includes(button))
    return stop("blocked", "Lựa chọn không còn hiệu lực. Hãy thử lại.");
  const input: State = {
    status: "idle",
    actions: ["cancel"],
    message: "",
    room: s.room,
    index: s.index,
    mode: s.mode,
    early: s.early,
    checked: s.checked,
    expires: s.expires ?? now + 900000,
  };
  const ask = (
    status: State["status"],
    message: string,
    ...options: State["actions"]
  ): State => ({ ...input, status, message, actions: [...options, "cancel"] });
  if ("text" in event) {
    const text = normalize(event.text);
    if (
      s.status === "preview" &&
      ["ok", "dong y", "xac nhan", "co"].includes(text)
    ) {
      return { ...s, message: "Hãy bấm nút Xác nhận mô phỏng để hoàn tất." };
    }
    if (s.status === "falling" && /thay|doi cong to/.test(text))
      return stop(
        "blocked",
        "Thay đồng hồ cần chỉ số cuối của đồng hồ cũ và chỉ số đầu của đồng hồ mới. Bản thử chưa hỗ trợ thao tác này.",
      );
    const parsed = interpret(event.text);
    if (!parsed)
      return ask(
        "unclear",
        "Tôi chưa hiểu. Hãy nhập lại yêu cầu hoặc chỉ số bằng chữ số. Chỉ nút xác nhận mới hoàn tất bản thử.",
      );
    if (
      parsed.room !== undefined &&
      s.room !== undefined &&
      parsed.room !== s.room
    )
      return ask(
        "switch",
        "Hãy mở hội thoại mới cho phòng khác. Tác vụ này vẫn được giữ.",
      );
    if (
      parsed.room === undefined &&
      !parsed.mode &&
      parsed.index !== undefined &&
      s.room === undefined
    ) {
      if (s.status !== "room" || parsed.index > 99)
        return ask("room", "Bạn muốn thao tác với phòng nào? Ví dụ P9.");
      input.room = parsed.index;
    } else {
      input.room = parsed.room ?? s.room;
      if (parsed.index !== undefined) {
        input.index = parsed.index;
        input.checked = false;
      }
    }
    input.mode = parsed.mode ?? s.mode;
  } else if (button === "invoice" || button === "meter") input.mode = button;
  else if (button === "early") input.early = true;
  else if (button === "review") input.checked = true;
  if (input.room === undefined)
    return ask("room", "Bạn muốn thao tác với phòng nào?");
  const room = input.room;
  if (room < 1 || room > 99)
    return stop("blocked", "Chỉ có phòng mẫu từ 1 đến 99.");
  const context = lookup(room);
  const { month, existing, recorded } = context;
  const block = (reason: string) =>
    stop("blocked", `Phòng ${room} · ${reason}`);
  if (s.context && !sameSnapshot(s.context, context))
    return block("Dữ liệu đã thay đổi. Hãy mở lại bản thử.");
  input.context = context;
  if (context.vacant) return block("Phòng trống. Hãy thử phòng khác.");
  if (existing) {
    const status = existing === "paid" ? "đã thanh toán" : "đang chờ thu";
    input.index = undefined;
    if (button === "view")
      return {
        ...block(
          `Hóa đơn mẫu tháng 01/2027 ${status}. Không tạo thêm hóa đơn.`,
        ),
        room,
        draft: draftMonthlyInvoice(month, { currentIndex: 12536 }),
      };
    return ask(
      "blocked",
      `Hóa đơn tháng 01/2027 ${status}. Bạn muốn xem lại không?`,
      "view",
    );
  }
  if (context.missing)
    return block(
      "Thiếu kỳ trước. Cần kiểm tra lịch sử điện trước khi tiếp tục.",
    );
  if (!month.utilities && (input.index !== undefined || input.mode === "meter"))
    return block("Tháng đầu chỉ thu tiền phòng và nước.");
  if (
    recorded !== undefined &&
    input.index !== undefined &&
    recorded !== input.index
  )
    return block(`Đã ghi chỉ số ${formatNumber(recorded)}. Không tự ghi đè.`);
  if (!input.mode && recorded !== undefined)
    return ask(
      "choice",
      `Đã ghi chỉ số ${formatNumber(recorded)}. Bạn muốn lập hóa đơn?`,
      "invoice",
    );
  if (!input.mode && month.utilities)
    return ask(
      "choice",
      "Bạn muốn ghi điện riêng hay lập cả hóa đơn?",
      "meter",
      "invoice",
    );
  input.mode ??= "invoice";
  if (context.early && !input.early && input.mode === "invoice")
    return ask(
      "early",
      "Chưa đến ngày tính tiền. Bạn muốn thử lập sớm?",
      "early",
    );
  input.index ??= recorded;
  if (month.utilities) {
    if (input.index === undefined)
      return ask(
        "reading",
        "Chỉ số trước là " +
          formatNumber(month.utilities.previousIndex) +
          ". Chỉ số điện hiện tại là bao nhiêu?",
      );
    if (input.index < month.utilities.previousIndex)
      return ask(
        "falling",
        "Chỉ số thấp hơn kỳ trước. Bạn nhập nhầm hay đã thay đồng hồ? Nhập lại số hoặc dùng biểu mẫu thay đồng hồ.",
      );
  }
  let draft: MonthlyDraft;
  try {
    draft = draftMonthlyInvoice(
      month,
      input.index === undefined ? undefined : { currentIndex: input.index },
    );
  } catch (error) {
    if (error instanceof BusinessRuleError) return block(error.message);
    throw error;
  }
  if (draft.unusual && !input.checked)
    return ask(
      "unusual",
      "Tiêu thụ " +
        draft.unusual.usage +
        " kWh, thường dùng " +
        draft.unusual.usual +
        " kWh. Bạn đã kiểm tra chưa?",
      "review",
    );
  const preview: State = {
    ...ask(
      "preview",
      input.mode === "meter"
        ? "Kiểm tra chỉ số trước khi xác nhận thử."
        : "Kiểm tra hóa đơn mẫu trước khi xác nhận.",
      "confirm",
    ),
    context,
    draft: input.mode === "invoice" ? draft : undefined,
  };
  if (button === "confirm") {
    if (!sameSnapshot({ ...s, message: preview.message }, preview))
      return block("Bản xem trước đã thay đổi. Hãy thử lại.");
    return stop(
      "complete",
      "Đã xác nhận mô phỏng. Không ghi điện hoặc tạo hóa đơn trong sổ.",
    );
  }
  return preview;
}
