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

type CollectProps = {
  payment: Parameters<typeof collectAll>[0];
  roomNumber: string;
  title: string;
};

/** Collects everything an invoice still needs without leaving the list. */
export function CollectButton(props: CollectProps) {
  const { roomNumber, title } = props;
  const [open, setOpen] = useState(false);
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
      {open && <CollectForm {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function CollectForm({
  payment,
  roomNumber,
  title,
  onClose,
}: CollectProps & { onClose: () => void }) {
  const [state, formAction, pending] = useActionState(
    collectAll.bind(null, payment),
    {},
  );
  return (
    <Modal
      pending={pending}
      title={`Thu đủ phòng ${roomNumber}`}
      description={`${title}, ghi nhận hôm nay`}
      onClose={onClose}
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
          <Button type="submit" name="method" value="cash" disabled={pending}>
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
            data-initial-focus=""
            variant="ghost"
            disabled={pending}
            onClick={onClose}
          >
            Thôi
          </Button>
        </div>
      </form>
    </Modal>
  );
}
