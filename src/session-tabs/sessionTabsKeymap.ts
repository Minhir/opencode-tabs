import type { PluginOptions } from "@opencode-ai/plugin";
import {
  createBindingLookup,
  type TuiPluginApi,
} from "@opencode-ai/plugin/tui";
import { onCleanup } from "solid-js";
import { PROJECT_NAME } from "../consts.js";

export type TabBinding = ReturnType<
  typeof createBindingLookup
>["bindings"][number];
type TabBindingConfig = NonNullable<Parameters<typeof createBindingLookup>[0]>;

type SessionTabsActions = {
  next: () => boolean;
  previous: () => boolean;
  closeActive: () => boolean;
};

type CommandDefinition = {
  alias: string;
  action: keyof SessionTabsActions;
  name: string;
  title: string;
  desc: string;
};

const commandDefinitions: CommandDefinition[] = [
  {
    alias: "next",
    action: "next",
    name: `${PROJECT_NAME}.next`,
    title: "Next tab",
    desc: "Switch to the next tab",
  },
  {
    alias: "previous",
    action: "previous",
    name: `${PROJECT_NAME}.previous`,
    title: "Previous tab",
    desc: "Switch to the previous tab",
  },
  {
    alias: "close",
    action: "closeActive",
    name: `${PROJECT_NAME}.close`,
    title: "Close tab",
    desc: "Close the active tab",
  },
];

const commandMap = Object.fromEntries(
  commandDefinitions.map(({ alias, name }) => [alias, name]),
);
const commandNames = commandDefinitions.map(({ name }) => name);

export function resolveTabBindings(
  options: PluginOptions | undefined,
): readonly TabBinding[] {
  const config = options?.keybinds;
  if (!config || typeof config !== "object" || Array.isArray(config)) return [];

  return createBindingLookup(config as TabBindingConfig, {
    commandMap,
    bindingDefaults: ({ command }) => ({
      desc: commandDefinitions.find(({ name }) => name === command)?.title,
    }),
  }).gather(PROJECT_NAME, commandNames);
}

export function createSessionTabsKeymap(
  api: TuiPluginApi,
  bindings: readonly TabBinding[],
  actions: SessionTabsActions,
) {
  const unregisterCommands = api.keymap.registerLayer({
    commands: commandDefinitions.map((command) => ({
      name: command.name,
      title: command.title,
      desc: command.desc,
      category: "Tabs",
      namespace: "palette",
      run: actions[command.action],
    })),
  });
  const unregisterBindings = api.keymap.registerLayer({
    mode: "base",
    bindings,
  });

  onCleanup(() => {
    unregisterBindings();
    unregisterCommands();
  });
}
