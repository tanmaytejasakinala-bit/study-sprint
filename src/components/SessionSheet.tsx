"use client";

import { useEffect, useId, useRef } from "react";
import type { StudySession } from "@/lib/study";
import { Icon } from "./icons";
import { SessionForm } from "./SessionForm";

type SessionSheetProps = {
  today: string;
  onClose: () => void;
  onSave: (values: Omit<StudySession, "id" | "createdAt">) => void;
} & (
  | { mode: "add"; initialSubject?: string }
  | {
      mode: "edit";
      initial: Pick<StudySession, "date" | "subject" | "topic" | "minutes" | "confidence">;
    }
);

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export function SessionSheet(props: SessionSheetProps) {
  const { mode, today, onClose, onSave } = props;
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("sheet-open");

    const autofocusTarget = dialog.querySelector<HTMLElement>("[data-autofocus]");
    (autofocusTarget ?? dialog).focus({ preventScroll: true });

    function getFocusable(): HTMLElement[] {
      if (!dialog) return [];
      return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) =>
          !element.hasAttribute("hidden") &&
          (element.offsetWidth > 0 || element.offsetHeight > 0),
      );
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialog?.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !dialog?.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialog?.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      document.body.classList.remove("sheet-open");
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [onClose]);

  return (
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="sheet-handle" aria-hidden="true" />
        <header className="sheet-head">
          <div>
            <p className="panel-kicker">{mode === "edit" ? "Update log" : "Quick log"}</p>
            <h2 id={titleId} className="panel-title">
              {mode === "edit" ? "Edit session" : "Add a session"}
            </h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <Icon name="x" size={20} />
          </button>
        </header>
        <SessionForm
          mode={mode}
          today={today}
          initial={mode === "edit" ? props.initial : undefined}
          initialSubject={mode === "add" ? props.initialSubject : undefined}
          onSave={onSave}
        />
      </div>
    </div>
  );
}
