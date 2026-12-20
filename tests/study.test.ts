import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  chartMaxHours,
  createSeedState,
  daysBetween,
  filterSessions,
  formatDuration,
  formatWeekRange,
  parseStoredState,
  shiftDateKey,
  summarize,
  validateGoalInput,
  validateSessionDraft,
  type StudySession,
} from "../src/lib/study.ts";

const TODAY = "2026-12-16";

function draft(overrides: Partial<Parameters<typeof validateSessionDraft>[0]> = {}) {
  return {
    date: TODAY,
    subject: "Maths",
    topic: "Algebra",
    minutes: "45",
    confidence: "3",
    ...overrides,
  };
}

describe("date helpers", () => {
  it("finds the rolling seven-day window including today", () => {
    assert.equal(shiftDateKey(TODAY, -6), "2026-12-10");
    assert.equal(shiftDateKey("2026-03-01", -1), "2026-02-28");
    assert.equal(daysBetween("2026-12-13", TODAY), 3);
  });

  it("formats a seven-day range for the eyebrow", () => {
    assert.equal(formatWeekRange("2026-12-10", "2026-12-16"), "10–16 Dec 2026");
    assert.equal(formatWeekRange("2026-12-29", "2027-01-04"), "29 Dec 2026 – 4 Jan 2027");
  });
});

describe("session validation", () => {
  it("accepts a valid session and canonicalises a known subject", () => {
    const result = validateSessionDraft(
      draft({ subject: "  maths  ", topic: "  Algebra ", confidence: "4", minutes: "45" }),
      TODAY,
    );
    assert.deepEqual(result, {
      ok: true,
      value: { date: TODAY, subject: "Maths", topic: "Algebra", minutes: 45, confidence: 4 },
    });
  });

  it("rejects blank fields", () => {
    const result = validateSessionDraft(
      { date: "", subject: " ", topic: "", minutes: "", confidence: "" },
      TODAY,
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.deepEqual(Object.keys(result.errors).sort(), [
        "confidence",
        "date",
        "minutes",
        "subject",
      ]);
    }
  });

  it("rejects negative, zero, decimal, oversized and non-numeric minutes", () => {
    for (const minutes of ["-30", "0", "12.5", "abc", "721", "1e2"]) {
      const result = validateSessionDraft(draft({ minutes }), TODAY);
      assert.equal(result.ok, false, `minutes=${minutes}`);
      if (!result.ok) assert.ok(result.errors.minutes);
    }
  });

  it("rejects confidence outside the whole-number range 1 to 5", () => {
    for (const confidence of ["0", "6", "2.5", "high", "-1"]) {
      const result = validateSessionDraft(draft({ confidence }), TODAY);
      assert.equal(result.ok, false, `confidence=${confidence}`);
      if (!result.ok) assert.ok(result.errors.confidence);
    }
  });

  it("rejects impossible and future dates", () => {
    for (const date of ["2026-02-30", "2026-13-01", "16-12-2026", "2026-02-29"]) {
      const result = validateSessionDraft(draft({ date }), TODAY);
      assert.equal(result.ok, false, `date=${date}`);
      if (!result.ok) assert.match(result.errors.date ?? "", /real date/);
    }
    const future = validateSessionDraft(draft({ date: "2026-12-17" }), TODAY);
    assert.equal(future.ok, false);
    if (!future.ok) assert.match(future.errors.date ?? "", /future/);
  });

  it("allows a leap day that exists", () => {
    const result = validateSessionDraft(draft({ date: "2024-02-29" }), TODAY);
    assert.equal(result.ok, true);
  });

  it("validates the weekly goal", () => {
    assert.deepEqual(validateGoalInput(" 10 "), { ok: true, value: 10 });
    assert.deepEqual(validateGoalInput("7.5"), { ok: true, value: 7.5 });
    assert.equal(validateGoalInput("").ok, false);
    assert.equal(validateGoalInput("0").ok, false);
    assert.equal(validateGoalInput("-4").ok, false);
    assert.equal(validateGoalInput("101").ok, false);
    assert.equal(validateGoalInput("ten").ok, false);
  });
});

