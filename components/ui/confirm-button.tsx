"use client";

// A button that writes data only after one question.
//
// Ahmed's rule (23 December 2026): no single click writes anything. One question, two buttons, and
// the question names the person or document and the outcome. Destructive actions also say that they
// cannot be undone. The dialog is the app's own accessible one (useConfirmDialog), so keyboard and
// screen readers behave the same everywhere.
import {useState, type CSSProperties, type ReactNode} from "react";
import {useConfirmDialog} from "./use-confirm-dialog";

export default function ConfirmButton({
  question,
  detail,
  irreversible = false,
  confirmLabel,
  cancelLabel,
  ariaLabel,
  onConfirm,
  className,
  disabled,
  type = "button",
  style,
  pressed,
  describedBy,
  children,
}: {
  question: string;
  detail?: string;
  irreversible?: boolean;
  confirmLabel?: string;
  cancelLabel?: string;
  // An icon-only control has no words of its own, so it carries its name here. The booking-cancel X
  // was passed aria-label and this component dropped it, so the button reached the page unnamed
  // (26 December, measured on 2b3802a3).
  ariaLabel?: string;
  onConfirm: () => void | Promise<void>;
  className?: string;
  disabled?: boolean;
  type?: "button" | "submit";
  // A themed swatch keeps its own colours, and a toggle keeps its pressed state; both are
  // presentation, so they pass through untouched.
  style?: CSSProperties;
  pressed?: boolean;
  // A control that can be disabled says why, in the words already on the screen: point at the
  // status line rather than repeat it (24 Dec QA — a greyed check-in gave no reason at all).
  describedBy?: string;
  children: ReactNode;
}) {
  const {confirm, dialog} = useConfirmDialog();
  const [busy, setBusy] = useState(false);

  async function ask() {
    if (busy) return;
    const ok = await confirm({
      title: question,
      description: irreversible
        ? [detail, "لا يمكن التراجع عن هذه الخطوة. / This cannot be undone."].filter(Boolean).join(" ")
        : detail,
      confirmLabel,
      cancelLabel,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type={type} className={className} style={style} aria-pressed={pressed} aria-describedby={describedBy} aria-label={ariaLabel} disabled={disabled || busy} onClick={ask}>
        {children}
      </button>
      {dialog}
    </>
  );
}
