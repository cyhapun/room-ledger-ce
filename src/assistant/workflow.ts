import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import {
  draftMonthlyInvoice,
  type MonthlyDraft,
  type MonthToBill,
} from "@/domain/billing/draft";
import { formatPeriod } from "@/domain/billing/period";
import { BusinessRuleError } from "@/domain/errors";
import { formatDate, formatNumber } from "@/lib/format";
import type { GuidanceReason } from "./guidance";
import type { KnowledgeStamp } from "./knowledge/retrieve";
import { buttons, invoiceStatusText } from "./labels";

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
type Input = {
  room?: number;
  index?: number;
  mode?: "invoice" | "meter";
  dotted?: number;
};
export type Proposal = Input & {
  expectedContractId?: string;
  month?: string;
  year?: string;
  lookupOnly?: boolean;
};
export const start: State = {
  status: "idle",
  message: "Bạn muốn thử lập hóa đơn hay ghi điện?",
  actions: [],
};
export type State = Input & {
  knowledge?: KnowledgeStamp[];
  list?: import("./tools").BillList;
  lists?: import("./tools").BillList[];
  status:
    | "idle"
    | "meterFormat"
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
  period?: string;
  lookupOnly?: boolean;
  link?: string;
  receipt?: { id: string; kind: "invoice" | "meter" };
  reason?: GuidanceReason;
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
const invoiceCommand = /\b(?:tao|len|lap) (?:hoa don|hd|bill)\b/;

// Deliberately bounded grammar. Never extract a plausible number from arbitrary prose.
export function interpret(text: string): Input | null {
  let t = normalize(text)
    .replace(/^nham,? /, "")
    .replace(/ thang nay$/, "")
    .replace(/^(?:giup toi |cho toi )/, "")
    .replace(/ (?:giup toi|nhe|di)$/, "");
  const room = t.match(/\b(?:phong|p) *(\d{1,2})\b/);
  if (room) t = t.replace(room[0], " ").trim();
  const invoice = invoiceCommand;
  const requested = invoice.test(t);
  t = t.replace(invoice, " ").trim().replace(/\s+/g, " ");
  const meter = /^(?:ghi )?(?:chi so )?dien(?: moi)?(?: la)?(?: |$)/;
  const measured = meter.test(t);
  t = t.replace(meter, "").trim();
  const dotted = /^\d{1,3}(?:\.\d{3}){1,2}$/.test(t)
    ? Number(t.replaceAll(".", ""))
    : undefined;
  if (
    (!room && !requested && !measured && !t) ||
    (t && dotted === undefined && !/^\d{1,8}$/.test(t))
  )
    return null;
  return {
    room: room ? Number(room[1]) : undefined,
    mode: requested ? "invoice" : undefined,
    index: t && dotted === undefined ? Number(t) : undefined,
    dotted,
  };
}

type ReportedInvoiceStatus = keyof typeof invoiceStatusText;
export type Context = {
  contractId?: string;
  existingInvoiceId?: string;
  invoiceStatus?: ReportedInvoiceStatus;
  nearby?: {
    period: string;
    id: string;
    paid: boolean;
    status?: ReportedInvoiceStatus;
  }[];
  dueOn?: string;
  problem?: string;
  outstanding?: number;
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
  lookup: (room: number, period?: string) => Context = fixture,
  ledger = false,
  proposal?: Proposal,
): State {
  const stop = (status: State["status"], message: string): State => ({
    status,
    message,
    actions: [],
  });
  if (
    ledger &&
    "text" in event &&
    (!s.actions.length || (s.expires !== undefined && s.expires <= now))
  ) {
    s = {
      ...start,
      room: s.room,
      mode: s.mode,
      period: s.period ?? s.context?.month.period,
      lookupOnly: s.lookupOnly,
    };
  }
  if (["cancelled", "complete", "expired"].includes(s.status)) return s;
  if (s.expires !== undefined && s.expires <= now)
    return stop("expired", "Bản nháp đã hết hạn. Hãy gửi lại yêu cầu.");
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
    period: s.period,
    lookupOnly: s.lookupOnly,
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
    const text = proposal ? "" : normalize(event.text);
    if (
      s.status === "preview" &&
      ["ok", "dong y", "xac nhan", "co"].includes(text)
    ) {
      return {
        ...s,
        message: ledger
          ? "Hãy bấm Xác nhận để lưu vào sổ."
          : "Hãy bấm nút Xác nhận mô phỏng để hoàn tất.",
      };
    }
    if (s.status === "falling" && /thay|doi cong to/.test(text))
      return {
        ...ask(
          "blocked",
          "Thay đồng hồ cần chỉ số cuối của đồng hồ cũ và chỉ số đầu của đồng hồ mới. Hãy dùng biểu mẫu lập hóa đơn.",
        ),
        reason: "replacement",
        link: s.context?.contractId
          ? `/contracts/${s.context.contractId}/bill?period=${s.context.month.period}`
          : undefined,
      };
    if (/\b(chuyen khoan|dong tien|thu tien|da thu)\b/.test(text))
      return {
        ...ask(
          "unclear",
          "Bạn muốn tiếp tục lập hóa đơn hay ghi nhận thanh toán? Hãy nhập lại yêu cầu nếu muốn tiếp tục. Trợ lý chưa hỗ trợ thu tiền.",
        ),
        reason: "ambiguous",
        draft: s.draft,
      };
    const rooms = [...text.matchAll(/\b(?:phong|p) *\d{1,2}\b/g)];
    if (
      rooms.length > 1 ||
      /\b(?:phong|p) *\d{1,2}(?:,| va | voi | hoac | &) *\d{1,2}\b/.test(text)
    ) {
      input.mode ??= invoiceCommand.test(text) ? "invoice" : undefined;
      return {
        ...ask(
          "room",
          "Bạn muốn xử lý phòng nào trước? Mỗi phòng có kỳ tính tiền riêng.",
        ),
        reason: "ambiguous",
      };
    }
    const suffix = /\bthang +(\d{1,2})(?:(?: +nam +|\/)(\d{4}))?$/.exec(text);
    const requestedPeriod = proposal?.month ?? suffix?.[1];
    const year = proposal?.year ?? suffix?.[2];
    const command = suffix ? text.slice(0, suffix.index).trim() : text;
    // Interpret a correction only with a room already selected. The ordinary
    // parser still requires a single index and validates all remaining input.
    const correction =
      s.room === undefined
        ? command
        : command.replace(
            /^(?:(?:toi|tui|minh|em|anh|chi) )?(?:nhap |go )?nham(?: (?:a|roi|nhe))?[,:]? +/,
            "",
          );
    const parsed: Input | null =
      proposal ??
      (correction
        ? interpret(
            s.status === "meterFormat"
              ? correction.replace(/^khong,? /, "")
              : correction,
          )
        : requestedPeriod && s.room !== undefined
          ? {}
          : null);
    if (!parsed)
      return ask(
        "unclear",
        ledger
          ? s.room
            ? `Bạn muốn xem hóa đơn kỳ nào hoặc làm gì tiếp với phòng ${s.room}?`
            : "Bạn muốn xem hóa đơn, lập hóa đơn hay ghi điện cho phòng nào?"
          : "Tôi chưa hiểu. Hãy nhập lại yêu cầu hoặc chỉ số bằng chữ số. Chỉ nút xác nhận mới hoàn tất bản thử.",
      );
    if (ledger) {
      const changedRoom = parsed.room !== undefined && parsed.room !== s.room;
      const newTask =
        changedRoom ||
        !!requestedPeriod ||
        !!parsed.mode ||
        !!proposal?.lookupOnly;
      if (newTask) {
        const reusePeriod =
          (!changedRoom || s.room === undefined) &&
          !requestedPeriod &&
          !s.context?.existing &&
          s.status !== "idle";
        input.period = reusePeriod
          ? (s.period ?? s.context?.month.period)
          : undefined;
        input.checked = undefined;
        input.early = undefined;
        input.index = undefined;
        input.expires = now + 900000;
        input.lookupOnly =
          proposal?.lookupOnly ?? (!parsed.mode ? s.lookupOnly : false);
        s = { ...start, room: s.room };
      }
    }
    if (
      !ledger &&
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
    input.mode = parsed.mode ?? input.mode;
    if (!ledger && requestedPeriod && !year)
      return {
        ...ask(
          "unclear",
          "Bạn muốn chọn tháng và năm nào? Bản thử hiện có kỳ tháng 01/2027.",
        ),
        reason: "ambiguous",
      };
    if (
      !ledger &&
      requestedPeriod &&
      (Number(requestedPeriod) !== 1 || year !== "2027")
    )
      return ask(
        "unclear",
        "Bản thử hiện chỉ có kỳ tháng 01/2027. Hãy nhập kỳ đó để tiếp tục.",
      );
    if (ledger && requestedPeriod) {
      input.period =
        (year ? `${year}-` : "") + requestedPeriod.padStart(2, "0");
    }
    input.dotted = parsed.dotted;
    if (input.dotted !== undefined) input.index = undefined;
  } else if (button === "invoice" || button === "meter") input.mode = button;
  else if (button === "early") input.early = true;
  else if (button === "review") input.checked = true;
  else if (button === "acceptIndex") {
    input.index = s.dotted;
    input.checked = false;
  }
  if (input.room === undefined)
    return ask("room", "Bạn muốn thao tác với phòng nào?");
  const room = input.room;
  if (room < 1 || room > 99)
    return stop("blocked", "Chỉ có phòng mẫu từ 1 đến 99.");
  const context = lookup(room, input.period ?? s.context?.month.period);
  const { month, existing, recorded } = context;
  const block = (reason: string) => ({
    ...stop("blocked", `Phòng ${room} · ${reason}`),
    mode: input.mode,
    lookupOnly: input.lookupOnly,
    room,
    period: month.period,
  });
  if (s.context && !sameSnapshot(s.context, context))
    return block("Dữ liệu đã thay đổi. Hãy mở lại bản thử.");
  input.context = context;
  if (ledger) input.period = month.period;
  if (context.problem) return block(context.problem);
  if (context.vacant) return block("Phòng trống. Hãy thử phòng khác.");
  if (existing) {
    const status =
      invoiceStatusText[
        context.invoiceStatus ?? (existing === "paid" ? "paid" : "unpaid")
      ].toLowerCase();
    input.index = undefined;
    input.dotted = undefined;
    if (ledger && context.existingInvoiceId) {
      const summary = context.nearby?.length
        ? context.nearby
            .map(
              (bill) =>
                `${formatPeriod(bill.period)} ${invoiceStatusText[bill.status ?? (bill.paid ? "paid" : "unpaid")].toLowerCase()}`,
            )
            .join(", ")
        : `${formatPeriod(month.period)} ${status}`;
      return {
        ...block(`Hóa đơn kỳ ${summary}. Không tạo thêm hóa đơn.`),
        link: `/invoices/${context.existingInvoiceId}`,
        context,
        actions: [],
      };
    }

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
      `Hóa đơn tháng ${formatPeriod(month.period)} ${status}. Bạn muốn xem lại không?`,
      "view",
    );
  }
  if (input.lookupOnly)
    return block(`Chưa có hóa đơn kỳ ${formatPeriod(month.period)}.`);
  if (context.missing)
    return block(
      "Thiếu hóa đơn tháng 12/2026. Cần kiểm tra lịch sử điện trước khi tiếp tục.",
    );
  if (
    !month.utilities &&
    (input.index !== undefined ||
      input.dotted !== undefined ||
      input.mode === "meter")
  )
    return block(
      "Tháng đầu chỉ thu tiền phòng và nước. Chỉ số nhận phòng nằm trong hợp đồng.",
    );
  if (input.dotted !== undefined)
    return ask(
      "meterFormat",
      `Bạn muốn ghi chỉ số ${input.dotted} đúng không?`,
      "acceptIndex",
    );
  if (
    recorded !== undefined &&
    input.index !== undefined &&
    recorded !== input.index
  )
    return {
      ...block(
        `Đã ghi chỉ số ${formatNumber(recorded)}. Xem lịch sử điện để xác định bản ghi cần xử lý.`,
      ),
      reason: "recorded",
    };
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
      context.dueOn
        ? `Kỳ ${formatPeriod(month.period)} đến hạn ngày ${formatDate(context.dueOn)}. Bạn muốn lập sớm?`
        : "Kỳ 01/2027 đến hạn ngày 15/01/2027. Bạn muốn thử lập sớm?",
      "early",
    );
  if (ledger && input.mode === "meter" && recorded !== undefined)
    return {
      ...block(
        `Đã ghi chỉ số ${formatNumber(recorded)} cho kỳ này. Bạn có thể dùng lại khi lập hóa đơn.`,
      ),
      link: "/readings",
    };
  input.index ??= recorded;
  if (month.utilities) {
    if (input.index === undefined)
      return ask(
        "reading",
        `Phòng ${input.room} · ${formatPeriod(month.period)}. Chỉ số trước là ` +
          formatNumber(month.utilities.previousIndex) +
          ". Chỉ số điện hiện tại là bao nhiêu?",
      );
    if (input.index < month.utilities.previousIndex)
      return ask(
        "falling",
        `Phòng ${input.room} · ${formatPeriod(month.period)}. Chỉ số vừa nhập ${formatNumber(input.index)} thấp hơn kỳ trước (${formatNumber(month.utilities.previousIndex)}). Bạn nhập nhầm hay đã thay đồng hồ? Nhập lại số hoặc dùng biểu mẫu thay đồng hồ.`,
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
      `Phòng ${input.room} · ${formatPeriod(month.period)}. Tiêu thụ ` +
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
        ? "Kiểm tra chỉ số trước khi xác nhận."
        : ledger
          ? "Kiểm tra hóa đơn trước khi xác nhận."
          : "Kiểm tra hóa đơn mẫu trước khi xác nhận.",
      "confirm",
    ),
    context,
    draft: input.mode === "invoice" ? draft : undefined,
  };
  if (button === "confirm") {
    if (!sameSnapshot({ ...s, message: preview.message }, preview))
      return block("Bản xem trước đã thay đổi. Hãy thử lại.");
    return {
      ...stop(
        "complete",
        "Đã xác nhận mô phỏng. Không ghi điện hoặc tạo hóa đơn trong sổ.",
      ),
      mode: input.mode,
    };
  }
  return preview;
}