describe("seed week and dashboard summary", () => {
  it("produces a coherent sample week with 6h 40m logged", () => {
    const state = createSeedState(TODAY);
    const summary = summarize(state.sessions, state.goalHours, TODAY);

    assert.equal(state.sessions.length, 8);
    assert.equal(summary.weekMinutes, 400);
    assert.equal(formatDuration(summary.weekMinutes), "6h 40m");
    assert.equal(formatDuration(summary.remainingMinutes), "3h 20m");
    assert.equal(summary.progressPct, 400 / 6);
    assert.equal(summary.subjectTotals[0].subject, "Maths");
    assert.equal(formatDuration(summary.subjectTotals[0].minutes), "4h 20m");
    assert.equal(summary.subjectTotals[0].share, 0.65);
    assert.equal(summary.weakest?.subject, "Science");
    assert.equal(summary.weakest?.avgConfidence, 2);
    assert.equal(summary.scienceDaysAgo, 3);
  });

  it("shows the required Science and weekly shortfall alerts", () => {
    const state = createSeedState(TODAY);
    const summary = summarize(state.sessions, state.goalHours, TODAY);
    const messages = summary.alerts.map((alert) => alert.message);

    assert.ok(
      messages.includes("You haven’t studied Science for 3 days. Time to revise it!"),
    );
    assert.ok(messages.includes("You’re 3h 20m short of this week’s target."));
    assert.ok(messages.some((message) => message.includes("Science is your weakest subject")));
    assert.ok(summary.alerts.length >= 2);
  });

  it("clears the Science alert after a recent Science session is added", () => {
    const state = createSeedState(TODAY);
    const next: StudySession[] = [
      ...state.sessions,
      {
        id: "new-science",
        date: TODAY,
        subject: "Science",
        topic: "Photosynthesis recap",
        minutes: 30,
        confidence: 4,
        createdAt: "2026-12-16T10:00:00.000Z",
      },
    ];
    const summary = summarize(next, state.goalHours, TODAY);

    assert.equal(summary.scienceDaysAgo, 0);
    assert.equal(
      summary.alerts.some((alert) => alert.id === "science"),
      false,
    );
    assert.ok(summary.alerts.some((alert) => alert.id === "weekly"));
    assert.ok(summary.alerts.some((alert) => alert.id === "weakest"));
  });

  it("keeps the Science alert at two days without study and raises it at three", () => {
    const base = createSeedState(TODAY);
    const science: StudySession = {
      id: "science",
      date: "2026-12-13",
      subject: "Science",
      topic: "Cells",
      minutes: 60,
      confidence: 3,
      createdAt: "2026-12-13T10:00:00.000Z",
    };
    const atTwo = summarize([{ ...science, date: "2026-12-14" }], 10, TODAY);
    const atThree = summarize([science], 10, TODAY);
    assert.equal(atTwo.alerts.some((alert) => alert.id === "science"), false);
    assert.equal(
      atThree.alerts.find((alert) => alert.id === "science")?.message,
      "You haven’t studied Science for 3 days. Time to revise it!",
    );
    assert.ok(base.sessions.length > 0);
  });

  it("only counts sessions in the last seven days toward weekly totals", () => {
    const state = createSeedState(TODAY);
    const withOld = [
      ...state.sessions,
      {
        id: "old",
        date: "2026-12-09",
        subject: "Maths",
        topic: "Old revision",
        minutes: 120,
        confidence: 5,
        createdAt: "2026-12-09T10:00:00.000Z",
      },
    ];
    const summary = summarize(withOld, 10, TODAY);
    assert.equal(summary.weekMinutes, 400);
    assert.equal(summary.weekSessions.length, 8);
    assert.equal(summary.subjectTotals[0].minutes, 260);
  });

  it("switches weekly alert when the target is met or exceeded", () => {
    const sessions: StudySession[] = [
      {
        id: "a",
        date: TODAY,
        subject: "Maths",
        topic: "Algebra",
        minutes: 600,
        confidence: 4,
        createdAt: "2026-12-16T10:00:00.000Z",
      },
      {
        id: "b",
        date: TODAY,
        subject: "Science",
        topic: "Cells",
        minutes: 90,
        confidence: 4,
        createdAt: "2026-12-16T11:00:00.000Z",
      },
    ];
    const summary = summarize(sessions, 10, TODAY);
    assert.equal(summary.remainingMinutes, 0);
    assert.equal(summary.exceededMinutes, 90);
    assert.equal(summary.progressWidthPct, 100);
    assert.ok(summary.progressPct > 100);
    assert.equal(
      summary.alerts.find((alert) => alert.id === "weekly")?.message,
      "You’ve cleared this week’s target with 1h 30m to spare.",
    );
  });

  it("flags every subject as untracked and short when there are no sessions", () => {
    const summary = summarize([], 10, TODAY);
    assert.equal(summary.weekMinutes, 0);
    assert.equal(summary.remainingMinutes, 600);
    assert.equal(summary.topSubject, null);
    assert.equal(summary.weakest, null);
    assert.ok(summary.alerts.length >= 2);
    assert.match(summary.alerts[0].message, /Science has no sessions yet/);
    assert.equal(
      summary.alerts[1].message,
      "You’re 10h short of this week’s target.",
    );
  });

  it("picks the weakest subject by lowest average confidence", () => {
    const sessions: StudySession[] = [
      {
        id: "1",
        date: TODAY,
        subject: "Maths",
        topic: "",
        minutes: 30,
        confidence: 2,
        createdAt: "2026-12-16T10:00:00.000Z",
      },
      {
        id: "2",
        date: TODAY,
        subject: "Maths",
        topic: "",
        minutes: 30,
        confidence: 5,
        createdAt: "2026-12-16T10:01:00.000Z",
      },
      {
        id: "3",
        date: TODAY,
        subject: "History",
        topic: "",
        minutes: 30,
        confidence: 3,
        createdAt: "2026-12-16T10:02:00.000Z",
      },
    ];
    const summary = summarize(sessions, 10, TODAY);
    assert.equal(summary.weakest?.subject, "History");
    assert.equal(summary.weakest?.avgConfidence, 3);
  });
});

