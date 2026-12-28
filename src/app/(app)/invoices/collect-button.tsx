"use client";

import { Banknote, HandCoins, Landmark } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { FormError } from "@/components/form";
import { ActionContent, actionStyle } from "@/components/list-parts";
import { Modal } from "@/components/modal";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { collectAll } from "./actions";

/** Collects everything an invoice still needs without leaving the list. */
export function CollectButton({
  payment,
  roomNumber,
  title,
}: {
  payment: Parameters<typeof collectAll>[0];
  roomNumber: string;
  title: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(
    collectAll.bind(null, payment),
    {},
  );
  return (
    <>
      <button
        type="button"
        title="Thu đủ"
        aria-label={`Thu đủ hóa đơn phòng ${roomNumber}, ${title}`}
        className={actionStyle("yellow")}
        onClick={() => setOpen(true)}
      >
        <ActionContent icon={HandCoins} label="Thu đủ" />
      </button>
      {open && (
        <Modal
          title={`Thu đủ phòng ${roomNumber}`}
          description={`${title}, ghi nhận hôm nay`}
          onClose={() => setOpen(false)}
        >
          <form action={formAction} className="space-y-4">
            <p className="font-bold text-3xl tabular-nums">
              {formatMoney(payment.amount)}
            </p>
            <FormError state={state} />
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="submit"
                name="method"
                value="transfer"
                disabled={pending}
              >
                <Landmark aria-hidden /> Chuyển khoản
              </Button>
              <Button
                type="submit"
                name="method"
                value="cash"
                disabled={pending}
              >
                <Banknote aria-hidden /> Tiền mặt
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <Link
                href={`/invoices/${payment.invoiceId}#payment`}
                className="py-2 font-semibold text-primary text-sm hover:underline"
              >
                Thu một phần hoặc ngày khác
              </Link>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOpen(false)}
              >
                Thôi
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
