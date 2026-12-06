"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  closeOnBackdrop?: boolean;
}

export function Dialog({
  open,
  onClose,
  title,
  subtitle,
  children,
  closeOnBackdrop = true,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    const handleClose = () => {
      dlg.returnValue = "";
      onClose();
    };

    dlg.addEventListener("close", handleClose);

    // Fallback light-dismiss when closedby="any" is unsupported
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = closeOnBackdrop && isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (closeOnBackdrop && pressedOutside && isOutside(e) && !("closedBy" in HTMLDialogElement.prototype)) {
        dlg.close("dismiss");
      }
      pressedOutside = false;
    };

    dlg.addEventListener("pointerdown", onPointerDown);
    dlg.addEventListener("pointerup", onPointerUp);

    return () => {
      dlg.removeEventListener("close", handleClose);
      dlg.removeEventListener("pointerdown", onPointerDown);
      dlg.removeEventListener("pointerup", onPointerUp);
    };
  }, [onClose, closeOnBackdrop]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...(closeOnBackdrop ? ({ closedby: "any" } as Record<string, string>) : {})}
      className="w-full rounded-2xl border border-gray-200 bg-white p-0 text-gray-900 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-6 py-4">
        <div>
          <h1 id={titleId} className="text-lg font-bold text-gray-900">
            {title}
          </h1>
          {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close("close-button")}
          aria-label="Close dialog"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="overflow-y-auto px-6 py-5 max-h-[calc(85dvh-5rem)]">{children}</div>
    </dialog>
  );
}
