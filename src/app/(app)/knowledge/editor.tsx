"use client";

import { useActionState } from "react";
import {
  type FormAction,
  FormActions,
  FormError,
  TextField,
} from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { Button } from "@/components/ui/button";

export function KnowledgeEditor({
  action,
  initial,
}: {
  action: FormAction;
  initial?: { title: string; summary: string; text: string; terms: string };
}) {
  const [state, save, pending] = useActionState(action, {});
  const error = state.fieldErrors?.text;
  return (
    <form action={save} className="space-y-4">
      {!initial && (
        <TextField
          name="key"
          label="Mã tài liệu"
          hint="Ví dụ quy-trinh-ban-giao. Mã được giữ cố định."
          state={state}
          required
        />
      )}
      <TextField
        name="title"
        label="Tiêu đề"
        state={state}
        defaultValue={initial?.title}
        required
      />
      <TextField
        name="summary"
        label="Mô tả ngắn"
        hint="Giúp trợ lý chọn tài liệu phù hợp."
        state={state}
        defaultValue={initial?.summary}
      />
      <TextField
        name="terms"
        label="Từ khóa"
        hint="Ngăn cách bằng dấu phẩy."
        state={state}
        defaultValue={initial?.terms}
      />
      <div className="space-y-1.5">
        <label htmlFor="knowledge-text" className="block font-semibold text-sm">
          Nội dung
        </label>
        <p id="knowledge-hint" className="text-muted-foreground text-sm">
          Dùng văn bản hoặc Markdown. Nội dung đã xuất bản có thể được gửi cho
          mô hình AI khi trợ lý tra cứu.
        </p>
        <textarea
          id="knowledge-text"
          name="text"
          className="min-h-56 w-full rounded-xl border bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
          rows={12}
          maxLength={30_000}
          required
          aria-invalid={!!error}
          aria-describedby={
            error ? "knowledge-hint knowledge-error" : "knowledge-hint"
          }
          defaultValue={state.values?.text ?? initial?.text}
        />
        {error && (
          <p id="knowledge-error" className="text-destructive text-sm">
            {error}
          </p>
        )}
      </div>
      <FormError state={state} />
      <FormActions>
        <Button type="submit" disabled={pending}>
          {pending ? "Đang lưu…" : "Lưu bản nháp"}
        </Button>
        <LinkButton href="/knowledge" variant="outline">
          Về danh sách
        </LinkButton>
      </FormActions>
    </form>
  );
}
