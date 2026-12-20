export const SUBJECT_SUGGESTIONS = [
  "Maths",
  "Science",
  "English",
  "History",
  "Computer Science",
] as const;

export const STORAGE_KEY = "studysprint.state.v1";
export const GOAL_MIN_HOURS = 0.5;
export const GOAL_MAX_HOURS = 100;
export const MAX_SESSION_MINUTES = 720;
export const EARLIEST_DATE = "2000-01-01";
export const NEGLECT_DAYS = 3;

export type AlertTone = "warn" | "info" | "good";

export interface StudySession {
  id: string;
  date: string;
  subject: string;
  topic: string;
  minutes: number;
  confidence: number;
  createdAt: string;
}

export interface StudyState {
  version: 1;
  sessions: StudySession[];
  goalHours: number;
}

export interface SessionDraft {
  date: string;
  subject: string;
  topic: string;
  minutes: string;
  confidence: string;
}

export type SessionField = "date" | "subject" | "topic" | "minutes" | "confidence";
export type SessionErrors = Partial<Record<SessionField, string>>;

export type ValidationResult<T, E> = { ok: true; value: T } | { ok: false; errors: E };

export interface SubjectTotal {
  subject: string;
  minutes: number;
  share: number;
}

export interface WeakestSubject {
  subject: string;
  avgConfidence: number;
  sessionCount: number;
  minutes: number;
}

export interface StudyAlert {
  id: "science" | "weekly" | "weakest";
  tone: AlertTone;
  message: string;
  actionLabel?: string;
  actionSubject?: string;
}

export interface StudySummary {
  todayKey: string;
  weekStart: string;
  weekEnd: string;
  weekSessions: StudySession[];
  weekMinutes: number;
  targetMinutes: number;
  remainingMinutes: number;
  exceededMinutes: number;
  progressPct: number;
  progressWidthPct: number;
  subjectTotals: SubjectTotal[];
  topSubject: SubjectTotal | null;
  weakest: WeakestSubject | null;
  scienceDaysAgo: number | null;
  scienceSessionCount: number;
  alerts: StudyAlert[];
}

export interface SessionFilters {
  query: string;
  subject: string;
  from: string;
  to: string;
}

