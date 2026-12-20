"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import {
  chartMaxHours,
  filterSessions,
  formatConfidence,
  formatDuration,
  formatGoalHours,
  formatSessionDate,
  formatTodayLabel,
  formatWeekRange,
  hasActiveFilters,
  subjectInitials,
  subjectNames,
  summarize,
  todayKey,
  validateGoalInput,
  type SessionFilters,
  type StudySession,
  type StudyState,
} from "@/lib/study";
import { loadStudyState, resetStudyState, saveStudyState } from "@/lib/storage";
import { Icon } from "./icons";
import { SessionForm, type FocusRequest } from "./SessionForm";
import { SessionSheet } from "./SessionSheet";

const EMPTY_FILTERS: SessionFilters = { query: "", subject: "all", from: "", to: "" };
const SUBJECT_TONE_COUNT = 6;
const GOAL_RING_RADIUS = 52;
const GOAL_RING_CIRCUMFERENCE = 2 * Math.PI * GOAL_RING_RADIUS;
const PULSE_RING_RADIUS = 26;
const PULSE_RING_CIRCUMFERENCE = 2 * Math.PI * PULSE_RING_RADIUS;

function subjectTone(subject: string): number {
  let hash = 0;
  for (let index = 0; index < subject.length; index += 1) {
    hash = (hash * 31 + subject.charCodeAt(index)) >>> 0;
  }
  return hash % SUBJECT_TONE_COUNT;
}

type ToastState = {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
};

type SheetState =
  | { mode: "add"; initialSubject?: string }
  | { mode: "edit"; session: StudySession }
  | null;

function BrandLockup() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">
        <Icon name="lightning" size={18} />
      </span>
      <span className="brand-copy">
        <span className="brand-name">StudySprint</span>
        <span className="brand-sub">Smart study planner</span>
      </span>
    </div>
  );
}

function SavePill({
  status,
}: {
  status: "saved" | "error" | "loading" | "unavailable";
}) {
  if (status === "loading") {
    return <span className="sk sk-pill" aria-hidden="true" />;
  }

  const isError = status === "error" || status === "unavailable";
  const fullLabel =
    status === "saved"
      ? "Saved in this browser"
      : status === "error"
        ? "Not saving right now"
        : "Saved data unavailable";
  const shortLabel =
    status === "saved" ? "Saved locally" : status === "error" ? "Not saving" : "Unavailable";

  return (
    <span className={`save-pill${isError ? " is-error" : ""}`}>
      {isError ? (
        <Icon name="warning-circle" size={16} />
      ) : (
        <span className="save-dot" aria-hidden="true" />
      )}
      <span className="save-label-full">{fullLabel}</span>
      <span className="save-label-short">{shortLabel}</span>
    </span>
  );
}

function LoadingScreen() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <BrandLockup />
        <SavePill status="loading" />
      </header>
      <main id="main" className="loading-main" aria-busy="true">
        <p className="sr-only">Loading your study dashboard…</p>
        <div className="hero-skeleton" aria-hidden="true">
          <div className="hero-skeleton-copy">
            <span className="sk sk-line sk-line-sm" />
            <span className="sk sk-line sk-line-title" />
            <span className="sk sk-line sk-line-body" />
            <span className="sk sk-line sk-line-body sk-line-short" />
          </div>
          <span className="sk sk-hero-art" />
        </div>
        <div className="stat-strip skeleton-strip" aria-hidden="true">
          {[0, 1, 2, 3].map((cell) => (
            <div className="sk-stat" key={cell}>
              <span className="sk sk-line sk-line-xs" />
              <span className="sk sk-line sk-line-value" />
              <span className="sk sk-line sk-line-sm" />
            </div>
          ))}
        </div>
        <div className="console-grid" aria-hidden="true">
          <div className="panel sk-panel sk-weekly">
            <span className="sk sk-line sk-line-xs" />
            <span className="sk sk-line sk-line-bar" />
            <span className="sk sk-line sk-line-wide" />
          </div>
          <div className="panel sk-panel sk-subjects">
            <span className="sk sk-line sk-line-xs" />
            <span className="sk sk-line sk-line-wide" />
            <span className="sk sk-line sk-line-wide" />
            <span className="sk sk-line sk-line-wide" />
          </div>
          <div className="panel sk-panel sk-history">
            <span className="sk sk-line sk-line-xs" />
            <span className="sk sk-line sk-line-wide" />
            <span className="sk sk-line sk-line-wide" />
            <span className="sk sk-line sk-line-wide" />
          </div>
          <div className="rail sk-rail">
            <div className="panel sk-panel">
              <span className="sk sk-line sk-line-xs" />
              <span className="sk sk-line sk-line-wide" />
              <span className="sk sk-line sk-line-wide" />
            </div>
            <div className="panel sk-panel sk-log">
              <span className="sk sk-line sk-line-xs" />
              <span className="sk sk-line sk-line-wide" />
              <span className="sk sk-line sk-line-wide" />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function CorruptScreen({
  message,
  onRetry,
  onReset,
}: {
  message: string;
  onRetry: () => void;
  onReset: () => void;
}) {
  return (
    <div className="app-shell">
      <header className="topbar">
        <BrandLockup />
        <SavePill status="unavailable" />
      </header>
      <main id="main" className="state-main">
        <section className="panel state-panel" role="alert">
          <span className="state-icon" aria-hidden="true">
            <Icon name="warning-circle" size={28} />
          </span>
          <p className="panel-kicker">Local storage error</p>
          <h1>Your saved week couldn’t be opened.</h1>
          <p className="state-text">{message}</p>
          <div className="state-actions">
            <button type="button" className="btn btn-primary" onClick={onReset}>
              <Icon name="arrow-clockwise" size={18} />
              Reset to sample week
            </button>
            <button type="button" className="btn btn-secondary" onClick={onRetry}>
              Try again
            </button>
          </div>
          <p className="state-note">
            Resetting replaces the unreadable data in this browser with a fresh fictional sample
            week. Nothing leaves this device.
          </p>
        </section>
      </main>
    </div>
  );
}

