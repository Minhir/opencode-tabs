import type { TuiPluginApi } from "@opencode-ai/plugin/tui";
import { createRoot, createSignal } from "solid-js";
import { describe, expect, it, vi } from "vitest";

import {
  createPersistedTabs,
  parsePersistedTabs,
  persistedTabs,
  tabScope,
  tabStorageKey,
} from "./persistence.js";
import { openTab, type Tab } from "./tabs.js";

vi.mock("solid-js", async () => {
  // @ts-expect-error Solid does not publish declarations for this runtime entry.
  return import("solid-js/dist/solid.js");
});

const tab = (sessionID: string, title = sessionID, lastActiveTs = 0): Tab => ({
  sessionID,
  title,
  lastActiveTs,
});

describe("persistence format", () => {
  it("ignores malformed and unknown-version values", () => {
    expect(parsePersistedTabs(undefined)).toEqual([]);
    expect(parsePersistedTabs({ version: 2, tabs: [tab("one")] })).toEqual([]);
    expect(parsePersistedTabs({ version: 1, tabs: "wrong" })).toEqual([]);
  });

  it("filters malformed entries and deduplicates first-seen IDs", () => {
    expect(
      parsePersistedTabs({
        version: 1,
        tabs: [
          tab("one", "First"),
          { sessionID: "", title: "Empty ID" },
          { sessionID: "two" },
          { sessionID: "invalid", title: "Invalid", lastActiveTs: "23" },
          tab("invalid-2", "Invalid", NaN),
          null,
          tab("one", "Duplicate"),
          tab("three", "Third"),
        ],
      }),
    ).toEqual([tab("one", "First"), tab("three", "Third")]);
  });

  it("uses the project and relative path as the storage scope", () => {
    expect(
      tabStorageKey({ projectID: "project:one", path: "packages/api" }),
    ).toBe("opencode-tabs:tabs:v1:project%3Aone:packages%2Fapi");
  });

  it("matches OpenCode's project-relative session path", () => {
    expect(
      tabScope({
        projectID: "project-one",
        worktree: "/work/project",
        directory: "/work/project",
      }),
    ).toEqual({ projectID: "project-one", path: "" });

    expect(
      tabScope({
        projectID: "project-one",
        worktree: "/work/project",
        directory: "/work/project/packages/api",
      }),
    ).toEqual({ projectID: "project-one", path: "packages/api" });
  });
});

function createApi({
  storage,
  directory = () => "/work/project",
  projectCurrent = vi.fn(async () => ({ data: { id: "project-one" } })),
  sessionGet = vi.fn(async () => ({
    data: {},
    response: { status: 200 },
  })),
  localSession = () => undefined,
}: {
  storage: Map<string, unknown>;
  directory?: () => string;
  projectCurrent?: ReturnType<typeof vi.fn>;
  sessionGet?: ReturnType<typeof vi.fn>;
  localSession?: (sessionID: string) => unknown;
}) {
  return {
    state: {
      ready: true,
      path: {
        worktree: "/work/project",
        get directory() {
          return directory();
        },
      },
      session: { get: localSession },
    },
    client: {
      project: { current: projectCurrent },
      session: { get: sessionGet },
    },
    lifecycle: { signal: new AbortController().signal },
    kv: {
      ready: true,
      get: (key: string) => storage.get(key),
      set: (key: string, value: unknown) => storage.set(key, value),
    },
  } as unknown as TuiPluginApi;
}

function mountPersistence(api: TuiPluginApi) {
  let persisted!: ReturnType<typeof createPersistedTabs>;
  const dispose = createRoot((dispose) => {
    persisted = createPersistedTabs(api);
    return dispose;
  });
  return { persisted, dispose };
}

