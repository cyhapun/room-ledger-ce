"use client";

import { UserPlus } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { FormActions, FormError, TextField } from "@/components/form";
import { Modal } from "@/components/modal";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/forms";
import { addPerson } from "./actions";

/** Someone who lives in the room without signing the contract. */
export function AddPersonButton({
  contractId,
  roomNumber,
}: {
  contractId: string;
  roomNumber: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          setState({});
          setOpen(true);
        }}
      >
        <UserPlus aria-hidden /> Thêm người ở
      </Button>
      {open && (
        <Modal
          pending={pending}
          title={`Thêm người ở phòng ${roomNumber}`}
          description="Người ở cùng, không đứng tên hợp đồng."
          onClose={() => setOpen(false)}
        >
          <form
            action={(formData) =>
              startTransition(async () => {
                const result = await addPerson(contractId, formData);
                setState(result);
                setOpen(result.error !== undefined);
              })
            }
            className="space-y-4"
          >
            <TextField
              name="fullName"
              label="Họ và tên"
              state={state}
              autoFocus
              required
            />
            <TextField
              name="relation"
              label="Quan hệ (nếu có)"
              hint="Ví dụ: mẹ, vợ, em, bạn."
              state={state}
            />
            <TextField
              name="phone"
              label="Số điện thoại (nếu có)"
              state={state}
              inputMode="tel"
            />
            <TextField
              name="nationalId"
              label="Số CCCD (nếu có)"
              state={state}
            />
            <FormError state={state} />
            <FormActions>
              <Button type="submit" disabled={pending}>
                Thêm
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={pending}
                onClick={() => setOpen(false)}
              >
                Thôi
              </Button>
            </FormActions>
            <Link
              href={`/contracts/${contractId}/edit`}
              className="block font-semibold text-primary text-sm hover:underline"
            >
              Chọn người đã có trong danh sách khách
            </Link>
          </form>
        </Modal>
      )}
    </>
  );
}
