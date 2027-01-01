import assert from "node:assert/strict";
import { test } from "node:test";
import { createSeedState, STORAGE_KEY } from "../src/lib/study.ts";
import { loadStudyState, saveStudyState, resetStudyState } from "../src/lib/storage.ts";

const TODAY = "2026-12-16";

function withStorage(run: (records: Map<string, string>) => void, options: { blockedRead?: boolean; blockedWrite?: boolean; blockedRemove?: boolean } = {}) {
  const records = new Map<string, string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem(key: string) {
          if (options.blockedRead) throw new Error("Read blocked");
          return records.get(key) ?? null;
        },
        setItem(key: string, value: string) {
          if (options.blockedWrite) throw new Error("Write blocked");
          records.set(key, value);
        },
        removeItem(key: string) {
          if (options.blockedRemove) throw new Error("Remove blocked");
          records.delete(key);
        },
      },
    },
  });
  try { run(records); }
  finally {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
}

test("new storage seeds and saves a sample week", () => {
  withStorage(records => {
    const result = loadStudyState(TODAY);
    assert.equal(result.status, "ready");
    assert.ok(records.has(STORAGE_KEY));
    if (result.status === "ready") {
      assert.equal(result.persistenceError, null);
      assert.deepEqual(JSON.parse(records.get(STORAGE_KEY)!), result.state);
    }
  });
});
test("saved state round-trips, including a changed goal", () => {
  withStorage(() => {
    const state = { ...createSeedState(TODAY), goalHours: 7.5 };
    assert.equal(saveStudyState(state), null);
    const result = loadStudyState(TODAY);
    assert.equal(result.status, "ready");
    if (result.status === "ready") assert.deepEqual(result.state, state);
  });
});
test("corrupt state is not overwritten automatically", () => {
  withStorage(records => {
    records.set(STORAGE_KEY, "{bad json");
    assert.equal(loadStudyState(TODAY).status, "corrupt");
    assert.equal(records.get(STORAGE_KEY), "{bad json");
  });
});
test("blocked reads and writes are reported instead of pretending success", () => {
  withStorage(() => {
    assert.equal(loadStudyState(TODAY).status, "corrupt");
  }, { blockedRead: true });
  withStorage(() => {
    const result = loadStudyState(TODAY);
    assert.equal(result.status, "ready");
    if (result.status === "ready") assert.ok(result.persistenceError);
    assert.match(saveStudyState(createSeedState(TODAY)) ?? "", /couldn.t be saved/);
  }, { blockedWrite: true });
});
test("invalid saved values do not replace valid data", () => {
  withStorage(records => {
    const state = createSeedState(TODAY);
    saveStudyState(state);
    const snapshot = records.get(STORAGE_KEY);
    assert.match(saveStudyState({ ...state, goalHours: -1 }) ?? "", /invalid save/);
    assert.equal(records.get(STORAGE_KEY), snapshot);
  });
});
test("explicit reset replaces corrupt data without removing the previous record first", () => {
  withStorage(records => {
    records.set(STORAGE_KEY, "bad");
    const result = resetStudyState(TODAY);
    assert.equal(result.status, "ready");
    if (result.status === "ready") {
      assert.equal(result.persistenceError, null);
      assert.deepEqual(JSON.parse(records.get(STORAGE_KEY)!), result.state);
    }
  }, { blockedRemove: true });
});
test("blocked replacement preserves the previous stored data on reset", () => {
  withStorage(records => {
    records.set(STORAGE_KEY, "bad");
    const result = resetStudyState(TODAY);
    assert.equal(result.status, "corrupt");
    if (result.status === "corrupt") assert.match(result.message, /not removed/);
    assert.equal(records.get(STORAGE_KEY), "bad");
  }, { blockedWrite: true });
  withStorage(records => {
    const previous = JSON.stringify({ ...createSeedState(TODAY), goalHours: 7.5 });
    records.set(STORAGE_KEY, previous);
    assert.equal(resetStudyState(TODAY).status, "corrupt");
    assert.equal(records.get(STORAGE_KEY), previous);
  }, { blockedWrite: true });
});
