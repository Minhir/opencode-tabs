import { describe, expect, it } from "vitest";

import { closeTab, openTab, type Tab } from "./tabs.js";

const tab = (sessionID: string, title = sessionID, lastActiveTs = 0): Tab => ({
  sessionID,
  title,
  lastActiveTs,
});

describe("tab lifecycle", () => {
  it("appends the first visit and keeps insertion order on revisits", () => {
    const first = openTab({ tabs: [], tab: tab("one", "One") });
    const second = openTab({ tabs: first, tab: tab("two", "Two") });
    const revisited = openTab({ tabs: second, tab: tab("one", "One") });

    expect(revisited.map((item) => item.sessionID)).toEqual(["one", "two"]);
  });

  it("updates metadata without moving the tab", () => {
    const current = [tab("one", "Old", 1), tab("two", "Two", 2)];
    expect(openTab({ tabs: current, tab: tab("one", "New", 3) })).toEqual([
      tab("one", "New", 3),
      tab("two", "Two", 2),
    ]);
  });

  it("does not navigate when a background tab closes", () => {
    expect(
      closeTab({
        tabs: [tab("one"), tab("two")],
        tabId: "two",
        activeTabId: "one",
      }),
    ).toEqual({
      tabs: [tab("one")],
    });
  });

  it("selects the latest-activated remaining tab when the active tab closes", () => {
    expect(
      closeTab({
        tabs: [
          tab("one", "one", 1),
          tab("two", "two", 3),
          tab("three", "three", 2),
        ],
        tabId: "two",
        activeTabId: "two",
      }),
    ).toEqual({
      tabs: [tab("one", "one", 1), tab("three", "three", 2)],
      target: { name: "session", sessionID: "three" },
    });
  });

  it("uses the first display-order tab when activity timestamps are tied", () => {
    expect(
      closeTab({
        tabs: [
          tab("one", "one", 5),
          tab("two", "two", 5),
          tab("three", "three", 5),
        ],
        tabId: "three",
        activeTabId: "three",
      }),
    ).toEqual({
      tabs: [tab("one", "one", 5), tab("two", "two", 5)],
      target: { name: "session", sessionID: "one" },
    });
  });

  it("selects home when the final active tab closes", () => {
    expect(
      closeTab({ tabs: [tab("one")], tabId: "one", activeTabId: "one" }),
    ).toEqual({
      tabs: [],
      target: { name: "home" },
    });
  });
});
