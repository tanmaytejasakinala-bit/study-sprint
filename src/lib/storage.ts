import {
  createSeedState,
  isStudyState,
  parseStoredState,
  STORAGE_KEY,
  type StudyState,
} from "./study.ts";

export type LoadResult =
  | { status: "ready"; state: StudyState; persistenceError: string | null }
  | { status: "corrupt"; message: string };

export function loadStudyState(today: string): LoadResult {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return {
      status: "corrupt",
      message:
        "This browser is blocking local storage, so StudySprint can’t reach your saved sessions.",
    };
  }

  if (raw === null) {
    const seeded = createSeedState(today);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return { status: "ready", state: seeded, persistenceError: null };
    } catch {
      return {
        status: "ready",
        state: seeded,
        persistenceError:
          "Sample sessions loaded, but this browser won’t let StudySprint save changes.",
      };
    }
  }

  const parsed = parseStoredState(raw);
  if (!parsed) {
    return {
      status: "corrupt",
      message:
        "Your saved study data couldn’t be read. Reset it to load a fresh sample week.",
    };
  }

  return { status: "ready", state: parsed, persistenceError: null };
}

export function saveStudyState(state: StudyState): string | null {
  if (!isStudyState(state)) {
    return "StudySprint blocked an invalid save. Your current dashboard is unchanged.";
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return null;
  } catch {
    return "Changes couldn’t be saved in this browser. They’ll be lost when you close this tab.";
  }
}

export function resetStudyState(today: string): LoadResult {
  const seeded = createSeedState(today);
  try {
    // Replace in one write: never remove the previous record before a save succeeds.
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
    return { status: "ready", state: seeded, persistenceError: null };
  } catch {
    return {
      status: "corrupt",
      message:
        "StudySprint couldn’t save a replacement sample week. Your previous stored data was not removed; retry when storage is available.",
    };
  }
}
