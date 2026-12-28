"use client";

import { useId } from "react";
import { createPortal } from "react-dom";

/** A small window over the page. Rendered only while it is open. */
export function Modal({
  title,
  description,
  onClose,
  pending,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  pending: boolean;
  children: React.ReactNode;
}) {
  const titleId = useId();
  return createPortal(
    <dialog
      ref={(dialog) => {
        if (dialog && !dialog.open) {
          dialog.showModal();
          dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
        }
      }}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        if (pending) event.preventDefault();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm space-y-4 rounded-2xl bg-card p-5 text-foreground shadow-xl backdrop:bg-slate-900/50"
    >
      <div>
        <h2 id={titleId} className="font-bold text-lg">
          {title}
        </h2>
        {description && (
          <p className="text-muted-foreground text-sm">{description}</p>
        )}
      </div>
      {children}
    </dialog>,
    document.body,
  );
}