export function StudySprintApp() {
  const [today, setToday] = useState("");
  const [phase, setPhase] = useState<"loading" | "ready" | "corrupt">("loading");
  const [state, setState] = useState<StudyState | null>(null);
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const [loadMessage, setLoadMessage] = useState("");

  const boot = useCallback((reset: boolean) => {
    const currentToday = todayKey(new Date());
    setToday(currentToday);
    const result = reset ? resetStudyState(currentToday) : loadStudyState(currentToday);
    if (result.status === "ready") {
      setState(result.state);
      setPersistenceError(result.persistenceError);
      setLoadMessage("");
      setPhase("ready");
    } else {
      setState(null);
      setPersistenceError(null);
      setLoadMessage(result.message);
      setPhase("corrupt");
    }
  }, []);

  useEffect(() => {
    boot(false);
  }, [boot]);

  if (phase === "loading" || !today) {
    return <LoadingScreen />;
  }

  if (phase === "corrupt" || !state) {
    return (
      <CorruptScreen
        message={loadMessage}
        onRetry={() => boot(false)}
        onReset={() => boot(true)}
      />
    );
  }

  return (
    <Dashboard
      initialState={state}
      today={today}
      initialPersistenceError={persistenceError}
    />
  );
}

function Dashboard({
  initialState,
  today,
  initialPersistenceError,
}: {
  initialState: StudyState;
  today: string;
  initialPersistenceError: string | null;
}) {
  const [state, setState] = useState<StudyState>(initialState);
  const stateRef = useRef<StudyState>(initialState);
  const [persistenceError, setPersistenceError] = useState<string | null>(
    initialPersistenceError,
  );
  const [filters, setFilters] = useState<SessionFilters>(EMPTY_FILTERS);
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalValue, setGoalValue] = useState(String(initialState.goalHours));
  const [goalError, setGoalError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [sheetNonce, setSheetNonce] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastIdRef = useRef(0);
  const idCounterRef = useRef(0);
  const nonceRef = useRef(0);
  const goalInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    if (goalOpen) {
      goalInputRef.current?.focus();
      goalInputRef.current?.select();
    }
  }, [goalOpen]);

  const showToast = useCallback(
    (message: string, action?: { label: string; onAction: () => void }) => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      const id = toastIdRef.current + 1;
      toastIdRef.current = id;
      setToast({
        id,
        message,
        actionLabel: action?.label,
        onAction: action?.onAction,
      });
      toastTimer.current = setTimeout(
        () => {
          setToast((current) => (current?.id === id ? null : current));
        },
        action ? 6500 : 4000,
      );
    },
    [],
  );

  const updateState = useCallback((updater: (current: StudyState) => StudyState) => {
    const current = stateRef.current;
    const next = updater(current);
    stateRef.current = next;
    setState(next);
    setPersistenceError(saveStudyState(next));
  }, []);

  function createId(): string {
    idCounterRef.current += 1;
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `session-${Date.now()}-${idCounterRef.current}`;
  }

  function handleCreate(values: Omit<StudySession, "id" | "createdAt">) {
    const session: StudySession = {
      ...values,
      id: createId(),
      createdAt: new Date().toISOString(),
    };
    updateState((current) => ({ ...current, sessions: [...current.sessions, session] }));
    showToast("Session logged.");
  }

  function handleUpdate(sessionId: string, values: Omit<StudySession, "id" | "createdAt">) {
    updateState((current) => ({
      ...current,
      sessions: current.sessions.map((session) =>
        session.id === sessionId ? { ...session, ...values } : session,
      ),
    }));
    showToast("Session updated.");
  }

  function handleDelete(session: StudySession) {
    updateState((current) => ({
      ...current,
      sessions: current.sessions.filter((item) => item.id !== session.id),
    }));
    showToast("Session deleted.", {
      label: "Undo",
      onAction: () => {
        updateState((current) => {
          if (current.sessions.some((item) => item.id === session.id)) return current;
          return { ...current, sessions: [...current.sessions, session] };
        });
        showToast("Session restored.");
      },
    });
  }

  function openSheet(next: Exclude<SheetState, null>) {
    setSheetNonce((value) => value + 1);
    setSheet(next);
  }

  const closeSheet = useCallback(() => setSheet(null), []);

  function handleSheetSave(values: Omit<StudySession, "id" | "createdAt">) {
    if (!sheet) return;
    if (sheet.mode === "edit") {
      handleUpdate(sheet.session.id, values);
    } else {
      handleCreate(values);
    }
    setSheet(null);
  }

  function startAdd(subject?: string) {
    const isDesktop = window.matchMedia("(min-width: 1024px)").matches;
    if (isDesktop) {
      nonceRef.current += 1;
      setFocusRequest({ subject, nonce: nonceRef.current });
      return;
    }
    openSheet({ mode: "add", initialSubject: subject });
  }

  function openEdit(session: StudySession) {
    openSheet({ mode: "edit", session });
  }

  function handleGoalSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateGoalInput(goalValue);
    if (!result.ok) {
      setGoalError(result.errors);
      goalInputRef.current?.focus();
      return;
    }
    updateState((current) => ({ ...current, goalHours: result.value }));
    setGoalError(null);
    setGoalOpen(false);
    showToast(`Weekly target set to ${formatGoalHours(result.value)}.`);
  }

  function cancelGoalEdit() {
    setGoalOpen(false);
    setGoalError(null);
  }

  function openGoalEdit() {
    setGoalValue(String(stateRef.current.goalHours));
    setGoalError(null);
    setGoalOpen(true);
  }

  function retryPersistence() {
    const error = saveStudyState(stateRef.current);
    setPersistenceError(error);
    if (!error) showToast("Saved in this browser.");
  }

  function handleToastAction() {
    if (!toast?.onAction) return;
    const action = toast.onAction;
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(null);
    action();
  }

  function resetFilters() {
    setFilters(EMPTY_FILTERS);
  }

  const summary = useMemo(
    () => summarize(state.sessions, state.goalHours, today),
    [state.sessions, state.goalHours, today],
  );
  const filterResult = useMemo(
    () => filterSessions(state.sessions, filters, today),
    [state.sessions, filters, today],
  );
  const filterOptions = useMemo(() => {
    const names = subjectNames(state.sessions);
    if (filters.subject !== "all" && !names.includes(filters.subject)) {
      return [...names, filters.subject].sort((a, b) => a.localeCompare(b));
    }
    return names;
  }, [state.sessions, filters.subject]);

  const filtersActive = hasActiveFilters(filters);
  const hasSessions = state.sessions.length > 0;
  const weekRange = formatWeekRange(summary.weekStart, summary.weekEnd);
  const chartMax = chartMaxHours(summary.topSubject?.minutes ?? 0);
  const goalMet = summary.remainingMinutes === 0;
  const chartAriaLabel =
    summary.subjectTotals.length > 0
      ? `Study time per subject over the last 7 days: ${summary.subjectTotals
          .map((item) => `${item.subject}, ${formatDuration(item.minutes)}`)
          .join("; ")}.`
      : "Study time per subject over the last 7 days.";

  const clampedPct = Math.min(Math.max(summary.progressPct, 0), 100);
  const goalRingOffset = GOAL_RING_CIRCUMFERENCE * (1 - clampedPct / 100);
  const pulseRingOffset = PULSE_RING_CIRCUMFERENCE * (1 - clampedPct / 100);

  const stats = [
    {
      label: "Logged · 7 days",
      value: formatDuration(summary.weekMinutes),
      note: `${summary.weekSessions.length} session${summary.weekSessions.length === 1 ? "" : "s"} in this window`,
      icon: "clock" as const,
      tone: 0,
    },
    {
      label: "Weekly target",
      value: formatGoalHours(state.goalHours),
      note:
        summary.remainingMinutes > 0
          ? `${formatDuration(summary.remainingMinutes)} left to log`
          : summary.exceededMinutes > 0
            ? `${formatDuration(summary.exceededMinutes)} over target`
            : "Target hit exactly",
      icon: "target" as const,
      tone: 1,
    },
    {
      label: "Leads this week",
      value: summary.topSubject?.subject ?? "None yet",
      note: summary.topSubject
        ? `${formatDuration(summary.topSubject.minutes)} · ${Math.round(summary.topSubject.share * 100)}% of the week`
        : "Log a session to start the chart",
      icon: "trophy" as const,
      tone: 2,
    },
    {
      label: "Needs revision",
      value: summary.weakest?.subject ?? "None yet",
      note: summary.weakest
        ? `Confidence ${formatConfidence(summary.weakest.avgConfidence)}/5 across ${summary.weakest.sessionCount} session${summary.weakest.sessionCount === 1 ? "" : "s"}`
        : "Shows once you log confidence",
      icon: "flame" as const,
      tone: 3,
    },
  ];

  return (
    <div className="app-shell" id="top">
      <header className="topbar">
        <a className="skip-link" href="#main">
          Skip to dashboard
        </a>
        <BrandLockup />
        <SavePill status={persistenceError ? "error" : "saved"} />
      </header>

      {persistenceError && (
        <div className="storage-banner" role="alert">
          <Icon name="warning-circle" size={20} />
          <p>{persistenceError}</p>
          <button type="button" className="btn btn-secondary" onClick={retryPersistence}>
            Retry save
          </button>
        </div>
      )}

      <main id="main" tabIndex={-1}>
        <section className="hero" aria-labelledby="page-title">
          <div className="hero-symbols" aria-hidden="true">
            <span>∑</span>
            <span>π</span>
            <span>√</span>
            <span>∞</span>
            <span>∫</span>
            <span>Δ</span>
            <span>✦</span>
            <span>÷</span>
            <span>θ</span>
            <span>λ</span>
          </div>
          <div className="hero-copy">
            <p className="eyebrow">
              <span className="eyebrow-dot" aria-hidden="true" />
              <span>This week · last 7 days</span>
              <span className="eyebrow-sep" aria-hidden="true">
                /
              </span>
              <span className="eyebrow-range">{weekRange}</span>
            </p>
            <h1 id="page-title">
              Your week, <span className="hero-accent">at a glance.</span>
            </h1>
            <p className="hero-body">
              Every session you log becomes a signal: minutes per subject, confidence per
              session, and the one subject that needs revision today. Set your weekly hours and
              the bar fills as you go.
            </p>
            <div className="hero-side">
              <button type="button" className="btn btn-primary hero-cta" onClick={() => startAdd()}>
                <Icon name="plus" size={18} />
                Add session
              </button>
              <div className="today-readout">
                <span className="today-readout-label">Today</span>
                <span className="today-readout-value">{formatTodayLabel(today)}</span>
              </div>
            </div>
            <p className="hero-note">
              <span className="hero-note-sym" aria-hidden="true">
                ✦
              </span>
              Built for quick check-ins between classes — log a session, read the signal, and
              revise what slipped.
            </p>
          </div>
          <div className="hero-art">
            <img
              className="hero-img"
              src="/generated/hero-study.jpg"
              alt="A night study desk with an open notebook, focus timer, stacked books and a glowing mint progress ring"
              width={1110}
              height={832}
            />
            <div className="hero-art-scrim" aria-hidden="true" />
            <div className="hero-pulse">
              <div className="hero-pulse-ring" aria-hidden="true">
                <svg viewBox="0 0 64 64">
                  <defs>
                    <linearGradient id="pulseRingGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" style={{ stopColor: "var(--accent)" }} />
                      <stop offset="100%" style={{ stopColor: "var(--subj-1)" }} />
                    </linearGradient>
                  </defs>
                  <circle className="hero-pulse-track" cx="32" cy="32" r={PULSE_RING_RADIUS} />
                  <circle
                    className="hero-pulse-fill"
                    cx="32"
                    cy="32"
                    r={PULSE_RING_RADIUS}
                    strokeDasharray={PULSE_RING_CIRCUMFERENCE}
                    strokeDashoffset={pulseRingOffset}
                  />
                </svg>
                <span className="hero-pulse-pct">{Math.round(summary.progressPct)}%</span>
              </div>
              <div className="hero-pulse-copy">
                <span className="hero-pulse-label">Weekly pace</span>
                <span className="hero-pulse-value">
                  {formatDuration(summary.weekMinutes)}{" "}
                  <span>of {formatGoalHours(state.goalHours)}</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="stat-strip" aria-label="This week at a glance">
          {stats.map((stat, index) => (
            <div
              className="stat"
              key={stat.label}
              data-tone={stat.tone}
              style={{ "--i": index } as CSSProperties}
            >
              <div className="stat-top">
                <p className="stat-label">{stat.label}</p>
                <span className="stat-icon" aria-hidden="true">
                  <Icon name={stat.icon} size={18} />
                </span>
              </div>
              <p className="stat-value">{stat.value}</p>
              <p className="stat-note">{stat.note}</p>
            </div>
          ))}
        </section>

        <div className="console-grid">
          <section className="panel weekly-panel reveal" aria-labelledby="weekly-title">
            <div className="panel-head">
              <div>
                <p className="panel-kicker">
                  <Icon name="flag" size={14} />
                  Weekly target
                </p>
                <h2 id="weekly-title" className="panel-title">
                  {goalMet ? "Target cleared" : "The bar fills as you log"}
                </h2>
              </div>
              {!goalOpen && (
                <button type="button" className="btn btn-ghost" onClick={openGoalEdit}>
                  <Icon name="pencil-simple" size={16} />
                  Edit goal
                </button>
              )}
            </div>

            <div className="goal-readout">
              <div className="goal-ring" aria-hidden="true">
                <svg viewBox="0 0 120 120">
                  <defs>
                    <linearGradient id="goalRingGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" style={{ stopColor: "var(--accent)" }} />
                      <stop offset="100%" style={{ stopColor: "var(--subj-1)" }} />
                    </linearGradient>
                  </defs>
                  <circle className="goal-ring-track" cx="60" cy="60" r={GOAL_RING_RADIUS} />
                  <circle
                    className="goal-ring-fill"
                    cx="60"
                    cy="60"
                    r={GOAL_RING_RADIUS}
                    strokeDasharray={GOAL_RING_CIRCUMFERENCE}
                    strokeDashoffset={goalRingOffset}
                  />
                </svg>
                <span className="goal-pct">
                  {Math.round(summary.progressPct)}
                  <span>%</span>
                </span>
              </div>
              <p className="goal-note">
                {summary.remainingMinutes > 0
                  ? `${formatDuration(summary.weekMinutes)} logged of ${formatGoalHours(state.goalHours)}. ${formatDuration(summary.remainingMinutes)} left to close the gap.`
                  : summary.exceededMinutes > 0
                    ? `${formatDuration(summary.weekMinutes)} logged — ${formatDuration(summary.exceededMinutes)} past your ${formatGoalHours(state.goalHours)} target.`
                    : `Target hit exactly at ${formatGoalHours(state.goalHours)}. Anything more is buffer.`}
              </p>
            </div>

            <div
              className="goal-track"
              role="progressbar"
              aria-label="Weekly study target progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, Math.round(summary.progressPct))}
              aria-valuetext={`${formatDuration(summary.weekMinutes)} of ${formatGoalHours(state.goalHours)} logged, ${Math.round(summary.progressPct)} percent`}
            >
              <div className="goal-fill" style={{ width: `${summary.progressWidthPct}%` }}>
                {summary.progressWidthPct > 0 && (
                  <span
                    key={`${summary.weekMinutes}-${state.goalHours}`}
                    className="goal-sheen"
                    aria-hidden="true"
                  />
                )}
              </div>
            </div>
            <div className="goal-scale" aria-hidden="true">
              <span>0h</span>
              <span>{formatGoalHours(state.goalHours / 2)}</span>
              <span>{formatGoalHours(state.goalHours)}</span>
            </div>

            <dl className="weekly-facts">
              <div>
                <dt>Logged</dt>
                <dd>{formatDuration(summary.weekMinutes)}</dd>
              </div>
              <div>
                <dt>Goal</dt>
                <dd>{formatGoalHours(state.goalHours)}</dd>
              </div>
              <div>
                <dt>{summary.exceededMinutes > 0 ? "Over target" : "Remaining"}</dt>
                <dd>
                  {summary.exceededMinutes > 0
                    ? formatDuration(summary.exceededMinutes)
                    : formatDuration(summary.remainingMinutes)}
                </dd>
              </div>
            </dl>

            {goalOpen && (
              <form className="goal-form" onSubmit={handleGoalSubmit} noValidate>
                <div className={`field${goalError ? " has-error" : ""}`}>
                  <label className="field-label" htmlFor="goal-hours">
                    Study hours per week
                  </label>
                  <input
                    ref={goalInputRef}
                    id="goal-hours"
                    className="input"
                    type="number"
                    inputMode="decimal"
                    min={0.5}
                    max={100}
                    step={0.5}
                    value={goalValue}
                    onChange={(event) => {
                      setGoalValue(event.target.value);
                      if (goalError) setGoalError(null);
                    }}
                    aria-invalid={Boolean(goalError)}
                    aria-describedby={
                      goalError ? "goal-hours-hint goal-hours-error" : "goal-hours-hint"
                    }
                  />
                  <p className="field-hint" id="goal-hours-hint">
                    From 0.5 to 100 hours per rolling 7-day window.
                  </p>
                  {goalError && (
                    <p className="field-error" id="goal-hours-error">
                      {goalError}
                    </p>
                  )}
                </div>
                <div className="goal-form-actions">
                  <button type="submit" className="btn btn-primary">
                    Save target
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={cancelGoalEdit}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>

          <aside className="rail" aria-label="Smart alerts and quick log">
            <section className="panel alerts-panel reveal" aria-labelledby="alerts-title">
              <div className="panel-head panel-head-tight">
                <div>
                  <p className="panel-kicker">
                    <Icon name="bell" size={14} />
                    Smart alerts
                  </p>
                  <h2 id="alerts-title" className="panel-title">
                    Signals for today
                  </h2>
                </div>
                <span
                  className="count-pill"
                  aria-label={`${summary.alerts.length} signal${summary.alerts.length === 1 ? "" : "s"}`}
                >
                  {summary.alerts.length}
                </span>
              </div>

              <div className="alerts-live" aria-live="polite">
                <ul className="alert-list">
                  {summary.alerts.map((alert) => {
                    const iconName =
                      alert.tone === "warn"
                        ? "warning-circle"
                        : alert.tone === "good"
                          ? "check-circle"
                          : "bell";
                    const content = (
                      <>
                        <span className="alert-icon" aria-hidden="true">
                          <Icon name={iconName} size={20} />
                        </span>
                        <span className="alert-body">
                          <span className="alert-message">{alert.message}</span>
                          {alert.actionLabel && (
                            <span className="alert-cta">
                              {alert.actionLabel}
                              <Icon name="arrow-up-right" size={14} />
                            </span>
                          )}
                        </span>
                      </>
                    );

                    return (
                      <li key={alert.id}>
                        {alert.actionLabel ? (
                          <button
                            type="button"
                            className="alert-card is-action"
                            data-tone={alert.tone}
                            onClick={() => startAdd(alert.actionSubject)}
                          >
                            {content}
                          </button>
                        ) : (
                          <div className="alert-card" data-tone={alert.tone}>
                            {content}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
              <p className="panel-foot">
                Recalculated every time you add, edit or delete a session.
              </p>
            </section>

            <section className="panel log-panel reveal" aria-labelledby="log-title">
              <div className="panel-head panel-head-tight">
                <div>
                  <p className="panel-kicker">Quick log</p>
                  <h2 id="log-title" className="panel-title">
                    Add a session
                  </h2>
                </div>
                <span className="today-tag">{formatTodayLabel(today)}</span>
              </div>
              <SessionForm
                mode="add"
                today={today}
                focusRequest={focusRequest}
                onSave={handleCreate}
              />
              <p className="panel-foot">Stored only in this browser. No account needed.</p>
            </section>
          </aside>

          <section className="panel subjects-panel reveal" aria-labelledby="subjects-title">
            <div className="panel-head">
              <div>
                <p className="panel-kicker">
                  <Icon name="chart-line-up" size={14} />
                  Last 7 days
                </p>
                <h2 id="subjects-title" className="panel-title">
                  Study time per subject
                </h2>
              </div>
              <p className="panel-meta">
                {summary.subjectTotals.length} subject
                {summary.subjectTotals.length === 1 ? "" : "s"} · {weekRange}
              </p>
            </div>

            {summary.subjectTotals.length === 0 ? (
              <div className="empty-state compact">
                <span className="empty-icon" aria-hidden="true">
                  <Icon name="chart-line-up" size={22} />
                </span>
                <div className="empty-copy">
                  <p className="empty-title">No study time in this window yet.</p>
                  <p className="empty-text">
                    Log a session dated in the last seven days to start the chart.
                  </p>
                </div>
                <button type="button" className="btn btn-secondary" onClick={() => startAdd()}>
                  <Icon name="plus" size={16} />
                  Log a session
                </button>
              </div>
            ) : (
              <div className="bar-chart" role="img" aria-label={chartAriaLabel}>
                <div className="bar-gridlines" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <ol className="bar-list">
                  {summary.subjectTotals.map((item, index) => (
                    <li
                      className="bar-row"
                      key={item.subject}
                      data-tone={subjectTone(item.subject)}
                      style={{ "--i": index } as CSSProperties}
                    >
                      <span className="bar-label" title={item.subject}>
                        {item.subject}
                      </span>
                      <div className="bar-track">
                        <span
                          key={`${item.subject}-${item.minutes}`}
                          className="bar-fill"
                          style={
                            {
                              width: `${Math.max((item.minutes / (chartMax * 60)) * 100, 2)}%`,
                              "--i": index,
                            } as CSSProperties
                          }
                          title={`${item.subject}: ${formatDuration(item.minutes)}`}
                        />
                      </div>
                      <span className="bar-value">{formatDuration(item.minutes)}</span>
                    </li>
                  ))}
                </ol>
                <div className="bar-axis" aria-hidden="true">
                  <span />
                  <div className="bar-axis-labels">
                    <span>0h</span>
                    <span>{formatDuration((chartMax * 60) / 2)}</span>
                    <span>{chartMax}h</span>
                  </div>
                  <span />
                </div>
              </div>
            )}
          </section>

          <section className="panel history-panel reveal" id="history" aria-labelledby="history-title">
            <div className="panel-head">
              <div>
                <p className="panel-kicker">
                  <Icon name="clock" size={14} />
                  Saved history
                </p>
                <h2 id="history-title" className="panel-title">
                  Study log
                </h2>
              </div>
              <p className="panel-meta">
                {hasSessions
                  ? filterResult.rangeError
                    ? "Finish the date range to see results"
                    : `Showing ${filterResult.items.length} of ${state.sessions.length}`
                  : "Newest first"}
              </p>
            </div>

            {hasSessions && (
              <div className="filters" role="search" aria-label="Filter saved sessions">
                <div className="filter-control filter-search">
                  <label className="sr-only" htmlFor="filter-search">
                    Search sessions
                  </label>
                  <span className="input-icon" aria-hidden="true">
                    <Icon name="magnifying-glass" size={18} />
                  </span>
                  <input
                    id="filter-search"
                    className="input has-icon"
                    type="search"
                    placeholder="Search subject or topic"
                    value={filters.query}
                    onChange={(event) =>
                      setFilters((current) => ({ ...current, query: event.target.value }))
                    }
                  />
                </div>

                <div className="filter-control filter-subject">
                  <label className="sr-only" htmlFor="filter-subject">
                    Filter by subject
                  </label>
                  <div className="select-wrap">
                    <select
                      id="filter-subject"
                      className="input select"
                      value={filters.subject}
                      onChange={(event) =>
                        setFilters((current) => ({ ...current, subject: event.target.value }))
                      }
                    >
                      <option value="all">All subjects</option>
                      {filterOptions.map((subject) => (
                        <option key={subject} value={subject}>
                          {subject}
                        </option>
                      ))}
                    </select>
                    <Icon name="caret-down" size={16} className="select-chevron" />
                  </div>
                </div>

                <div className="filter-control filter-date">
                  <label className="filter-label" htmlFor="filter-from">
                    From
                  </label>
                  <input
                    id="filter-from"
                    className="input"
                    type="date"
                    value={filters.from}
                    max={today}
                    onChange={(event) =>
                      setFilters((current) => ({ ...current, from: event.target.value }))
                    }
                    aria-invalid={Boolean(filterResult.rangeError)}
                    aria-describedby={filterResult.rangeError ? "filter-range-error" : undefined}
                  />
                </div>

                <div className="filter-control filter-date">
                  <label className="filter-label" htmlFor="filter-to">
                    To
                  </label>
                  <input
                    id="filter-to"
                    className="input"
                    type="date"
                    value={filters.to}
                    max={today}
                    onChange={(event) =>
                      setFilters((current) => ({ ...current, to: event.target.value }))
                    }
                    aria-invalid={Boolean(filterResult.rangeError)}
                    aria-describedby={filterResult.rangeError ? "filter-range-error" : undefined}
                  />
                </div>

                {filtersActive && (
                  <button type="button" className="btn btn-ghost filter-clear" onClick={resetFilters}>
                    <Icon name="x" size={16} />
                    Clear filters
                  </button>
                )}
              </div>
            )}

            {!hasSessions ? (
              <div className="empty-state">
                <span className="empty-icon" aria-hidden="true">
                  <Icon name="clock" size={24} />
                </span>
                <div className="empty-copy">
                  <p className="empty-title">No sessions logged yet.</p>
                  <p className="empty-text">
                    Add your first study session to start your seven-day picture.
                  </p>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => startAdd()}>
                  <Icon name="plus" size={18} />
                  Log first session
                </button>
              </div>
            ) : filterResult.rangeError ? (
              <div className="empty-state is-error" role="alert">
                <span className="empty-icon" aria-hidden="true">
                  <Icon name="warning-circle" size={24} />
                </span>
                <div className="empty-copy">
                  <p className="empty-title">That date range needs a check.</p>
                  <p className="empty-text" id="filter-range-error">
                    {filterResult.rangeError}
                  </p>
                </div>
                <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                  Clear filters
                </button>
              </div>
            ) : filterResult.items.length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon" aria-hidden="true">
                  <Icon name="magnifying-glass" size={24} />
                </span>
                <div className="empty-copy">
                  <p className="empty-title">No sessions match these filters.</p>
                  <p className="empty-text">
                    Try a different subject, date range or search word.
                  </p>
                </div>
                <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                  <Icon name="x" size={16} />
                  Clear filters
                </button>
              </div>
            ) : (
              <>
                <div className="session-list-head" aria-hidden="true">
                  <span>Session</span>
                  <span>Date</span>
                  <span>Minutes</span>
                  <span>Confidence</span>
                  <span>Actions</span>
                </div>
                <ul className="session-list">
                  {filterResult.items.map((session) => {
                    const displayDate = formatSessionDate(session.date, today);
                    return (
                      <li className="session-row" key={session.id}>
                        <div className="cell cell-main">
                          <span
                            className="subject-badge"
                            data-tone={subjectTone(session.subject)}
                            aria-hidden="true"
                          >
                            {subjectInitials(session.subject)}
                          </span>
                          <div className="session-text">
                            <p className="session-subject">{session.subject}</p>
                            {session.topic && <p className="session-topic">{session.topic}</p>}
                          </div>
                        </div>

                        <div className="cell cell-date">
                          <span className="cell-value">{displayDate}</span>
                        </div>

                        <div className="cell cell-minutes">
                          <span className="cell-value numeric">{session.minutes} min</span>
                        </div>

                        <div className="cell cell-confidence">
                          <span className="confidence-badge">
                            <span className="conf-dots" aria-hidden="true">
                              {[1, 2, 3, 4, 5].map((dot) => (
                                <span
                                  key={dot}
                                  className={`conf-dot${dot <= session.confidence ? " is-filled" : ""}`}
                                />
                              ))}
                            </span>
                            <span className="cell-value numeric">{session.confidence}/5</span>
                          </span>
                        </div>

                        <div className="cell cell-actions">
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => openEdit(session)}
                            aria-label={`Edit ${session.subject} session, ${displayDate}`}
                            title="Edit session"
                          >
                            <Icon name="pencil-simple" size={18} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn-danger"
                            onClick={() => handleDelete(session)}
                            aria-label={`Delete ${session.subject} session, ${displayDate}`}
                            title="Delete session"
                          >
                            <Icon name="trash" size={18} />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        </div>

        <section className="focus-band reveal" aria-label="Why daily check-ins work">
          <img
            className="focus-band-img"
            src="/generated/focus-band.jpg"
            alt="A night study desk by a window with an open notebook, a warm lamp and a glowing mint progress ring"
            width={1280}
            height={720}
            loading="lazy"
          />
          <div className="focus-band-scrim" aria-hidden="true" />
          <div className="focus-band-copy">
            <p className="focus-band-kicker">
              <span className="focus-band-star" aria-hidden="true">
                ✦
              </span>
              Why daily check-ins work
            </p>
            <p className="focus-band-title">Ten focused minutes still count.</p>
            <p className="focus-band-body">
              A 45-minute Algebra log at confidence 3 lifts your weekly pace the moment you save
              it — and three quiet days on any subject turns its revision alert back on. The
              dashboard only works if you keep logging.
            </p>
            <ul className="focus-band-points">
              <li>
                <span className="focus-band-sym" aria-hidden="true">
                  ∑
                </span>
                Sessions add up
              </li>
              <li>
                <span className="focus-band-sym" aria-hidden="true">
                  Δ
                </span>
                Confidence flags weak spots
              </li>
              <li>
                <span className="focus-band-sym" aria-hidden="true">
                  ∞
                </span>
                Streaks build the habit
              </li>
            </ul>
          </div>
        </section>

        <section className="mantra-band reveal" aria-label="Study mantra">
          <p className="mantra-line">
            <span className="mantra-sym" aria-hidden="true">
              ✦
            </span>
            Learn <span className="mantra-dot" aria-hidden="true">·</span> Log{" "}
            <span className="mantra-dot" aria-hidden="true">·</span> Revise{" "}
            <span className="mantra-dot" aria-hidden="true">·</span> Repeat
          </p>
          <p className="mantra-note">
            Consistency beats cramming.{" "}
            <span className="mantra-math" aria-hidden="true">
              ∑
            </span>{" "}
            Small sessions add up to a strong week.
          </p>
        </section>

        <button type="button" className="btn btn-primary mobile-add" onClick={() => startAdd()}>
          <Icon name="plus" size={20} />
          Add session
        </button>

        <footer className="footer">
          <span>© 2026 StudySprint · Built for IAIB 2026 · BUILD — Education</span>
          <span>Sample sessions are fictional. Your log never leaves this browser.</span>
        </footer>
      </main>

      {sheet &&
        (sheet.mode === "edit" ? (
          <SessionSheet
            key={`edit-${sheetNonce}`}
            mode="edit"
            today={today}
            initial={sheet.session}
            onClose={closeSheet}
            onSave={handleSheetSave}
          />
        ) : (
          <SessionSheet
            key={`add-${sheetNonce}`}
            mode="add"
            today={today}
            initialSubject={sheet.initialSubject}
            onClose={closeSheet}
            onSave={handleSheetSave}
          />
        ))}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span className="toast-icon" aria-hidden="true">
            <Icon
              name={toast.actionLabel ? "arrow-clockwise" : "check-circle"}
              size={18}
            />
          </span>
          <span className="toast-message">{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button type="button" className="toast-action" onClick={handleToastAction}>
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