describe("history filtering", () => {
  const sessions = createSeedState(TODAY).sessions;

  it("returns saved sessions newest first", () => {
    const result = filterSessions(
      sessions,
      { query: "", subject: "all", from: "", to: "" },
      TODAY,
    );
    assert.equal(result.rangeError, null);
    assert.equal(result.items.length, 8);
    assert.equal(result.items[0].date, TODAY);
    assert.equal(result.items.at(-1)?.date, "2026-12-10");
    assert.ok(result.items[0].createdAt >= result.items[1].createdAt);
  });

  it("filters by subject and search text across subject and topic", () => {
    const maths = filterSessions(
      sessions,
      { query: "", subject: "Maths", from: "", to: "" },
      TODAY,
    );
    assert.equal(maths.items.length, 5);
    assert.ok(maths.items.every((session) => session.subject === "Maths"));

    const algebra = filterSessions(
      sessions,
      { query: "ALGEBRA", subject: "all", from: "", to: "" },
      TODAY,
    );
    assert.equal(algebra.items.length, 1);
    assert.equal(algebra.items[0].topic, "Algebra practice");

    const scienceText = filterSessions(
      sessions,
      { query: "science", subject: "all", from: "", to: "" },
      TODAY,
    );
    assert.equal(scienceText.items.length, 1);
  });

  it("filters by inclusive date range and rejects an inverted range", () => {
    const result = filterSessions(
      sessions,
      { query: "", subject: "all", from: "2026-12-13", to: "2026-12-14" },
      TODAY,
    );
    assert.deepEqual(
      result.items.map((session) => session.date),
      ["2026-12-14", "2026-12-13"],
    );

    const inverted = filterSessions(
      sessions,
      { query: "", subject: "all", from: "2026-12-15", to: "2026-12-12" },
      TODAY,
    );
    assert.equal(inverted.items.length, 0);
    assert.equal(inverted.rangeError, "Start date must be on or before end date.");
  });
});

describe("formatting and persistence guards", () => {
  it("formats durations, chart maxima and round-trips valid stored state", () => {
    assert.equal(formatDuration(45), "45m");
    assert.equal(formatDuration(60), "1h");
    assert.equal(formatDuration(200), "3h 20m");
    assert.equal(chartMaxHours(260), 6);
    assert.equal(chartMaxHours(0), 1);

    const state = createSeedState(TODAY);
    assert.deepEqual(parseStoredState(JSON.stringify(state)), state);
    assert.equal(parseStoredState("{not json"), null);
    assert.equal(parseStoredState(JSON.stringify({ ...state, goalHours: -1 })), null);
    assert.equal(
      parseStoredState(
        JSON.stringify({ ...state, sessions: [{ ...state.sessions[0], minutes: -5 }] }),
      ),
      null,
    );
  });
});
