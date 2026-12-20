"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  EARLIEST_DATE,
  MAX_SESSION_MINUTES,
  SUBJECT_SUGGESTIONS,
  validateSessionDraft,
  type SessionDraft,
  type SessionErrors,
  type SessionField,
  type StudySession,
} from "@/lib/study";
import { Icon } from "./icons";

const FIELD_ORDER: SessionField[] = ["date", "subject", "topic", "minutes", "confidence"];

const CONFIDENCE_WORDS: Record<number, string> = {
  1: "shaky",
  2: "unsure",
  3: "getting there",
  4: "confident",
  5: "solid",
};

export interface FocusRequest {
  subject?: string;
  nonce: number;
}

interface SessionFormProps {
  mode: "add" | "edit";
  today: string;
  initial?: Pick<StudySession, "date" | "subject" | "topic" | "minutes" | "confidence">;
  initialSubject?: string;
  focusRequest?: FocusRequest | null;
  onSave: (values: Omit<StudySession, "id" | "createdAt">) => void;
}

function buildInitialDraft(
  mode: "add" | "edit",
  today: string,
  initial: SessionFormProps["initial"],
  initialSubject?: string,
): SessionDraft {
  if (mode === "edit" && initial) {
    return {
      date: initial.date,
      subject: initial.subject,
      topic: initial.topic,
      minutes: String(initial.minutes),
      confidence: String(initial.confidence),
    };
  }
  return {
    date: today,
    subject: initialSubject ?? "",
    topic: "",
    minutes: "",
    confidence: "",
  };
}

