"use client";
import { ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import type { Thread } from "@/assistant/history";
import { buttons } from "@/assistant/labels";
import { Button } from "@/components/ui/button";
import { formatMoney, formatNumber } from "@/lib/format";
import { runRehearsal } from "./actions";

const examples = [
  "Tạo hóa đơn phòng 9",
  "P8 điện 12548",
  "Lên bill P3",
  "Tạo hóa đơn phòng 4",
];
export function Lab({ initial }: { initial: Thread[] }) {
  const [threads, setThreads] = useState(initial);
  const [selected, select] = useState<string | undefined>(initial[0]?.id);
  const [text, edit] = useState("");
  const [error, notify] = useState("");
  const [removing, remove] = useState(false);
  const [busy, run] = useTransition();
  const current = threads.find((t) => t.id === selected);
  const state = current?.state;
  const draft = state?.draft;
  function open(id?: string) {
    select(id);
    edit("");
    notify("");
    remove(false);
  }
  function send(
    event: { text: string } | { button: keyof typeof buttons } | null,
  ) {
    if (busy) return;
    const id = current?.id ?? crypto.randomUUID();
    run(async () => {
      try {
        const result = await runRehearsal({
          id,
          revision: current?.revision ?? 0,
          ...(event ? { event } : { remove: true }),
        });
        if (!result.threads) {
          notify(result.error);
          return;
        }
        setThreads(result.threads);
        open(event ? id : undefined);
      } catch {
        notify("Mất kết nối. Hãy tải lại để kiểm tra trước khi thử lại.");
      }
    });
  }
  return (
    <section className="mx-auto max-w-3xl space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="h-10 min-w-0 flex-1 truncate rounded-xl border bg-card px-2 text-sm"
          disabled={busy}
          aria-label="Chọn cuộc trò chuyện"
          value={selected ?? ""}
          onChange={(e) => open(e.target.value || undefined)}
        >
          <option value="">Cuộc trò chuyện mới</option>
          {threads.map((t) => (
            <option key={t.id} value={t.id}>
              {t.turns[0].question.slice(0, 36)}
            </option>
          ))}
        </select>
        <Button
          size="icon"
          disabled={busy}
          variant="secondary"
          aria-label="Trò chuyện mới"
          onClick={() => open()}
        >
          <Plus />
        </Button>
        {current && (
          <Button
            size="icon"
            disabled={busy}
            variant="ghost"
            aria-label="Xóa hội thoại"
            onClick={() => remove(!removing)}
          >
            <Trash2 />
          </Button>
        )}
      </div>
      {removing && (
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busy}
            variant="destructive"
            onClick={() => send(null)}
          >
            Xóa cuộc trò chuyện này
          </Button>
          <Button disabled={busy} variant="ghost" onClick={() => remove(false)}>
            Giữ lại
          </Button>
        </div>
      )}
      {!current && (
        <div className="space-y-4 py-5">
          <h2 className="font-semibold text-lg">
            Thử ghi điện hoặc lập hóa đơn
          </h2>
          <p className="text-muted-foreground text-sm">
            Dùng phòng mẫu từ 1 đến 99. Phòng 9 đang chờ chỉ số, phòng 3 đã có
            hóa đơn, phòng 4 mới nhận phòng.
          </p>
          <div className="flex flex-wrap gap-2">
            {examples.map((sample) => (
              <Button
                key={sample}
                variant="outline"
                disabled={busy}
                onClick={() => send({ text: sample })}
              >
                {sample}
              </Button>
            ))}
          </div>
        </div>
      )}
      {current && (
        <div className="space-y-4 wrap-anywhere" aria-live="polite">
          {current.turns.map((turn) => (
            <div className="space-y-2" key={turn.sequence}>
              <p className="ml-auto w-fit max-w-11/12 rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-primary-foreground">
                {turn.question}
              </p>
              <p className="w-fit max-w-11/12 rounded-2xl rounded-bl-sm bg-muted px-4 py-2">
                {turn.answer}
              </p>
            </div>
          ))}
        </div>
      )}
      {state?.room !== undefined && (
        <div className="space-y-2 rounded-xl border p-4 text-sm tabular-nums">
          <strong>Phòng {state.room} · 01/2027</strong>
          {state.index !== undefined && (
            <p>Chỉ số mới {formatNumber(state.index)} kWh</p>
          )}
          {draft?.reading && (
            <p className="text-muted-foreground">
              Điện {formatNumber(draft.reading.previousIndex)} →{" "}
              {formatNumber(draft.reading.currentIndex)} ·{" "}
              {formatMoney(draft.reading.unitPrice)}/kWh
            </p>
          )}
          {draft?.lines.map((line) => (
            <div key={line.kind} className="flex justify-between gap-3">
              <span>{line.description}</span>
              <span className="whitespace-nowrap">
                {formatMoney(line.amount)}
              </span>
            </div>
          ))}
          {draft && (
            <div className="flex justify-between border-t pt-3 font-bold">
              <span>Tổng cộng</span>
              <span>{formatMoney(draft.total)}</span>
            </div>
          )}
        </div>
      )}
      {current?.guidance && (
        <details className="text-muted-foreground text-sm">
          <summary className="cursor-pointer">
            {current.guidance.domain} · {current.guidance.title}
          </summary>
          <ul className="list-disc space-y-1 pl-5 pt-2">
            {current.guidance.rules.map((rule) => (
              <li key={rule.id}>{rule.label}</li>
            ))}
          </ul>
        </details>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!removing && (
        <div className="flex flex-wrap gap-2">
          {state?.actions.map((key) => (
            <Button
              key={key}
              variant={key === "cancel" ? "outline" : "default"}
              disabled={busy || !!text.trim()}
              onClick={() => send({ button: key })}
            >
              {buttons[key]}
            </Button>
          ))}
        </div>
      )}
      {state?.actions.length === 0 ? (
        <Button disabled={busy} onClick={() => open()}>
          Thử yêu cầu khác
        </Button>
      ) : (
        <form
          className="flex items-center gap-2 rounded-2xl border p-2 focus-within:border-primary"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) send({ text });
          }}
        >
          <input
            className="h-11 min-w-0 flex-1 px-2 outline-none"
            name="message"
            aria-label="Tin nhắn"
            autoComplete="off"
            maxLength={180}
            disabled={busy || removing}
            placeholder="Nhập yêu cầu…"
            value={text}
            onChange={(e) => edit(e.target.value)}
          />
          <Button
            aria-label="Gửi"
            type="submit"
            disabled={busy || removing || !text.trim()}
            size="icon"
            className="size-11"
          >
            <ArrowUp />
          </Button>
        </form>
      )}
      <p className="text-muted-foreground text-xs">
        Chỉ nhập dữ liệu giả. Lịch sử riêng trong 30 ngày. Tác vụ hết hạn sau 15
        phút.
      </p>
    </section>
  );
}
