"use client";

import { Menu } from "@base-ui/react/menu";
import {
  ArrowUp,
  ArrowUpRight,
  AtSign,
  Check,
  ChevronDown,
  Clock3,
  Ellipsis,
  FileText,
  History,
  LoaderCircle,
  LockKeyhole,
  Plus,
  RotateCw,
  Shield,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Thread } from "@/assistant/history";
import { buttons, invoiceStatusText } from "@/assistant/labels";
import {
  type Mention,
  type PrivacyMode,
  prepareMessage,
  replaceText,
  type Span,
  searchMentions,
  showReferences,
  trackEdit,
} from "@/assistant/privacy";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { formatPeriod } from "@/domain/billing/period";
import { formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { runRehearsal } from "./actions";
import { AssistantAnswer } from "./answer";
import { type Result, streamText } from "./stream";

const examples = [
  { title: "Lập hóa đơn", text: "Tạo hóa đơn phòng 9", icon: FileText },
  { title: "Ghi chỉ số điện", text: "P8 điện 12548", icon: Zap },
  { title: "Xem hóa đơn đã có", text: "Xem hóa đơn phòng 3", icon: History },
];

function titleOf(thread: Thread) {
  return thread.title || thread.turns[0]?.question || "Cuộc trò chuyện";
}
function Activity({ steps }: { steps: string[] }) {
  if (!steps.length) return null;
  return (
    <details className="text-sm text-muted-foreground">
      <summary className="group flex w-fit cursor-pointer list-none items-center gap-2 py-1 hover:text-foreground">
        <Check className="size-4 text-primary" />
        {`Đã thực hiện ${steps.length} bước`}
        <ChevronDown className="size-4 group-open:rotate-180" />
      </summary>
      <ol className="ml-2 space-y-2 border-l py-2 pl-4">
        {steps.map((label, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: immutable event order within one completed turn
          <li key={`${label}-${i + 1}`}>
            {i + 1}. {label}
          </li>
        ))}
      </ol>
    </details>
  );
}
const statuses: Record<Thread["state"]["status"], string> = {
  idle: "Sẵn sàng",
  reading: "Cần chỉ số điện",
  room: "Cần chọn phòng",
  choice: "Chờ chọn thao tác",
  preview: "Chờ bạn xác nhận",
  early: "Chờ xác nhận lập sớm",
  unusual: "Chỉ số cần kiểm tra",
  meterFormat: "Chờ xác nhận cách đọc số",
  blocked: "Cần xem lại",
  falling: "Chỉ số thấp hơn kỳ trước",
  switch: "Đã giữ tác vụ hiện tại",
  unclear: "Cần làm rõ yêu cầu",
  complete: "Đã xác nhận mô phỏng",
  cancelled: "Đã hủy",
  expired: "Tác vụ đã hết hạn",
};

type Event = { text: string } | { button: keyof typeof buttons };

function Preview({ state }: { state: Thread["state"] }) {
  const draft = state.draft;
  if (
    state.room === undefined ||
    (!draft && (state.index === undefined || state.status !== "preview"))
  )
    return null;
  return (
    <div className="max-w-xl space-y-2 rounded-2xl border bg-card px-4 py-3 text-sm tabular-nums">
      <p className="font-semibold">
        Phòng {state.room} ·{" "}
        {formatPeriod(state.context?.month.period ?? state.period ?? "2027-01")}
      </p>
      {draft?.reading ? (
        <p className="text-muted-foreground">
          Điện {formatNumber(draft.reading.previousIndex)} →{" "}
          {formatNumber(draft.reading.currentIndex)} ·{" "}
          {formatMoney(draft.reading.unitPrice)}/kWh
        </p>
      ) : (
        state.index !== undefined && (
          <p>Chỉ số mới {formatNumber(state.index)} kWh</p>
        )
      )}
      {draft?.lines.map((line) => (
        <div key={line.kind} className="flex justify-between gap-2">
          <span>{line.description}</span>
          <span className="shrink-0">{formatMoney(line.amount)}</span>
        </div>
      ))}
      {draft && (
        <div className="flex justify-between gap-2 border-t pt-2 font-semibold">
          <span>Tổng cộng</span>
          <span>{formatMoney(draft.total)}</span>
        </div>
      )}
    </div>
  );
}

export function Lab({
  initial,
  gemini,
  ledger,
  mentions,
  fixedPrivacy,
  guestRemaining,
  live = false,
}: {
  initial: Thread[];
  gemini: boolean;
  ledger: boolean;
  mentions: Mention[];
  fixedPrivacy?: "v1.5";
  guestRemaining?: number;
  live?: boolean;
}) {
  const guest = guestRemaining !== undefined;
  const [remaining, setRemaining] = useState(guestRemaining);
  const [threads, setThreads] = useState(initial);
  const [selected, select] = useState<string | undefined>(initial[0]?.id);
  const [text, edit] = useState("");
  const [spans, setSpans] = useState<Span[]>([]);
  const [cursor, setCursor] = useState(0);
  const [selectionEnd, setSelectionEnd] = useState(0);
  const [dismissed, dismiss] = useState(false);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [error, notify] = useState("");
  const [removing, remove] = useState<Thread>();
  const dialog = useRef<HTMLDialogElement>(null);
  const previewDialog = useRef<HTMLDialogElement>(null);
  const [newChatPrivacy, setNewChatPrivacy] = useState<PrivacyMode>(true);
  const [period, setPeriod] = useState("");
  const [meterIndex, setMeterIndex] = useState("");
  const composer = useRef<HTMLTextAreaElement>(null);
  const nextCaret = useRef<number | undefined>(undefined);
  const maskRange = useRef<{ start: number; end: number } | undefined>(
    undefined,
  );
  useLayoutEffect(() => {
    if (nextCaret.current === undefined) return;
    composer.current?.focus();
    composer.current?.setSelectionRange(nextCaret.current, nextCaret.current);
    nextCaret.current = undefined;
  });
  const [retry, setRetry] = useState<number>();
  const [failure, setFailure] = useState("");
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const resume = useRef<((go: boolean) => void) | undefined>(undefined);
  function settle(go: boolean) {
    clearInterval(timer.current);
    setRetry(undefined);
    resume.current?.(go);
    resume.current = undefined;
  }
  useEffect(
    () => () => {
      clearInterval(timer.current);
      resume.current?.(false);
    },
    [],
  );
  function waitToRetry(seconds: number) {
    setRetry(seconds);
    return new Promise<boolean>((resolve) => {
      resume.current = resolve;
      timer.current = setInterval(() => {
        seconds--;
        if (seconds === 0) settle(true);
        else setRetry(seconds);
      }, 1000);
    });
  }
  function askDelete(thread: Thread) {
    remove(thread);
    dialog.current?.showModal();
  }

  const [pending, setPending] = useState<{
    caption: string;
    message?: string;
  }>();
  const [historyOpen, setHistoryOpen] = useState(false);
  const inFlight = useRef(false);
  const scroll = useRef<HTMLDivElement>(null);
  const current = threads.find((thread) => thread.id === selected);
  const state = current?.state;
  const finished = state?.actions.length === 0;
  const busy = pending !== undefined;
  const privacyMode =
    fixedPrivacy ?? (current ? (current.privacy ?? false) : newChatPrivacy);
  const privacy = privacyMode !== false;
  const privateV2 = privacyMode === "v2";
  const canCompare = gemini && ledger;
  const canMention = canCompare && privacy && !busy && spans.length < 8;
  const outgoing = prepareMessage(
    text,
    privacy ? spans : [],
    current?.revision ?? 0,
  );
  const canMask =
    canMention &&
    cursor < selectionEnd &&
    !!text.slice(cursor, selectionEnd).trim() &&
    !spans.some((span) => span.start < selectionEnd && span.end > cursor);
  function maskSelection() {
    const range =
      maskRange.current ??
      (canMask ? { start: cursor, end: selectionEnd } : undefined);
    maskRange.current = undefined;
    if (!range || !canMention) return;
    setSpans((before) =>
      before.some((span) => span.start < range.end && span.end > range.start)
        ? before
        : [...before, range],
    );
    dismiss(true);
  }
  const trigger = /(?:^|\s)@([^@\n]*)$/.exec(text.slice(0, cursor));
  const triggerStart = trigger ? cursor - trigger[1].length - 1 : cursor;
  const matches =
    canMention &&
    !dismissed &&
    trigger &&
    !spans.some((span) => span.start < cursor && triggerStart < span.end)
      ? searchMentions(mentions, trigger[1]).slice(0, 8)
      : undefined;
  const display = (value: string, thread: Thread) =>
    showReferences(
      value,
      thread.turns.flatMap((turn) => turn.references ?? []),
      mentions,
    );
  function typeText(next: string, position: number) {
    setSpans(trackEdit(text, next, spans));
    edit(next);
    setCursor(position);
    setSelectionEnd(position);
    dismiss(false);
    setMentionIndex(0);
  }

  function chooseMention(option: Mention) {
    const label = `@${option.label}`;
    const updated = replaceText(text, spans, triggerStart, cursor, `${label} `);
    if (updated.text.length > 180) return;
    const end = triggerStart + label.length;
    nextCaret.current = end + 1;
    edit(updated.text);
    setSpans([...updated.spans, { start: triggerStart, end, mention: option }]);
    setCursor(end + 1);
    dismiss(true);
  }

  const label = (key: keyof typeof buttons) =>
    ledger && key === "confirm"
      ? guest
        ? "Xác nhận lưu vào bản thử"
        : live
          ? "Xác nhận ghi vào sổ"
          : "Xác nhận ghi vào Staging"
      : ledger && key === "view"
        ? "Xem hóa đơn"
        : buttons[key];

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll after a thread changes or a request adds a provisional turn
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [selected, current?.revision, pending, retry]);

  function open(id?: string) {
    select(id);
    edit("");
    setSpans([]);
    setPeriod("");
    setMeterIndex("");
    maskRange.current = undefined;
    if (!id) setNewChatPrivacy(true);
    setCursor(0);
    setSelectionEnd(0);
    dismiss(true);
    notify("");
    remove(undefined);
    setFailure("");
    setHistoryOpen(false);
  }

  async function send(event: Event | null, newThread = false) {
    if (inFlight.current) return;
    inFlight.current = true;

    const target = event === null ? removing : newThread ? undefined : current;
    const id = target?.id ?? crypto.randomUUID();
    const message = event
      ? "text" in event
        ? event.text
        : label(event.button)
      : undefined;
    const prepared =
      event && "text" in event && gemini && ledger
        ? prepareMessage(
            event.text,
            privacy && event.text === text ? spans : [],
            target?.revision ?? 0,
          )
        : undefined;
    if (prepared && prepared.text.length > 180) {
      notify(
        "Tin nhắn sau khi che dài quá 180 ký tự. Hãy rút gọn trước khi gửi.",
      );
      inFlight.current = false;
      return;
    }
    if (event && "text" in event && event.text !== text) {
      setSpans([]);
      edit(event.text);
    }
    notify("");
    setFailure("");
    setPending({
      caption: event
        ? gemini && "text" in event
          ? "Gemini đang đọc yêu cầu…"
          : "Đang kiểm tra yêu cầu…"
        : "Đang xóa cuộc trò chuyện…",
      message,
    });
    try {
      const input = {
        id,
        revision: target?.revision ?? 0,
        ...(prepared
          ? {
              event: { text: prepared.text },
              privacy: privacyMode,
              structured: privateV2
                ? {
                    period: period || undefined,
                    index: meterIndex || undefined,
                  }
                : undefined,
              references: prepared.references,
            }
          : event
            ? { event }
            : { remove: true }),
      };
      let result: Result;
      if (gemini && ledger && event && "text" in event) {
        for (let attempt = 0; ; attempt++) {
          setPending({ message, caption: "Đang đọc yêu cầu…" });
          result = await streamText(input, (label) =>
            setPending({ message, caption: label }),
          );
          if (guest || result.code !== "overload" || attempt >= 2) break;
          if (!(await waitToRetry(attempt === 0 ? 5 : 10))) return;
        }
      } else result = await runRehearsal(input);
      if (result.remaining !== undefined) setRemaining(result.remaining);
      if (!result.threads) {
        setFailure(result.code ?? "");
        notify(result.error ?? "Hãy thử lại sau.");
        return;
      }
      setThreads(result.threads);
      if (event || selected === id) open(event ? id : undefined);
    } catch {
      notify("Mất kết nối. Hãy tải lại để kiểm tra trước khi thử lại.");
    } finally {
      if (!event) remove(undefined);
      inFlight.current = false;
      setPending(undefined);
    }
  }

  function submit() {
    if (text.trim() && !removing) void send({ text }, !ledger && finished);
  }

  return (
    <section
      aria-label="Trợ lý Room Ledger"
      className="relative mx-auto grid h-[calc(100dvh-6.5rem)] min-h-72 max-w-350 overflow-hidden rounded-2xl border bg-background md:grid-cols-[15rem_minmax(0,1fr)]"
    >
      {historyOpen && (
        <button
          type="button"
          aria-label="Đóng lịch sử"
          className="absolute inset-0 z-10 bg-black/45 md:hidden"
          onClick={() => setHistoryOpen(false)}
        />
      )}
      <aside
        id="assistant-history"
        aria-label="Lịch sử trò chuyện"
        className={cn(
          "min-h-0 w-64 flex-col border-r bg-card/95 p-3 md:static md:flex md:w-auto md:bg-card/50",
          historyOpen ? "absolute inset-y-0 left-0 z-20 flex" : "hidden",
        )}
      >
        <Button
          disabled={busy}
          variant="outline"
          className="w-full justify-start rounded-xl"
          onClick={() => open()}
        >
          <Plus /> Cuộc trò chuyện mới
        </Button>
        <p className="mt-6 px-2 pb-2 font-medium text-muted-foreground text-xs">
          Gần đây
        </p>
        <div className="min-h-0 flex-1 overflow-auto">
          {threads.length === 0 && (
            <p className="px-2 text-muted-foreground text-sm">
              Chưa có cuộc trò chuyện
            </p>
          )}
          {threads.map((thread) => {
            const title = display(titleOf(thread), thread);
            return (
              <div
                key={thread.id}
                className="group/row flex items-center gap-1"
              >
                <button
                  type="button"
                  disabled={busy}
                  aria-current={selected === thread.id ? "true" : undefined}
                  onClick={() => open(thread.id)}
                  title={title}
                  className="mb-1 block h-10 min-w-0 flex-1 truncate rounded-lg px-3 text-left text-sm outline-offset-[-2px] hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-current:bg-muted aria-current:font-medium"
                >
                  {title}
                </button>
                <Menu.Root modal={false}>
                  <Menu.Trigger
                    disabled={busy}
                    aria-label={`Tùy chọn ${title}`}
                    className="mb-1 flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted data-popup-open:bg-muted md:opacity-0 md:group-hover/row:opacity-100 md:focus-visible:opacity-100 md:data-popup-open:opacity-100"
                  >
                    <Ellipsis className="size-4" aria-hidden />
                  </Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Positioner
                      side="bottom"
                      align="end"
                      sideOffset={4}
                      collisionPadding={8}
                      className="z-50"
                    >
                      <Menu.Popup className="max-w-[calc(100vw-1rem)] rounded-xl border bg-card p-1 shadow-lg outline-none">
                        <Menu.Item
                          className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm text-destructive outline-none data-highlighted:bg-muted"
                          onClick={() => askDelete(thread)}
                        >
                          <Trash2 className="size-4 shrink-0" aria-hidden />
                          Xóa cuộc trò chuyện
                        </Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.Root>
              </div>
            );
          })}
        </div>
        <p className="px-2 pt-3 text-muted-foreground text-xs">
          {guest
            ? "Lịch sử chỉ có trong phiên 30 phút này."
            : "Lịch sử lưu trong 30 ngày"}
        </p>
      </aside>
      <div className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)_auto]">
        <header className="flex min-w-0 items-center gap-2 border-b px-2 py-2 sm:px-4">
          <Button
            variant="ghost"
            size="icon"
            className="size-11 md:hidden"
            aria-label="Mở lịch sử"
            aria-expanded={historyOpen}
            aria-controls="assistant-history"
            onClick={() => setHistoryOpen(!historyOpen)}
          >
            <History />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-semibold">
              {current?.title ?? "Trợ lý Room Ledger"}
            </h1>
            <p className="truncate text-muted-foreground text-xs">
              {guest
                ? `Bản thử riêng · Còn ${remaining}/10 tin nhắn`
                : gemini
                  ? live
                    ? "Gemini 3.5 Flash-Lite"
                    : "Gemini 3.5 Flash-Lite · Dữ liệu mẫu"
                  : "Thử nghiệm · Dữ liệu mẫu"}
            </p>
          </div>
          {current && (
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label="Xóa hội thoại"
              disabled={busy}
              onClick={() => askDelete(current)}
            >
              <Trash2 />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="size-11 md:hidden"
            aria-label="Trò chuyện mới"
            disabled={busy}
            onClick={() => open()}
          >
            <Plus />
          </Button>
        </header>
        <div
          ref={scroll}
          className="min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-8"
        >
          <div
            className={cn(
              "mx-auto flex min-h-full w-full max-w-3xl flex-col gap-5 py-5",
              !current && !pending && "justify-center",
            )}
          >
            {!current && !pending && (
              <div className="space-y-5">
                <Logo className="size-12" />
                <div className="space-y-2">
                  <h2 className="font-semibold text-2xl tracking-tight sm:text-3xl">
                    Hôm nay bạn cần làm gì?
                  </h2>
                  <p className="text-muted-foreground text-sm">
                    {guest
                      ? "Thử ghi điện hoặc lập hóa đơn. Thay đổi chỉ hiển thị trong phiên của bạn."
                      : ledger
                        ? live
                          ? "Tra cứu hóa đơn, ghi điện và lập hóa đơn."
                          : "Ghi điện và lập hóa đơn cho các phòng mẫu trên Staging."
                        : "Thử ghi điện và lập hóa đơn bằng dữ liệu mẫu."}
                  </p>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {examples.map(({ title, text, icon: Icon }) => (
                    <button
                      type="button"
                      key={text}
                      aria-label={text}
                      onClick={() => void send({ text })}
                      className="flex min-h-16 items-center gap-3 rounded-2xl border bg-card p-3 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring sm:flex-col sm:items-start"
                    >
                      <Icon
                        aria-hidden
                        className="size-5 shrink-0 text-primary"
                      />
                      <span className="font-medium">{title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {current?.turns.map((turn) => (
              <div key={turn.sequence} className="space-y-4 wrap-anywhere">
                <p className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-muted px-4 py-2.5">
                  {display(turn.question, current)}
                </p>
                <div className="flex items-start gap-2.5 sm:gap-3">
                  <Logo className="mt-0.5 size-8" />
                  <div className="min-w-0 flex-1 space-y-2.5 leading-relaxed">
                    <Activity steps={turn.activity ?? []} />
                    <AssistantAnswer text={display(turn.answer, current)} />
                    {turn.contactTenantId && (
                      <Link
                        className="text-primary underline"
                        href={`/tenants/${turn.contactTenantId}#contact`}
                      >
                        Mở hồ sơ khách
                      </Link>
                    )}
                    {turn.sequence === current.revision && state && (
                      <>
                        {state.list && <InvoiceResults list={state.list} />}
                        {state.lists?.map((list, index) => (
                          <InvoiceResults
                            key={JSON.stringify([
                              list.filter,
                              list.rows[0]?.id,
                              index,
                            ])}
                            list={list}
                          />
                        ))}
                        {state.context?.existingInvoiceId ? (
                          <ExistingInvoices state={state} />
                        ) : (
                          state.status !== "idle" && (
                            <p className="flex w-fit items-center gap-2 rounded-lg bg-card px-2.5 py-1.5 font-medium text-muted-foreground text-sm">
                              <span
                                aria-hidden
                                className={cn(
                                  "size-2 rounded-full bg-primary",
                                  finished && "bg-muted-foreground",
                                )}
                              />
                              {state.receipt
                                ? guest
                                  ? "Đã lưu vào bản thử riêng"
                                  : live
                                    ? "Đã ghi vào sổ"
                                    : "Đã ghi vào Staging"
                                : statuses[state.status]}
                            </p>
                          )
                        )}
                        <Preview state={state} />
                        {state.status === "preview" &&
                          state.mode === "invoice" &&
                          !!state.context?.outstanding && (
                            <p className="text-muted-foreground text-sm">
                              Công nợ hóa đơn trước{" "}
                              {formatMoney(state.context.outstanding)} · theo
                              dõi riêng
                            </p>
                          )}
                        {state.link && !state.context?.existingInvoiceId && (
                          <Link
                            href={state.link}
                            className="inline-block rounded-lg px-2 py-1 font-medium text-primary underline-offset-4 hover:underline"
                          >
                            {state.link.startsWith("/invoices/")
                              ? "Mở hóa đơn"
                              : state.link === "/readings"
                                ? "Mở lịch sử điện"
                                : "Mở biểu mẫu lập hóa đơn"}
                          </Link>
                        )}
                        {!removing && state.actions.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {state.actions
                              .filter((key) => key !== "cancel")
                              .map((key) => (
                                <Button
                                  key={key}
                                  size="sm"
                                  variant={
                                    key === "confirm" ? "default" : "outline"
                                  }
                                  className="h-auto min-h-10 max-w-full whitespace-normal text-left"
                                  disabled={busy || !!text.trim()}
                                  onClick={() => void send({ button: key })}
                                >
                                  {label(key)}
                                </Button>
                              ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {pending && (
              <div className="space-y-4 wrap-anywhere">
                {pending.message && (
                  <p className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-muted px-4 py-2.5">
                    {pending.message}
                  </p>
                )}
                {retry !== undefined ? (
                  <div
                    role="status"
                    className="rounded-2xl border bg-card p-4 text-sm"
                  >
                    <p className="flex items-center gap-2 font-medium">
                      <Clock3 className="size-4 text-amber-500" />
                      Trợ lý đang bận
                    </p>
                    <p className="my-2 text-muted-foreground">
                      Tự thử lại sau {retry} giây. Tin nhắn của bạn vẫn được
                      giữ.
                    </p>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => settle(true)}>
                        Thử lại ngay
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => settle(false)}
                      >
                        Hủy
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p
                    className="flex items-center gap-2 text-muted-foreground text-sm"
                    role="status"
                  >
                    <LoaderCircle
                      className="size-4 motion-safe:animate-spin"
                      aria-hidden
                    />{" "}
                    {pending.caption}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
        <footer className="px-3 pb-3 sm:px-6">
          <div className="mx-auto max-w-3xl space-y-2">
            {error && (
              <div
                role="alert"
                className="rounded-xl border bg-card px-4 py-3 text-sm"
              >
                <p className="flex items-center gap-2">
                  <Clock3 className="size-4 shrink-0 text-amber-500" />
                  {error}
                </p>
                {(failure === "overload" || failure === "limit") && (
                  <div className="mt-2 flex gap-2">
                    <Button variant="outline" size="sm" onClick={submit}>
                      <RotateCw />
                      Thử lại
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        notify("");
                        composer.current?.focus();
                      }}
                    >
                      Chỉnh sửa
                    </Button>
                  </div>
                )}
              </div>
            )}
            <dialog
              ref={dialog}
              aria-labelledby="delete-heading"
              onCancel={() => remove(undefined)}
              className="fixed inset-0 m-auto w-[min(26rem,90vw)] rounded-2xl border bg-card p-6 text-foreground shadow-2xl backdrop:bg-black/60"
            >
              <h2 id="delete-heading" className="text-lg font-semibold">
                Xóa cuộc trò chuyện?
              </h2>
              <p className="mt-2 wrap-anywhere text-sm text-muted-foreground">
                Bạn sẽ xóa vĩnh viễn “
                {removing && display(titleOf(removing), removing)}”. Thao tác
                này không thể hoàn tác.
              </p>
              <div className="mt-6 flex flex-wrap justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    dialog.current?.close();
                    remove(undefined);
                  }}
                >
                  Giữ lại
                </Button>
                <Button
                  variant="destructive"
                  aria-label="Xóa cuộc trò chuyện này"
                  onClick={() => {
                    dialog.current?.close();
                    void send(null);
                  }}
                >
                  Xóa
                </Button>
              </div>
            </dialog>
            {canCompare && privacy && (spans.length > 0 || text) && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {spans.map((span) => (
                  <Button
                    key={span.start}
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    className="h-8 min-w-0 max-w-full"
                    aria-label={
                      span.mention
                        ? `Bỏ liên kết ${span.mention.label}`
                        : "Bỏ che đoạn văn"
                    }
                    onClick={() =>
                      setSpans(spans.filter((item) => item !== span))
                    }
                  >
                    {span.mention ? <AtSign /> : <LockKeyhole />}
                    <span className="truncate">
                      {span.mention?.label ?? text.slice(span.start, span.end)}
                    </span>
                    <X />
                  </Button>
                ))}
                {canMention && text && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-disabled={!canMask}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      if (canMask)
                        maskRange.current = {
                          start: cursor,
                          end: selectionEnd,
                        };
                    }}
                    onPointerCancel={() => {
                      maskRange.current = undefined;
                    }}
                    onClick={maskSelection}
                  >
                    <LockKeyhole /> Che đoạn đã chọn
                  </Button>
                )}
              </div>
            )}
            {matches && (
              <div className="max-h-48 overflow-auto rounded-xl border bg-card p-1">
                {matches.length === 0 && (
                  <p className="p-2 text-sm text-muted-foreground">
                    Không tìm thấy kết quả
                  </p>
                )}
                {matches.map((option, index) => (
                  <button
                    type="button"
                    key={`${option.kind}-${option.id}`}
                    id={`assistant-mention-${index}`}
                    className={cn(
                      "block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted",
                      index === mentionIndex && "bg-muted",
                    )}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => chooseMention(option)}
                  >
                    {option.label}
                    {option.detail && (
                      <span className="ml-2 text-muted-foreground">
                        {option.detail}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
            {canCompare && (
              <>
                <div
                  className={cn(
                    "flex flex-wrap items-center gap-x-2 gap-y-1 text-xs",
                    fixedPrivacy ? "justify-end" : "justify-between",
                  )}
                >
                  {!fixedPrivacy && (
                    <label className="inline-flex min-h-8 items-center gap-2">
                      Quyền riêng tư
                      <select
                        aria-label="Quyền riêng tư"
                        className="min-h-8 rounded-md border bg-card px-2"
                        value={
                          privateV2
                            ? "v2"
                            : privacyMode === "v1.5"
                              ? "v1.5"
                              : privacy
                                ? "v1"
                                : "off"
                        }
                        disabled={busy || !!current}
                        onChange={(event) => {
                          const value = event.target.value;
                          setNewChatPrivacy(
                            value === "v2" || value === "v1.5"
                              ? value
                              : value === "v1",
                          );
                          dismiss(true);
                        }}
                      >
                        <option value="off">Tắt</option>
                        <option value="v1">V1</option>
                        <option value="v1.5">
                          V1.5 · Che danh tính đã chọn
                        </option>
                        <option value="v2">V2</option>
                      </select>
                    </label>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy || !text.trim()}
                    onClick={() => previewDialog.current?.showModal()}
                  >
                    <Shield /> Xem trước tin gửi Gemini
                  </Button>
                </div>
                <dialog
                  ref={previewDialog}
                  aria-labelledby="assistant-privacy-preview"
                  className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border bg-card p-5 text-foreground backdrop:bg-black/60"
                >
                  <h2 id="assistant-privacy-preview" className="font-semibold">
                    Xem trước nội dung tin nhắn
                  </h2>
                  <p className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap wrap-anywhere rounded-lg bg-muted p-3 text-sm">
                    {outgoing.text}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {privacy
                      ? `${spans.length} đoạn hoặc mục đã che.`
                      : "Đang gửi nguyên văn để so sánh."}{" "}
                    {privateV2
                      ? "Kỳ và chỉ số ở ô riêng được gửi bằng mã tham chiếu. Nội dung tự gõ có thể được gửi nguyên văn."
                      : privacyMode === "v1.5"
                        ? "Gemini nhận số tiền, kỳ và chỉ số khi cần. Tên hoặc số phòng tự gõ có thể được gửi nguyên văn."
                        : "Gemini còn nhận ngữ cảnh hội thoại và dữ liệu nghiệp vụ mẫu khi cần."}
                  </p>
                  <div className="mt-4 flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => previewDialog.current?.close()}
                    >
                      Đóng
                    </Button>
                    <Button
                      type="button"
                      disabled={outgoing.text.length > 180}
                      onClick={() => {
                        previewDialog.current?.close();
                        submit();
                      }}
                    >
                      Gửi
                    </Button>
                  </div>
                </dialog>
              </>
            )}
            <form
              className="flex items-end gap-2 rounded-2xl border bg-card p-2 focus-within:border-primary/70"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              {canMention && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Nhắc đến phòng, khách thuê, hợp đồng hoặc hóa đơn"
                  onClick={() => {
                    const field = composer.current;
                    if (!field || text.length >= 178) return;
                    const position = field.selectionStart;
                    if (
                      spans.some(
                        (span) =>
                          span.start < field.selectionEnd &&
                          position < span.end,
                      )
                    )
                      return;
                    const insertion =
                      position > 0 && !/\s/.test(text[position - 1])
                        ? " @"
                        : "@";
                    const update = replaceText(
                      text,
                      spans,
                      position,
                      field.selectionEnd,
                      insertion,
                    );
                    nextCaret.current = position + insertion.length;
                    edit(update.text);
                    setSpans(update.spans);
                    setCursor(position + insertion.length);
                    setMentionIndex(0);
                    dismiss(false);
                  }}
                >
                  <AtSign />
                </Button>
              )}
              <textarea
                ref={composer}
                rows={2}
                className="min-h-11 min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 outline-none"
                name="message"
                aria-label="Tin nhắn"
                aria-describedby={
                  canCompare ? "assistant-privacy-note" : undefined
                }
                maxLength={180}
                disabled={busy || !!removing}
                placeholder={
                  !ledger && finished
                    ? "Nhập để bắt đầu cuộc trò chuyện mới…"
                    : "Nhắn cho trợ lý…"
                }
                value={pending?.message ? "" : text}
                onChange={(e) => {
                  notify("");
                  typeText(e.target.value, e.target.selectionStart);
                }}
                onSelect={(e) => {
                  setCursor(e.currentTarget.selectionStart);
                  setSelectionEnd(e.currentTarget.selectionEnd);
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (matches && e.key === "Escape") {
                    e.preventDefault();
                    dismiss(true);
                    return;
                  }
                  if (
                    matches?.length &&
                    (e.key === "ArrowUp" || e.key === "ArrowDown")
                  ) {
                    e.preventDefault();
                    const delta = e.key === "ArrowDown" ? 1 : -1;
                    const next =
                      (mentionIndex + delta + matches.length) % matches.length;
                    setMentionIndex(next);
                    document
                      .getElementById(`assistant-mention-${next}`)
                      ?.scrollIntoView({ block: "nearest" });
                    return;
                  }
                  const option = matches?.[mentionIndex];
                  if (option && e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    chooseMention(option);
                    return;
                  }
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    submit();
                  }
                }}
              />
              <Button
                aria-label="Gửi"
                type="submit"
                disabled={busy || !!removing || !text.trim()}
                size="icon"
                className="size-11"
              >
                <ArrowUp />
              </Button>
            </form>
            {privateV2 && (
              <div className="flex flex-wrap gap-2 text-xs">
                <label className="flex items-center gap-2">
                  Kỳ tính tiền
                  <input
                    type="month"
                    className="min-h-8 rounded-md border bg-card px-2"
                    value={period}
                    disabled={busy}
                    onChange={(event) => setPeriod(event.target.value)}
                  />
                </label>
                <label className="flex items-center gap-2">
                  Chỉ số điện
                  <input
                    inputMode="numeric"
                    maxLength={8}
                    className="min-h-8 w-24 rounded-md border bg-card px-2"
                    value={meterIndex}
                    disabled={busy}
                    onChange={(event) =>
                      setMeterIndex(event.target.value.replace(/\D/g, ""))
                    }
                  />
                </label>
              </div>
            )}
            <p
              id="assistant-privacy-note"
              className="text-center text-muted-foreground text-xs"
            >
              {guest
                ? "Chỉ dùng dữ liệu giả. Tin nhắn có thể gửi tới dịch vụ AI. Phiên hết hạn sau 30 phút."
                : ledger && gemini
                  ? privacy
                    ? "Tin nhắn có thể được gửi tới Gemini. Dùng @ hoặc bôi đen để che thông tin riêng tư."
                    : "Tin nhắn được gửi nguyên văn tới Gemini. Tránh nhập thông tin riêng tư."
                  : ledger
                    ? "Staging · Ghi vào sổ dữ liệu mẫu khi xác nhận"
                    : "Mô phỏng tháng 01/2027 · Không ghi vào sổ trọ"}
            </p>
          </div>
        </footer>
      </div>
    </section>
  );
}

function ExistingInvoices({ state }: { state: Thread["state"] }) {
  const context = state.context;
  if (!context?.existingInvoiceId) return null;
  const bills = context.nearby?.length
    ? context.nearby
    : [
        {
          id: context.existingInvoiceId,
          period: context.month.period,
          paid: context.existing === "paid",
          status: context.invoiceStatus,
        },
      ];

  return (
    <section
      aria-label={`Hóa đơn phòng ${state.room}`}
      className="max-w-xl rounded-xl border bg-card text-sm"
    >
      <p className="px-3 py-2 font-medium">Hóa đơn phòng {state.room}</p>
      <ul>
        {bills.map((bill) => (
          <li className="border-t" key={bill.id}>
            <Link
              href={`/invoices/${bill.id}`}
              className="flex min-h-11 items-center gap-2 px-3 py-2 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="font-medium text-primary">
                Kỳ {formatPeriod(bill.period)}
              </span>
              <span className="ml-auto text-right text-muted-foreground">
                {
                  invoiceStatusText[
                    bill.status ?? (bill.paid ? "paid" : "unpaid")
                  ]
                }
              </span>
              <ArrowUpRight
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function InvoiceResults({
  list,
}: {
  list: NonNullable<Thread["state"]["list"]>;
}) {
  const labels = {
    open: "Còn phải thu",
    unpaid: "Chưa đóng",
    partial: "Đã đóng một phần",
    paid: "Đã thanh toán",
    refund_due: "Cần hoàn",
    all: "Tất cả trạng thái",
  };
  const { filter } = list;
  return (
    <div className="rounded-xl border bg-card p-3 text-sm">
      <p>
        {filter.room ? `Phòng ${filter.room}` : "Tất cả phòng"} ·{" "}
        {filter.period ? formatPeriod(filter.period) : "Tất cả kỳ"} ·{" "}
        {labels[filter.status ?? "all"]}
      </p>
      <p className="py-2 font-medium">
        {list.count} hóa đơn · Còn phải thu {formatMoney(list.totalDue)}
      </p>
      {list.rows.map((row) => (
        <Link
          key={row.id}
          href={`/invoices/${row.id}`}
          className="flex flex-wrap justify-between gap-x-3 border-t py-3 hover:underline"
        >
          <span className="text-primary">
            P.{row.room} · {formatPeriod(row.period)}
          </span>
          <span>
            {row.moved ? "Đã chuyển sang thanh lý" : labels[row.status]}
            {row.due > 0 && ` · Còn ${formatMoney(row.due)}`}
          </span>
        </Link>
      ))}
      {list.count > list.rows.length && (
        <p>
          Đang hiện {list.rows.length} hóa đơn gần nhất. Hãy chọn kỳ hoặc phòng
          để xem thêm.
        </p>
      )}
    </div>
  );
}
