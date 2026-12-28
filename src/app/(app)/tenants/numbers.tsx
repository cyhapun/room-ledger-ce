"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { showNumbers } from "./actions";

type Numbers = { nationalId: string | null; phone: string | null };

/** Masked numbers, with a button that asks the server for the full ones. */
export function TenantNumbers({
  tenantId,
  masked,
}: {
  tenantId: string;
  masked: Numbers;
}) {
  const [full, setFull] = useState<Numbers>();
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const { nationalId, phone } = full ?? masked;

  function show() {
    startTransition(async () => {
      try {
        setFull(await showNumbers(tenantId));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Số CCCD</dt>
        <dd className="tabular-nums">{nationalId ?? "Chưa có"}</dd>
        <dt className="text-muted-foreground">Điện thoại</dt>
        <dd className="tabular-nums">
          {full?.phone ? (
            <a href={`tel:${full.phone}`} className="text-primary underline">
              {full.phone}
            </a>
          ) : (
            (phone ?? "Chưa có")
          )}
        </dd>
      </dl>
      {!full && (masked.nationalId || masked.phone) && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={show}
          disabled={pending}
        >
          <Eye aria-hidden /> Hiện đầy đủ
        </Button>
      )}
      {full && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setFull(undefined)}
        >
          <EyeOff aria-hidden /> Che lại số
        </Button>
      )}
      {failed && (
        <p role="alert" className="text-destructive text-sm">
          Không hiện được. Hãy thử lại.
        </p>
      )}
    </div>
  );
}
