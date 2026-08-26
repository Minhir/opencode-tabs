import type { TuiPluginApi, TuiThemeCurrent } from "@opencode-ai/plugin/tui";
import { MouseButtons } from "@opentui/core/testing";
import { testRender } from "@opentui/solid";
import { describe, expect, it, vi } from "vitest";
import { TabItem } from "../components/TabItem.jsx";
import { persistedTabs, tabStorageKey } from "../persistence.js";
import type { Tab } from "../tabs.js";
import { SessionTabs } from "./SessionTabs.jsx";

vi.mock("solid-js", async () => {
  // @ts-expect-error Solid does not publish declarations for this runtime entry.
  return import("solid-js/dist/solid.js");
});

const colors = {} as TuiThemeCurrent;

function createApi({
  tabs = [],
  projectCurrent = vi.fn(async () => ({ data: { id: "project-one" } })),
  registerLayer = vi.fn(() => () => undefined),
}: {
  tabs?: Tab[];
  projectCurrent?: ReturnType<typeof vi.fn>;
  registerLayer?: ReturnType<typeof vi.fn>;
} = {}) {
  const key = tabStorageKey({ projectID: "project-one", path: "" });
  const storage = new Map<string, unknown>([[key, persistedTabs(tabs)]]);
  const sessions = new Map(
    tabs.map((tab) => [tab.sessionID, { id: tab.sessionID, title: tab.title }]),
  );
  const api = {
    state: {
      ready: true,
      path: { worktree: "/work/project", directory: "/work/project" },
      session: {
        get: (sessionID: string) => sessions.get(sessionID),
        status: () => undefined,
        permission: () => [],
        question: () => [],
      },
    },
    client: {
      project: { current: projectCurrent },
      session: {
        get: async ({ sessionID }: { sessionID: string }) => {
          const session = sessions.get(sessionID);
          return {
            data: session,
            response: { status: session ? 200 : 404 },
          };
        },
      },
    },
    lifecycle: { signal: new AbortController().signal },
    kv: {
      ready: true,
      get: (storageKey: string) => storage.get(storageKey),
      set: (storageKey: string, value: unknown) =>
        storage.set(storageKey, value),
    },
    event: { on: () => () => undefined },
    keymap: { registerLayer },
    route: { current: { name: "home" }, navigate: vi.fn() },
    theme: { current: colors },
  } as unknown as TuiPluginApi;

  return api;
}

const tab = (sessionID: string, title: string): Tab => ({
  sessionID,
  title,
  lastActiveTs: 1,
});

describe("SessionTabs rendering", () => {
  it("unregisters its keymap layer on disposal", async () => {
    const unregisterCommands = vi.fn();
    const unregisterBindings = vi.fn();
    const registerLayer = vi
      .fn(() => () => undefined)
      .mockReturnValueOnce(unregisterCommands)
      .mockReturnValueOnce(unregisterBindings);
    const api = createApi({ registerLayer });
    const setup = await testRender(
      () => <SessionTabs api={api} bindings={[]} />,
      {
        width: 40,
        height: 4,
      },
    );

    await setup.renderOnce();
    expect(registerLayer).toHaveBeenCalledTimes(2);

    setup.renderer.destroy();
    expect(unregisterCommands).toHaveBeenCalledOnce();
    expect(unregisterBindings).toHaveBeenCalledOnce();
  });

  it("mounts a concrete root before persistence is available", async () => {
    const api = createApi({
      projectCurrent: vi.fn(() => new Promise<never>(() => undefined)),
    });
    const setup = await testRender(
      () => <SessionTabs api={api} bindings={[]} />,
      {
        width: 40,
        height: 4,
      },
    );

    try {
      await setup.renderOnce();
      expect(setup.renderer.root.getChildrenCount()).toBe(1);
      expect(
        setup.renderer.root.getChildren()[0]?.height,
      ).toBeGreaterThanOrEqual(1);
    } finally {
      setup.renderer.destroy();
    }
  });

  it("reflows restored tabs through the real layout after resize", async () => {
    const api = createApi({
      tabs: [
        tab("one", "One"),
        tab("two", "Two"),
        tab("three", "Three"),
        tab("four", "Four"),
      ],
    });
    const setup = await testRender(
      () => <SessionTabs api={api} bindings={[]} />,
      {
        width: 66,
        height: 6,
      },
    );

    try {
      const wideFrame = await setup.waitForFrame((frame) =>
        ["One", "Two", "Three", "Four"].every((title) => frame.includes(title)),
      );
      expect(tabLines(wideFrame)).toHaveLength(1);

      setup.resize(52, 6);
      const narrowFrame = await setup.waitForFrame((frame) => {
        const lines = tabLines(frame);
        return lines.length === 2 && lines[1]?.includes("Three") === true;
      });
      expect(tabLines(narrowFrame)[0]).toContain("One");
      expect(tabLines(narrowFrame)[0]).toContain("Two");
      expect(tabLines(narrowFrame)[1]).toContain("Three");
      expect(tabLines(narrowFrame)[1]).toContain("Four");
      expect(tabLines(narrowFrame)[1]).toContain("+");
    } finally {
      setup.renderer.destroy();
    }
  });
});

describe("TabItem interaction", () => {
  it("keeps selection and close as distinct mouse targets", async () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const setup = await testRender(
      () => (
        <TabItem
          tab={tab("one", "One")}
          session={undefined}
          width={14}
          active={true}
          colors={colors}
          onSelect={onSelect}
          onClose={onClose}
        />
      ),
      { width: 20, height: 3 },
    );

    try {
      const frame = await setup.waitForFrame((value) => value.includes("×"));
      const firstLine = frame.split("\n")[0] ?? "";
      const closeX = firstLine.indexOf("×");

      expect(closeX).toBeGreaterThan(1);

      await setup.mockMouse.click(1, 0, MouseButtons.LEFT);
      expect(onSelect).toHaveBeenCalledOnce();
      expect(onClose).not.toHaveBeenCalled();

      await setup.mockMouse.click(closeX, 0, MouseButtons.LEFT);
      expect(onClose).toHaveBeenCalledOnce();
      expect(onSelect).toHaveBeenCalledOnce();

      await setup.mockMouse.click(1, 0, MouseButtons.MIDDLE);
      await setup.mockMouse.click(closeX, 0, MouseButtons.MIDDLE);
      expect(onClose).toHaveBeenCalledTimes(3);
      expect(onSelect).toHaveBeenCalledOnce();

      await setup.mockMouse.click(1, 0, MouseButtons.RIGHT);
      await setup.mockMouse.click(closeX, 0, MouseButtons.RIGHT);
      expect(onSelect).toHaveBeenCalledOnce();
      expect(onClose).toHaveBeenCalledTimes(3);
    } finally {
      setup.renderer.destroy();
    }
  });
});

function tabLines(frame: string): string[] {
  return frame
    .split("\n")
    .filter((line) =>
      ["One", "Two", "Three", "Four"].some((title) => line.includes(title)),
    );
}