export function SessionForm({
  mode,
  today,
  initial,
  initialSubject,
  focusRequest,
  onSave,
}: SessionFormProps) {
  const uid = useId();
  const [values, setValues] = useState<SessionDraft>(() =>
    buildInitialDraft(mode, today, initial, initialSubject),
  );
  const [errors, setErrors] = useState<SessionErrors>({});
  const inputRefs = useRef<Partial<Record<SessionField, HTMLInputElement | null>>>({});
  const lastNonce = useRef<number | null>(null);

  useEffect(() => {
    if (!focusRequest || focusRequest.nonce === lastNonce.current) return;
    lastNonce.current = focusRequest.nonce;

    if (focusRequest.subject !== undefined) {
      setValues((previous) => ({ ...previous, subject: focusRequest.subject ?? "" }));
      setErrors((previous) => {
        if (!previous.subject) return previous;
        const next = { ...previous };
        delete next.subject;
        return next;
      });
    }

    const input = inputRefs.current.subject;
    if (input) {
      input.focus({ preventScroll: true });
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      input.scrollIntoView({
        block: "center",
        behavior: reduceMotion ? "auto" : "smooth",
      });
    }
  }, [focusRequest]);

  function clearError(field: SessionField) {
    setErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  function updateField(field: SessionField, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    clearError(field);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateSessionDraft(values, today);
    if (!result.ok) {
      setErrors(result.errors);
      const firstInvalid = FIELD_ORDER.find((field) => result.errors[field]);
      if (firstInvalid) inputRefs.current[firstInvalid]?.focus();
      return;
    }

    setErrors({});
    onSave(result.value);
    if (mode === "add") {
      setValues(buildInitialDraft("add", today, undefined, initialSubject));
    }
  }

  function fieldError(field: SessionField) {
    const message = errors[field];
    if (!message) return null;
    return (
      <p className="field-error" id={`${uid}-${field}-error`}>
        {message}
      </p>
    );
  }

  return (
    <form
      className="session-form"
      onSubmit={handleSubmit}
      noValidate
      aria-label={mode === "edit" ? "Edit study session" : "Add a study session"}
    >
      <div className="form-grid">
        <div className={`field${errors.date ? " has-error" : ""}`}>
          <label className="field-label" htmlFor={`${uid}-date`}>
            Date
          </label>
          <input
            ref={(element) => {
              inputRefs.current.date = element;
            }}
            id={`${uid}-date`}
            name="date"
            className="input"
            type="date"
            value={values.date}
            min={EARLIEST_DATE}
            max={today}
            onChange={(event) => updateField("date", event.target.value)}
            aria-invalid={Boolean(errors.date)}
            aria-describedby={errors.date ? `${uid}-date-error` : undefined}
            required
          />
          {fieldError("date")}
        </div>

        <div className={`field${errors.minutes ? " has-error" : ""}`}>
          <label className="field-label" htmlFor={`${uid}-minutes`}>
            Minutes studied
          </label>
          <input
            ref={(element) => {
              inputRefs.current.minutes = element;
            }}
            id={`${uid}-minutes`}
            name="minutes"
            className="input"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_SESSION_MINUTES}
            step={1}
            placeholder="45"
            value={values.minutes}
            onChange={(event) => updateField("minutes", event.target.value)}
            aria-invalid={Boolean(errors.minutes)}
            aria-describedby={errors.minutes ? `${uid}-minutes-error` : undefined}
            required
          />
          {fieldError("minutes")}
        </div>

        <div className={`field field-full${errors.subject ? " has-error" : ""}`}>
          <label className="field-label" htmlFor={`${uid}-subject`}>
            Subject
          </label>
          <input
            ref={(element) => {
              inputRefs.current.subject = element;
            }}
            id={`${uid}-subject`}
            name="subject"
            className="input"
            type="text"
            list={`${uid}-subjects`}
            placeholder="Maths, Science, English…"
            maxLength={32}
            autoComplete="off"
            autoCapitalize="words"
            data-autofocus="true"
            value={values.subject}
            onChange={(event) => updateField("subject", event.target.value)}
            aria-invalid={Boolean(errors.subject)}
            aria-describedby={errors.subject ? `${uid}-subject-error` : undefined}
            required
          />
          <datalist id={`${uid}-subjects`}>
            {SUBJECT_SUGGESTIONS.map((subject) => (
              <option key={subject} value={subject} />
            ))}
          </datalist>
          {fieldError("subject")}
        </div>

        <div className={`field field-full${errors.topic ? " has-error" : ""}`}>
          <label className="field-label" htmlFor={`${uid}-topic`}>
            Topic <span className="field-optional">optional</span>
          </label>
          <input
            ref={(element) => {
              inputRefs.current.topic = element;
            }}
            id={`${uid}-topic`}
            name="topic"
            className="input"
            type="text"
            placeholder="e.g. Algebra practice"
            maxLength={60}
            autoComplete="off"
            value={values.topic}
            onChange={(event) => updateField("topic", event.target.value)}
            aria-invalid={Boolean(errors.topic)}
            aria-describedby={errors.topic ? `${uid}-topic-error` : undefined}
          />
          {fieldError("topic")}
        </div>

        <fieldset
          className={`field field-full confidence-field${errors.confidence ? " has-error" : ""}`}
          aria-describedby={errors.confidence ? `${uid}-confidence-error` : undefined}
        >
          <legend className="field-legend">
            <span className="field-label">Confidence</span>
            <span className="legend-hint">1 shaky · 5 solid</span>
          </legend>
          <div className="confidence-options">
            {[1, 2, 3, 4, 5].map((rating) => (
              <label className="conf-option" key={rating}>
                <input
                  ref={
                    rating === 1
                      ? (element) => {
                          inputRefs.current.confidence = element;
                        }
                      : undefined
                  }
                  type="radio"
                  name={`${uid}-confidence`}
                  value={rating}
                  checked={values.confidence === String(rating)}
                  onChange={() => updateField("confidence", String(rating))}
                  aria-label={`${rating} out of 5 — ${CONFIDENCE_WORDS[rating]}`}
                  aria-invalid={Boolean(errors.confidence)}
                />
                <span className="conf-chip">{rating}</span>
              </label>
            ))}
          </div>
          {fieldError("confidence")}
        </fieldset>
      </div>

      <button type="submit" className="btn btn-primary btn-block form-submit">
        <Icon name={mode === "edit" ? "check" : "plus"} size={18} />
        {mode === "edit" ? "Save changes" : "Add session"}
      </button>
    </form>
  );
}
