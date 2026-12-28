"use client";

import { CalendarSync } from "lucide-react";
import { useState, useTransition } from "react";
import { FormActions, FormError, TextField } from "@/components/form";
import { ActionContent, actionStyle } from "@/components/list-parts";
import { Modal } from "@/components/modal";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/forms";
import { renew } from "./actions";

/** Agrees on a later end, or on none. */
export function RenewButton({
  contractId,
  roomNumber,
  currentEnd,
  suggestedEnd,
  inList = false,
}: {
  contractId: string;
  roomNumber: string;
  currentEnd: string | null;
  suggestedEnd: string;
  /** Looks like the other actions of a row. */
  inList?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  const show = () => {
    setState({});
    setOpen(true);
  };
  return (
    <>
      {inList ? (
        <button
          type="button"
          title="Gia hạn"
          aria-label={`Gia hạn hợp đồng phòng ${roomNumber}`}
          className={actionStyle("blue")}
          onClick={show}
        >
          <ActionContent icon={CalendarSync} label="Gia hạn" />
        </button>
      ) : (
        <Button type="button" variant="outline" onClick={show}>
          <CalendarSync aria-hidden /> Gia hạn
        </Button>
      )}
      {open && (
        <Modal
          title={`Gia hạn phòng ${roomNumber}`}
          description="Tiền thuê, tiền cọc và hóa đơn giữ nguyên."
          onClose={() => setOpen(false)}
        >
          <form
            action={(formData) =>
              startTransition(async () => {
                const result = await renew(contractId, currentEnd, formData);
                setState(result);
                setOpen(result.error !== undefined);
              })
            }
            className="space-y-4"
          >
            <TextField
              name="plannedEndDate"
              label="Ở tới ngày"
              type="date"
              state={state}
              defaultValue={suggestedEnd}
            />
            <FormError state={state} />
            <FormActions>
              <Button type="submit" disabled={pending}>
                Gia hạn
              </Button>
              <Button
                type="submit"
                name="withoutEnd"
                value="yes"
                variant="outline"
                disabled={pending}
              >
                Không hẹn ngày
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOpen(false)}
              >
                Thôi
              </Button>
            </FormActions>
          </form>
        </Modal>
      )}
    </>
  );
}