export interface FilterResult {
  items: StudySession[];
  total: number;
  rangeError: string | null;
}

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function civilUTC(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function isValidDateKey(value: string): boolean {
  return civilUTC(value) !== null;
}

export function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayKey(now: Date = new Date()): string {
  return formatDateKey(now);
}

export function shiftDateKey(key: string, days: number): string {
  const date = civilUTC(key);
  if (!date) return key;
  date.setUTCDate(date.getUTCDate() + days);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function daysBetween(fromKey: string, toKey: string): number {
  const from = civilUTC(fromKey);
  const to = civilUTC(toKey);
  if (!from || !to) return Number.NaN;
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function getWeekWindow(today: string): { start: string; end: string } {
  return { start: shiftDateKey(today, -6), end: today };
}

export function canonicalSubject(value: string): string {
  const cleaned = value.trim().replace(/\s+/g, " ");
  const known = SUBJECT_SUGGESTIONS.find(
    (subject) => subject.toLowerCase() === cleaned.toLowerCase(),
  );
  return known ?? cleaned;
}

export function validateSessionDraft(
  draft: SessionDraft,
  today: string,
): ValidationResult<Omit<StudySession, "id" | "createdAt">, SessionErrors> {
  const errors: SessionErrors = {};

  const date = draft.date.trim();
  if (!date) {
    errors.date = "Choose a date.";
  } else if (!isValidDateKey(date)) {
    errors.date = "Enter a real date in YYYY-MM-DD format.";
  } else if (date > today) {
    errors.date = "Date can’t be in the future.";
  } else if (date < EARLIEST_DATE) {
    errors.date = "Enter a date from 2000 onward.";
  }

  const subject = canonicalSubject(draft.subject);
  if (!subject) {
    errors.subject = "Enter the subject you studied.";
  } else if (subject.length > 32) {
    errors.subject = "Keep the subject to 32 characters or fewer.";
  }

  const topic = draft.topic.trim().replace(/\s+/g, " ");
  if (topic.length > 60) {
    errors.topic = "Keep the topic to 60 characters or fewer.";
  }

  const rawMinutes = draft.minutes.trim();
  let minutes = 0;
  if (!rawMinutes) {
    errors.minutes = "Enter the minutes you studied.";
  } else if (!/^\d+$/.test(rawMinutes)) {
    errors.minutes = "Use whole minutes, like 45.";
  } else {
    minutes = Number(rawMinutes);
    if (minutes < 1) {
      errors.minutes = "Minutes must be at least 1.";
    } else if (minutes > MAX_SESSION_MINUTES) {
      errors.minutes = `Keep each session to ${MAX_SESSION_MINUTES} minutes or less.`;
    }
  }

  const rawConfidence = draft.confidence.trim();
  let confidence = 0;
  if (!rawConfidence) {
    errors.confidence = "Pick a confidence rating from 1 to 5.";
  } else if (!/^[1-5]$/.test(rawConfidence)) {
    errors.confidence = "Confidence must be a whole number from 1 to 5.";
  } else {
    confidence = Number(rawConfidence);
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: { date, subject, topic, minutes, confidence },
  };
}

export function validateGoalInput(raw: string): ValidationResult<number, string> {
  const value = raw.trim();
  if (!value) {
    return { ok: false, errors: "Enter a weekly target in hours." };
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) {
    return { ok: false, errors: "Use hours as a number, like 10 or 7.5." };
  }
  const hours = Number(value);
  if (hours < GOAL_MIN_HOURS) {
    return { ok: false, errors: `Set a target of at least ${GOAL_MIN_HOURS} hours.` };
  }
  if (hours > GOAL_MAX_HOURS) {
    return { ok: false, errors: `Keep the weekly target to ${GOAL_MAX_HOURS} hours or less.` };
  }
  return { ok: true, value: hours };
}

export function formatDuration(totalMinutes: number): string {
  const rounded = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function formatGoalHours(hours: number): string {
  return formatDuration(hours * 60);
}

export function formatConfidence(avgConfidence: number): string {
  return (Math.round(avgConfidence * 10) / 10).toFixed(1);
}

export function formatDayMonth(key: string, includeYear = false): string {
  const date = civilUTC(key);
  if (!date) return key;
  const base = `${date.getUTCDate()} ${MONTHS_SHORT[date.getUTCMonth()]}`;
  return includeYear ? `${base} ${date.getUTCFullYear()}` : base;
}

export function formatWeekRange(start: string, end: string): string {
  const startDate = civilUTC(start);
  const endDate = civilUTC(end);
  if (!startDate || !endDate) return `${start} – ${end}`;
  const sameYear = startDate.getUTCFullYear() === endDate.getUTCFullYear();
  if (sameYear && startDate.getUTCMonth() === endDate.getUTCMonth()) {
    return `${startDate.getUTCDate()}–${endDate.getUTCDate()} ${MONTHS_SHORT[endDate.getUTCMonth()]} ${endDate.getUTCFullYear()}`;
  }
  if (sameYear) {
    return `${formatDayMonth(start)} – ${formatDayMonth(end)} ${endDate.getUTCFullYear()}`;
  }
  return `${formatDayMonth(start, true)} – ${formatDayMonth(end, true)}`;
}

export function formatSessionDate(dateKey: string, today: string): string {
  if (dateKey === today) return "Today";
  if (dateKey === shiftDateKey(today, -1)) return "Yesterday";
  const date = civilUTC(dateKey);
  if (!date) return dateKey;
  const year =
    date.getUTCFullYear() === civilUTC(today)?.getUTCFullYear()
      ? ""
      : ` ${date.getUTCFullYear()}`;
  return `${WEEKDAYS_SHORT[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS_SHORT[date.getUTCMonth()]}${year}`;
}

export function formatTodayLabel(today: string): string {
  const date = civilUTC(today);
  if (!date) return today;
  return `${WEEKDAYS_SHORT[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS_SHORT[date.getUTCMonth()]}`;
}

export function subjectInitials(subject: string): string {
  const words = subject.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function sortSessionsNewestFirst(sessions: StudySession[]): StudySession[] {
  return [...sessions].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
    return a.id.localeCompare(b.id);
  });
}

export function subjectNames(sessions: StudySession[]): string[] {
  const names = new Set<string>();
  for (const session of sessions) names.add(session.subject);
  for (const subject of SUBJECT_SUGGESTIONS) names.add(subject);
  return [...names].sort((a, b) => a.localeCompare(b));
}

export function hasActiveFilters(filters: SessionFilters): boolean {
  return Boolean(
    filters.query.trim() || filters.subject !== "all" || filters.from || filters.to,
  );
}

export function filterSessions(
  sessions: StudySession[],
  filters: SessionFilters,
  today: string,
): FilterResult {
  const from = filters.from;
  const to = filters.to;
  let rangeError: string | null = null;

  if (from && !isValidDateKey(from)) {
    rangeError = "Enter a valid start date.";
  } else if (to && !isValidDateKey(to)) {
    rangeError = "Enter a valid end date.";
  } else if (to && to > today) {
    rangeError = "The end date can’t be in the future.";
  } else if (from && to && from > to) {
    rangeError = "Start date must be on or before end date.";
  }

  if (rangeError) {
    return { items: [], total: sessions.length, rangeError };
  }

  const query = filters.query.trim().toLowerCase();
  const items = sortSessionsNewestFirst(sessions).filter((session) => {
    if (filters.subject !== "all" && session.subject !== filters.subject) return false;
    if (from && session.date < from) return false;
    if (to && session.date > to) return false;
    if (query) {
      const haystack = `${session.subject} ${session.topic}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  return { items, total: sessions.length, rangeError: null };
}

export function chartMaxHours(topMinutes: number): number {
  const hours = topMinutes / 60;
  if (hours <= 0) return 1;
  const steps = [1, 2, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48];
  const match = steps.find((step) => step >= hours);
  if (match) return match;
  return Math.ceil(hours / 12) * 12;
}

export function summarize(
  sessions: StudySession[],
  goalHours: number,
  today: string,
): StudySummary {
  const { start: weekStart, end: weekEnd } = getWeekWindow(today);
  const weekSessions = sessions.filter(
    (session) => session.date >= weekStart && session.date <= weekEnd,
  );
  const weekMinutes = weekSessions.reduce((sum, session) => sum + session.minutes, 0);
  const targetMinutes = Math.round(goalHours * 60);
  const remainingMinutes = Math.max(0, targetMinutes - weekMinutes);
  const exceededMinutes = Math.max(0, weekMinutes - targetMinutes);
  const progressPct = targetMinutes > 0 ? weekMinutes / (targetMinutes / 100) : 0;
  const progressWidthPct = Math.min(100, progressPct);

  const weekBySubject = new Map<string, number>();
  for (const session of weekSessions) {
    weekBySubject.set(
      session.subject,
      (weekBySubject.get(session.subject) ?? 0) + session.minutes,
    );
  }
  const subjectTotals: SubjectTotal[] = [...weekBySubject.entries()]
    .map(([subject, minutes]) => ({
      subject,
      minutes,
      share: weekMinutes > 0 ? minutes / weekMinutes : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes || a.subject.localeCompare(b.subject));
  const topSubject = subjectTotals[0] ?? null;

  const allBySubject = new Map<
    string,
    { minutes: number; count: number; confidenceSum: number; lastDate: string }
  >();
  for (const session of sessions) {
    const current = allBySubject.get(session.subject) ?? {
      minutes: 0,
      count: 0,
      confidenceSum: 0,
      lastDate: session.date,
    };
    current.minutes += session.minutes;
    current.count += 1;
    current.confidenceSum += session.confidence;
    if (session.date > current.lastDate) current.lastDate = session.date;
    allBySubject.set(session.subject, current);
  }

  const weakestEntry = [...allBySubject.entries()]
    .map(([subject, value]) => ({
      subject,
      minutes: value.minutes,
      sessionCount: value.count,
      avgConfidence: value.confidenceSum / value.count,
    }))
    .sort(
      (a, b) =>
        a.avgConfidence - b.avgConfidence ||
        a.minutes - b.minutes ||
        a.subject.localeCompare(b.subject),
    )[0];
  const weakest: WeakestSubject | null = weakestEntry ?? null;

  const science = allBySubject.get("Science");
  const scienceSessionCount = science?.count ?? 0;
  const scienceDaysAgo = science
    ? Math.max(0, daysBetween(science.lastDate, today))
    : null;

  const alerts: StudyAlert[] = [];

  if (!science) {
    alerts.push({
      id: "science",
      tone: "info",
      message: "Science has no sessions yet. Log one to start tracking it.",
      actionLabel: "Log Science",
      actionSubject: "Science",
    });
  } else if (scienceDaysAgo !== null && scienceDaysAgo >= NEGLECT_DAYS) {
    alerts.push({
      id: "science",
      tone: "warn",
      message: `You haven’t studied Science for ${scienceDaysAgo} days. Time to revise it!`,
      actionLabel: "Log Science",
      actionSubject: "Science",
    });
  }

  if (remainingMinutes > 0) {
    alerts.push({
      id: "weekly",
      tone: "warn",
      message: `You’re ${formatDuration(remainingMinutes)} short of this week’s target.`,
      actionLabel: "Log a session",
    });
  } else if (exceededMinutes > 0) {
    alerts.push({
      id: "weekly",
      tone: "good",
      message: `You’ve cleared this week’s target with ${formatDuration(exceededMinutes)} to spare.`,
    });
  } else {
    alerts.push({
      id: "weekly",
      tone: "good",
      message: "You’ve hit this week’s target. Every extra minute is a buffer.",
    });
  }

  if (weakest) {
    const score = formatConfidence(weakest.avgConfidence);
    if (weakest.avgConfidence < 3.5) {
      alerts.push({
        id: "weakest",
        tone: "warn",
        message: `${weakest.subject} is your weakest subject at ${score}/5. Give it a revision block next.`,
        actionLabel: `Revise ${weakest.subject}`,
        actionSubject: weakest.subject,
      });
    } else {
      alerts.push({
        id: "weakest",
        tone: "good",
        message: `Your lowest confidence is ${weakest.subject} at ${score}/5. Nothing urgent — keep reviewing.`,
      });
    }
  }

  return {
    todayKey: today,
    weekStart,
    weekEnd,
    weekSessions,
    weekMinutes,
    targetMinutes,
    remainingMinutes,
    exceededMinutes,
    progressPct,
    progressWidthPct,
    subjectTotals,
    topSubject,
    weakest,
    scienceDaysAgo,
    scienceSessionCount,
    alerts,
  };
}

export function createSeedState(today: string = todayKey()): StudyState {
  const now = Date.now();
  const samples: Array<{
    offset: number;
    subject: string;
    topic: string;
    minutes: number;
    confidence: number;
  }> = [
    { offset: 0, subject: "Maths", topic: "Algebra practice", minutes: 45, confidence: 3 },
    {
      offset: 0,
      subject: "English",
      topic: "Reading comprehension",
      minutes: 40,
      confidence: 4,
    },
    { offset: -1, subject: "Maths", topic: "Calculus drills", minutes: 60, confidence: 3 },
    {
      offset: -2,
      subject: "Maths",
      topic: "Probability revision",
      minutes: 45,
      confidence: 3,
    },
    {
      offset: -3,
      subject: "Science",
      topic: "Cell biology flashcards",
      minutes: 60,
      confidence: 2,
    },
    { offset: -4, subject: "English", topic: "Essay outline", minutes: 40, confidence: 3 },
    {
      offset: -5,
      subject: "Maths",
      topic: "Trigonometry practice",
      minutes: 50,
      confidence: 2,
    },
    {
      offset: -6,
      subject: "Maths",
      topic: "Quadratic equations",
      minutes: 60,
      confidence: 3,
    },
  ];

  const sessions = samples.map((sample, index) => {
    const date = shiftDateKey(today, sample.offset);
    return {
      id: `sample-${index + 1}-${date}`,
      date,
      subject: sample.subject,
      topic: sample.topic,
      minutes: sample.minutes,
      confidence: sample.confidence,
      createdAt: new Date(now - index * 60_000).toISOString(),
    };
  });

  return { version: 1, sessions, goalHours: 10 };
}

export function isStudySession(value: unknown): value is StudySession {
  if (!value || typeof value !== "object") return false;
  const session = value as Record<string, unknown>;
  return (
    typeof session.id === "string" &&
    session.id.length > 0 &&
    session.id.length <= 120 &&
    typeof session.date === "string" &&
    isValidDateKey(session.date) &&
    typeof session.subject === "string" &&
    session.subject.trim().length > 0 &&
    session.subject.length <= 32 &&
    typeof session.topic === "string" &&
    session.topic.length <= 60 &&
    typeof session.minutes === "number" &&
    Number.isInteger(session.minutes) &&
    session.minutes >= 1 &&
    session.minutes <= 1440 &&
    typeof session.confidence === "number" &&
    Number.isInteger(session.confidence) &&
    session.confidence >= 1 &&
    session.confidence <= 5 &&
    typeof session.createdAt === "string" &&
    Number.isFinite(Date.parse(session.createdAt))
  );
}

export function isStudyState(value: unknown): value is StudyState {
  if (!value || typeof value !== "object") return false;
  const state = value as Record<string, unknown>;
  return (
    state.version === 1 &&
    Array.isArray(state.sessions) &&
    state.sessions.every(isStudySession) &&
    typeof state.goalHours === "number" &&
    Number.isFinite(state.goalHours) &&
    state.goalHours >= GOAL_MIN_HOURS &&
    state.goalHours <= GOAL_MAX_HOURS
  );
}

export function parseStoredState(raw: string): StudyState | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isStudyState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