describe("tab persistence", () => {
  it("keeps project and path from the initial resolved launch scope", async () => {
    const projectID = "project-one";
    const keyA = tabStorageKey({ projectID, path: "packages/a" });
    const keyB = tabStorageKey({ projectID, path: "packages/b" });
    const storage = new Map<string, unknown>([
      [keyA, persistedTabs([tab("a-one")])],
      [keyB, persistedTabs([tab("b-one")])],
    ]);
    const [directory, setDirectory] = createSignal("/work/project/packages/a");
    let resolveProject!: (value: { data: { id: string } }) => void;
    const projectCurrent = vi.fn(
      () =>
        new Promise<{ data: { id: string } }>((resolve) => {
          resolveProject = resolve;
        }),
    );
    const sessionGet = vi.fn(async () => ({
      data: {},
      response: { status: 200 },
    }));
    const api = createApi({
      storage,
      directory,
      projectCurrent,
      sessionGet,
    });
    const { persisted, dispose } = mountPersistence(api);

    try {
      await vi.waitFor(() => expect(projectCurrent).toHaveBeenCalledOnce());
      setDirectory("/work/project/packages/b");
      resolveProject({ data: { id: projectID } });

      await vi.waitFor(() => expect(persisted.restored()).toBe(true));
      expect(persisted.tabs()).toEqual([tab("a-one")]);
      expect(projectCurrent).toHaveBeenCalledWith(
        { directory: "/work/project/packages/a" },
        { signal: api.lifecycle.signal },
      );
      expect(sessionGet).toHaveBeenCalledWith(
        { sessionID: "a-one", directory: "/work/project/packages/a" },
        { signal: api.lifecycle.signal },
      );

      persisted.setTabs((tabs) => openTab({ tabs, tab: tab("a-two") }));
      await vi.waitFor(() =>
        expect(parsePersistedTabs(storage.get(keyA))).toEqual([
          tab("a-one"),
          tab("a-two"),
        ]),
      );
      expect(parsePersistedTabs(storage.get(keyB))).toEqual([tab("b-one")]);
    } finally {
      dispose();
    }
  });

  it("drops only restored tabs confirmed missing by the current server", async () => {
    const key = tabStorageKey({ projectID: "project-one", path: "" });
    const storage = new Map<string, unknown>([
      [
        key,
        persistedTabs([
          tab("synced"),
          tab("available"),
          tab("missing"),
          tab("server-error"),
          tab("network-error"),
        ]),
      ],
    ]);
    const sessionGet = vi.fn(async ({ sessionID }: { sessionID: string }) => {
      if (sessionID === "network-error") throw new Error("offline");
      if (sessionID === "missing") {
        return { data: undefined, response: { status: 404 } };
      }
      return {
        data: sessionID === "available" ? {} : undefined,
        response: { status: sessionID === "server-error" ? 500 : 200 },
      };
    });
    const api = createApi({
      storage,
      sessionGet,
      localSession: (sessionID) =>
        sessionID === "synced" ? { id: sessionID } : undefined,
    });
    const { persisted, dispose } = mountPersistence(api);

    try {
      await vi.waitFor(() => expect(persisted.restored()).toBe(true));
      expect(persisted.tabs()).toEqual([
        tab("synced"),
        tab("available"),
        tab("server-error"),
        tab("network-error"),
      ]);
      expect(sessionGet).not.toHaveBeenCalledWith(
        expect.objectContaining({ sessionID: "synced" }),
        expect.anything(),
      );
      expect(sessionGet).toHaveBeenCalledWith(
        { sessionID: "missing", directory: "/work/project" },
        { signal: api.lifecycle.signal },
      );
      await vi.waitFor(() =>
        expect(parsePersistedTabs(storage.get(key))).toEqual(persisted.tabs()),
      );
    } finally {
      dispose();
    }
  });

  it("merges visits and closes made while restored tabs validate", async () => {
    const key = tabStorageKey({ projectID: "project-one", path: "" });
    const storage = new Map<string, unknown>([
      [key, persistedTabs([tab("current"), tab("restored")])],
    ]);
    let finishValidation!: () => void;
    const sessionGet = vi.fn(
      () =>
        new Promise<{ data: object; response: { status: number } }>(
          (resolve) => {
            finishValidation = () =>
              resolve({ data: {}, response: { status: 200 } });
          },
        ),
    );
    const api = createApi({
      storage,
      sessionGet,
      localSession: (sessionID) =>
        sessionID === "current" ? { id: sessionID } : undefined,
    });
    const { persisted, dispose } = mountPersistence(api);

    try {
      await vi.waitFor(() => expect(sessionGet).toHaveBeenCalledOnce());
      persisted.setTabs((tabs) => openTab({ tabs, tab: tab("current") }));
      persisted.setTabs((tabs) => openTab({ tabs, tab: tab("visited") }));
      persisted.removeTab("current");
      finishValidation();

      await vi.waitFor(() => expect(persisted.restored()).toBe(true));
      expect(persisted.tabs()).toEqual([tab("restored"), tab("visited")]);
      expect(parsePersistedTabs(storage.get(key))).toEqual(persisted.tabs());
    } finally {
      dispose();
    }
  });
});
