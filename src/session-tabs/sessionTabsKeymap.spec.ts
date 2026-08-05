import type { TuiPluginApi } from "@opencode-ai/plugin/tui";
import { createRoot } from "solid-js";
import { describe, expect, it, vi } from "vitest";

import {
  createSessionTabsKeymap,
  resolveTabBindings,
} from "./sessionTabsKeymap.js";

vi.mock("solid-js", async () => {
  // @ts-expect-error Solid does not publish declarations for this runtime entry.
  return import("solid-js/dist/solid.js");
});

const commandIDs = {
  next: "opencode-tabs.next",
  previous: "opencode-tabs.previous",
  close: "opencode-tabs.close",
} as const;

describe("session tabs keymap", () => {
  it("has no bindings by default", () => {
    expect(resolveTabBindings(undefined)).toEqual([]);
  });

  it("maps configured aliases and ignores unrelated bindings", () => {
    expect(
      resolveTabBindings({
        keybinds: {
          next: ["<leader>]", "ctrl+tab"],
          previous: "<leader>[",
          close: { key: "<leader>w", preventDefault: false },
          unrelated: "ctrl+x",
        },
      }),
    ).toEqual([
      { key: "<leader>]", cmd: commandIDs.next, desc: "Next tab" },
      { key: "ctrl+tab", cmd: commandIDs.next, desc: "Next tab" },
      { key: "<leader>[", cmd: commandIDs.previous, desc: "Previous tab" },
      {
        key: "<leader>w",
        cmd: commandIDs.close,
        desc: "Close tab",
        preventDefault: false,
      },
    ]);
  });

  it("accepts explicit disabled bindings", () => {
    expect(
      resolveTabBindings({ keybinds: { next: false, previous: "none" } }),
    ).toEqual([]);
  });

  it("registers palette commands and returns their action results", () => {
    const unregisterCommands = vi.fn();
    const unregisterBindings = vi.fn();
    const registerLayer = vi
      .fn((_layer: unknown) => () => undefined)
      .mockReturnValueOnce(unregisterCommands)
      .mockReturnValueOnce(unregisterBindings);
    const api = {
      keymap: { registerLayer },
    } as unknown as TuiPluginApi;
    const actions = {
      next: vi.fn(() => true),
      previous: vi.fn(() => false),
      closeActive: vi.fn(() => true),
    };
    const bindings = [{ key: "ctrl+w", cmd: commandIDs.close }];

    const dispose = createRoot((dispose) => {
      createSessionTabsKeymap(api, bindings, actions);
      return dispose;
    });

    expect(registerLayer).toHaveBeenCalledTimes(2);
    const commandLayer = registerLayer.mock.calls[0]?.[0] as {
      commands: Array<{
        name: string;
        title: string;
        desc: string;
        category: string;
        namespace: string;
        run: (context: unknown) => boolean;
      }>;
    };
    expect(commandLayer).not.toHaveProperty("mode");
    expect(
      commandLayer.commands.map(
        ({ name, title, desc, category, namespace }) => ({
          name,
          title,
          desc,
          category,
          namespace,
        }),
      ),
    ).toEqual([
      {
        name: commandIDs.next,
        title: "Next tab",
        desc: "Switch to the next tab",
        category: "Tabs",
        namespace: "palette",
      },
      {
        name: commandIDs.previous,
        title: "Previous tab",
        desc: "Switch to the previous tab",
        category: "Tabs",
        namespace: "palette",
      },
      {
        name: commandIDs.close,
        title: "Close tab",
        desc: "Close the active tab",
        category: "Tabs",
        namespace: "palette",
      },
    ]);
    expect(registerLayer.mock.calls[1]?.[0]).toEqual({
      mode: "base",
      bindings,
    });

    expect(commandLayer.commands[0]?.run({})).toBe(true);
    expect(commandLayer.commands[1]?.run({})).toBe(false);
    expect(commandLayer.commands[2]?.run({})).toBe(true);
    expect(actions.next).toHaveBeenCalledOnce();
    expect(actions.previous).toHaveBeenCalledOnce();
    expect(actions.closeActive).toHaveBeenCalledOnce();

    dispose();
    expect(unregisterCommands).toHaveBeenCalledOnce();
    expect(unregisterBindings).toHaveBeenCalledOnce();
  });
});
