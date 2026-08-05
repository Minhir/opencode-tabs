import type { TuiPluginApi, TuiRouteCurrent } from "@opencode-ai/plugin/tui";
import { createRoot, createSignal } from "solid-js";
import { describe, expect, it, vi } from "vitest";

import {
  parsePersistedTabs,
  persistedTabs,
  tabStorageKey,
} from "../persistence.js";
import { createSessionTabsController } from "./sessionTabsController.js";

vi.mock("solid-js", async () => {
  // @ts-expect-error Solid does not publish declarations for this runtime entry.
  return import("solid-js/dist/solid.js");
});

type LocalSession = { id: string; title: string; parentID?: string };

function createApi({
  routeSessionID,
  localSessions = {},
  storage = new Map<string, unknown>(),
  projectCurrent = vi.fn(async () => ({ data: { id: "project-one" } })),
  sessionGet = vi.fn(),
}: {
  routeSessionID?: string;
  localSessions?: Record<string, LocalSession>;
  storage?: Map<string, unknown>;
  projectCurrent?: ReturnType<typeof vi.fn>;
  sessionGet?: ReturnType<typeof vi.fn>;
}) {
  const navigate = vi.fn();
  const unsubscribeFromSessionDeleted = vi.fn();
  let deletedListener:
    | ((event: { properties: { sessionID: string } }) => void)
    | undefined;
  const initialRoute: TuiRouteCurrent = routeSessionID
    ? { name: "session", params: { sessionID: routeSessionID } }
    : { name: "home" };
  const [route, setRoute] = createSignal(initialRoute);
  const api = {
    state: {
      ready: true,
      path: { worktree: "/work/project", directory: "/work/project" },
      session: {
        get: (sessionID: string) => localSessions[sessionID],
      },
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
    event: {
      on: (
        _event: string,
        listener: (event: { properties: { sessionID: string } }) => void,
      ) => {
        deletedListener = listener;
        return unsubscribeFromSessionDeleted;
      },
    },
    route: {
      get current() {
        return route();
      },
      navigate,
    },
  } as unknown as TuiPluginApi;

  return {
    api,
    navigate,
    unsubscribeFromSessionDeleted,
    emitDeleted: (sessionID: string) =>
      deletedListener?.({ properties: { sessionID } }),
    setRouteSessionID: (sessionID?: string) =>
      setRoute(
        sessionID
          ? { name: "session", params: { sessionID } }
          : { name: "home" },
      ),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe("session tabs controller", () => {
  it("selects an edge tab when no tab is active", async () => {
    const key = tabStorageKey({ projectID: "project-one", path: "" });
    const storage = new Map<string, unknown>([
      [
        key,
        persistedTabs([
          { sessionID: "one", title: "One", lastActiveTs: 1 },
          { sessionID: "two", title: "Two", lastActiveTs: 2 },
          { sessionID: "three", title: "Three", lastActiveTs: 3 },
        ]),
      ],
    ]);
    const { api, navigate } = createApi({
      localSessions: {
        one: { id: "one", title: "One" },
        two: { id: "two", title: "Two" },
        three: { id: "three", title: "Three" },
      },
      storage,
    });
    let controller!: ReturnType<typeof createSessionTabsController>;
    const dispose = createRoot((dispose) => {
      controller = createSessionTabsController(api);
      return dispose;
    });

    try {
      await vi.waitFor(() => {
        expect(controller.activeRootID()).toBeUndefined();
        expect(controller.tabs().map((item) => item.sessionID)).toEqual([
          "one",
          "two",
          "three",
        ]);
      });

      expect(controller.next()).toBe(true);
      expect(navigate).toHaveBeenLastCalledWith("session", {
        sessionID: "one",
      });

      expect(controller.previous()).toBe(true);
      expect(navigate).toHaveBeenLastCalledWith("session", {
        sessionID: "three",
      });
    } finally {
      dispose();
    }
  });

  it("wraps next navigation from the last tab to the first", async () => {
    const key = tabStorageKey({ projectID: "project-one", path: "" });
    const storage = new Map<string, unknown>([
      [
        key,
        persistedTabs([
          { sessionID: "one", title: "One", lastActiveTs: 1 },
          { sessionID: "two", title: "Two", lastActiveTs: 2 },
          { sessionID: "three", title: "Three", lastActiveTs: 3 },
        ]),
      ],
    ]);
    const { api, navigate } = createApi({
      routeSessionID: "three",
      localSessions: {
        one: { id: "one", title: "One" },
        two: { id: "two", title: "Two" },
        three: { id: "three", title: "Three" },
      },
      storage,
    });
    let controller!: ReturnType<typeof createSessionTabsController>;
    const dispose = createRoot((dispose) => {
      controller = createSessionTabsController(api);
      return dispose;
    });

    try {
      await vi.waitFor(() => {
        expect(controller.activeRootID()).toBe("three");
        expect(controller.tabs().map((item) => item.sessionID)).toEqual([
          "one",
          "two",
          "three",
        ]);
      });

      expect(controller.next()).toBe(true);
      expect(navigate).toHaveBeenCalledWith("session", { sessionID: "one" });
    } finally {
      dispose();
    }
  });

  it("wraps previous navigation from the first tab to the last", async () => {
    const key = tabStorageKey({ projectID: "project-one", path: "" });
    const storage = new Map<string, unknown>([
      [
        key,
        persistedTabs([
          { sessionID: "one", title: "One", lastActiveTs: 1 },
          { sessionID: "two", title: "Two", lastActiveTs: 2 },
          { sessionID: "three", title: "Three", lastActiveTs: 3 },
        ]),
      ],
    ]);
    const { api, navigate } = createApi({
      routeSessionID: "one",
      localSessions: {
        one: { id: "one", title: "One" },
        two: { id: "two", title: "Two" },
        three: { id: "three", title: "Three" },
      },
      storage,
    });
    let controller!: ReturnType<typeof createSessionTabsController>;
    const dispose = createRoot((dispose) => {
      controller = createSessionTabsController(api);
      return dispose;
    });

    try {
      await vi.waitFor(() => {
        expect(controller.activeRootID()).toBe("one");
        expect(controller.tabs().map((item) => item.sessionID)).toEqual([
          "one",
          "two",
          "three",
        ]);
      });

      expect(controller.previous()).toBe(true);
      expect(navigate).toHaveBeenCalledWith("session", { sessionID: "three" });
    } finally {
      dispose();
    }
  });

  it("rejects navigation with one tab and closes the active visual tab", async () => {
    const key = tabStorageKey({ projectID: "project-one", path: "" });
    const storage = new Map<string, unknown>([
      [
        key,
        persistedTabs([{ sessionID: "one", title: "One", lastActiveTs: 1 }]),
      ],
    ]);
    const { api, navigate } = createApi({
      routeSessionID: "one",
      localSessions: { one: { id: "one", title: "One" } },
      storage,
    });
    let controller!: ReturnType<typeof createSessionTabsController>;
    const dispose = createRoot((dispose) => {
      controller = createSessionTabsController(api);
      return dispose;
    });

    try {
      await vi.waitFor(() => {
        expect(controller.activeRootID()).toBe("one");
        expect(controller.tabs()).toHaveLength(1);
      });

      expect(controller.next()).toBe(false);
      expect(controller.previous()).toBe(false);
      expect(navigate).not.toHaveBeenCalled();

      expect(controller.closeActive()).toBe(true);
      expect(controller.tabs()).toEqual([]);
      expect(navigate).toHaveBeenCalledWith("home");
    } finally {
      dispose();
    }
  });

  it("maps a child route to one active root tab", async () => {
    const sessionGet = vi.fn();
    const { api } = createApi({
      routeSessionID: "child",
      localSessions: {
        child: { id: "child", title: "Child", parentID: "root" },
        root: { id: "root", title: "Root" },
      },
      sessionGet,
    });
    let controller!: ReturnType<typeof createSessionTabsController>;
    const dispose = createRoot((dispose) => {
      controller = createSessionTabsController(api);
      return dispose;
    });

    try {
      await vi.waitFor(() => {
        expect(controller.tabs()).toEqual([
          expect.objectContaining({ sessionID: "root", title: "Root" }),
        ]);
        expect(controller.activeRootID()).toBe("root");
      });
      expect(sessionGet).not.toHaveBeenCalled();
    } finally {
      dispose();
    }
  });

  it("ignores a root resolved for a previous route", async () => {
    const childALookup = deferred<{
      data: LocalSession;
      response: { status: number };
    }>();
    const childBLookup = deferred<{
      data: LocalSession;
      response: { status: number };
    }>();
    const sessionGet = vi.fn(({ sessionID }: { sessionID: string }) =>
      sessionID === "child-a" ? childALookup.promise : childBLookup.promise,
    );
    const { api, setRouteSessionID } = createApi({
      routeSessionID: "child-a",
      localSessions: {
        "root-a": { id: "root-a", title: "Root A" },
        "root-b": { id: "root-b", title: "Root B" },
      },
      sessionGet,
    });
    let controller!: ReturnType<typeof createSessionTabsController>;
    const dispose = createRoot((dispose) => {
      controller = createSessionTabsController(api);
      return dispose;
    });

    try {
      await vi.waitFor(() =>
        expect(sessionGet).toHaveBeenCalledWith(
          { sessionID: "child-a", directory: "/work/project" },
          { signal: api.lifecycle.signal },
        ),
      );
      setRouteSessionID("child-b");
      await vi.waitFor(() =>
        expect(sessionGet).toHaveBeenCalledWith(
          { sessionID: "child-b", directory: "/work/project" },
          { signal: api.lifecycle.signal },
        ),
      );

      childBLookup.resolve({
        data: { id: "child-b", title: "Child B", parentID: "root-b" },
        response: { status: 200 },
      });
      await vi.waitFor(() => expect(controller.activeRootID()).toBe("root-b"));

      childALookup.resolve({
        data: { id: "child-a", title: "Child A", parentID: "root-a" },
        response: { status: 200 },
      });
      await childALookup.promise;
      await Promise.resolve();

      expect(controller.tabs().map((tab) => tab.sessionID)).toEqual(["root-b"]);
      expect(controller.activeRootID()).toBe("root-b");
    } finally {
      dispose();
    }
  });

  it("unsubscribes and ignores root resolution after disposal", async () => {
    const childLookup = deferred<{
      data: LocalSession;
      response: { status: number };
    }>();
    const sessionGet = vi.fn(() => childLookup.promise);
    const { api, unsubscribeFromSessionDeleted } = createApi({
      routeSessionID: "child",
      localSessions: { root: { id: "root", title: "Root" } },
      sessionGet,
    });
    let controller!: ReturnType<typeof createSessionTabsController>;
    const dispose = createRoot((dispose) => {
      controller = createSessionTabsController(api);
      return dispose;
    });
    let disposed = false;

    try {
      await vi.waitFor(() => expect(sessionGet).toHaveBeenCalledOnce());
      dispose();
      disposed = true;
      expect(unsubscribeFromSessionDeleted).toHaveBeenCalledOnce();

      childLookup.resolve({
        data: { id: "child", title: "Child", parentID: "root" },
        response: { status: 200 },
      });
      await childLookup.promise;
      await Promise.resolve();

      expect(controller.tabs()).toEqual([]);
      expect(controller.activeRootID()).toBeUndefined();
    } finally {
      if (!disposed) dispose();
    }
  });

  it("tracks the current route when persistence initialization fails", async () => {
    const { api } = createApi({
      routeSessionID: "root",
      localSessions: { root: { id: "root", title: "Root" } },
      projectCurrent: vi.fn(async () => {
        throw new Error("offline");
      }),
    });
    let controller!: ReturnType<typeof createSessionTabsController>;
    const dispose = createRoot((dispose) => {
      controller = createSessionTabsController(api);
      return dispose;
    });

    try {
      await vi.waitFor(() => {
        expect(controller.tabs()).toEqual([
          expect.objectContaining({ sessionID: "root", title: "Root" }),
        ]);
        expect(controller.activeRootID()).toBe("root");
      });
    } finally {
      dispose();
    }
  });

  it("does not resolve the current root again after persistence restores", async () => {
    const key = tabStorageKey({ projectID: "project-one", path: "" });
    const storage = new Map<string, unknown>();
    const projectLookup = deferred<{ data: { id: string } }>();
    const sessionGet = vi.fn(async () => ({
      data: { id: "child", title: "Child", parentID: "root" },
      response: { status: 200 },
    }));
    const { api } = createApi({
      routeSessionID: "child",
      localSessions: { root: { id: "root", title: "Root" } },
      storage,
      projectCurrent: vi.fn(() => projectLookup.promise),
      sessionGet,
    });
    let controller!: ReturnType<typeof createSessionTabsController>;
    const dispose = createRoot((dispose) => {
      controller = createSessionTabsController(api);
      return dispose;
    });

    try {
      await vi.waitFor(() => expect(controller.activeRootID()).toBe("root"));
      expect(sessionGet).toHaveBeenCalledOnce();

      projectLookup.resolve({ data: { id: "project-one" } });
      await vi.waitFor(() =>
        expect(
          parsePersistedTabs(storage.get(key)).map((tab) => tab.sessionID),
        ).toEqual(["root"]),
      );

      expect(sessionGet).toHaveBeenCalledOnce();
      expect(controller.activeRootID()).toBe("root");
    } finally {
      dispose();
    }
  });

  it("does not reopen a tab closed while its root is resolving", async () => {
    const key = tabStorageKey({ projectID: "project-one", path: "" });
    const storage = new Map<string, unknown>([
      [
        key,
        persistedTabs([
          { sessionID: "root", title: "Root", lastActiveTs: 1 },
          { sessionID: "other", title: "Other", lastActiveTs: 2 },
        ]),
      ],
    ]);
    const childLookup = deferred<{
      data: LocalSession;
      response: { status: number };
    }>();
    const sessionGet = vi.fn(() => childLookup.promise);
    const { api, navigate } = createApi({
      routeSessionID: "child",
      localSessions: {
        root: { id: "root", title: "Root" },
        other: { id: "other", title: "Other" },
      },
      storage,
      sessionGet,
    });
    let controller!: ReturnType<typeof createSessionTabsController>;
    const dispose = createRoot((dispose) => {
      controller = createSessionTabsController(api);
      return dispose;
    });

    try {
      await vi.waitFor(() =>
        expect(controller.tabs().map((tab) => tab.sessionID)).toEqual([
          "root",
          "other",
        ]),
      );
      controller.close("root");
      controller.close("other");
      childLookup.resolve({
        data: { id: "child", title: "Child", parentID: "root" },
        response: { status: 200 },
      });

      await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith("home"));
      expect(controller.tabs()).toEqual([]);
      expect(navigate).not.toHaveBeenCalledWith("session", {
        sessionID: "other",
      });
      expect(sessionGet).toHaveBeenCalledWith(
        { sessionID: "child", directory: "/work/project" },
        { signal: api.lifecycle.signal },
      );
    } finally {
      dispose();
    }
  });

  it("does not open a root deleted while route resolution is pending", async () => {
    const childLookup = deferred<{
      data: LocalSession;
      response: { status: number };
    }>();
    const rootRead = vi.fn();
    const sessionGet = vi.fn(() => childLookup.promise);
    const { api, emitDeleted } = createApi({
      routeSessionID: "child",
      localSessions: {
        root: {
          id: "root",
          get title() {
            rootRead();
            return "Root";
          },
        },
      },
      sessionGet,
    });
    let controller!: ReturnType<typeof createSessionTabsController>;
    const dispose = createRoot((dispose) => {
      controller = createSessionTabsController(api);
      return dispose;
    });

    try {
      await vi.waitFor(() => expect(sessionGet).toHaveBeenCalledOnce());
      emitDeleted("root");
      childLookup.resolve({
        data: { id: "child", title: "Child", parentID: "root" },
        response: { status: 200 },
      });

      await vi.waitFor(() => expect(rootRead).toHaveBeenCalledOnce());
      await Promise.resolve();
      expect(controller.tabs()).toEqual([]);
      expect(controller.activeRootID()).toBeUndefined();
    } finally {
      dispose();
    }
  });

  it("does not restore a tab deleted while validation is pending", async () => {
    const key = tabStorageKey({ projectID: "project-one", path: "" });
    const storage = new Map<string, unknown>([
      [
        key,
        persistedTabs([
          { sessionID: "deleted", title: "Deleted", lastActiveTs: 1 },
        ]),
      ],
    ]);
    const validation = deferred<{
      data: LocalSession;
      response: { status: number };
    }>();
    const sessionGet = vi.fn(() => validation.promise);
    const { api, emitDeleted } = createApi({ storage, sessionGet });
    let controller!: ReturnType<typeof createSessionTabsController>;
    const dispose = createRoot((dispose) => {
      controller = createSessionTabsController(api);
      return dispose;
    });

    try {
      await vi.waitFor(() => expect(sessionGet).toHaveBeenCalledOnce());
      emitDeleted("deleted");
      validation.resolve({
        data: { id: "deleted", title: "Deleted" },
        response: { status: 200 },
      });

      await vi.waitFor(() =>
        expect(parsePersistedTabs(storage.get(key))).toEqual([]),
      );
      expect(controller.tabs()).toEqual([]);
    } finally {
      dispose();
    }
  });
});
