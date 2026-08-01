import path from "node:path";

import type { TuiPluginApi } from "@opencode-ai/plugin/tui";
import { batch, createEffect, createSignal, on, onCleanup } from "solid-js";
import { PROJECT_NAME } from "./consts.js";
import { openTab, type Tab } from "./tabs.js";
import { isRecord, isTimestamp } from "./utils.js";

const PERSISTENCE_VERSION = 1;

export type TabScope = {
  projectID: string;
  path: string;
};

type PersistedTabs = {
  version: typeof PERSISTENCE_VERSION;
  tabs: Tab[];
};

export function tabScope({
  projectID,
  worktree,
  directory,
}: {
  projectID: string;
  worktree: string;
  directory: string;
}): TabScope {
  return {
    projectID,
    path: path
      .relative(path.resolve(worktree), directory)
      .replaceAll("\\", "/"),
  };
}

export function tabStorageKey(scope: TabScope): string {
  return [
    `${PROJECT_NAME}:tabs:v${PERSISTENCE_VERSION}`,
    encodeURIComponent(scope.projectID),
    encodeURIComponent(scope.path),
  ].join(":");
}

export function parsePersistedTabs(value: unknown): Tab[] {
  if (
    !isRecord(value) ||
    value.version !== PERSISTENCE_VERSION ||
    !Array.isArray(value.tabs)
  ) {
    return [];
  }

  const seen = new Set<string>();
  const tabs: Tab[] = [];

  for (const candidate of value.tabs) {
    if (isTab(candidate) && !seen.has(candidate.sessionID)) {
      seen.add(candidate.sessionID);
      tabs.push(candidate);
    }
  }

  return tabs;
}

export function persistedTabs(tabs: Tab[]): PersistedTabs {
  return {
    version: PERSISTENCE_VERSION,
    tabs,
  };
}

export function createPersistedTabs(api: TuiPluginApi) {
  const [tabs, setTabs] = createSignal<Tab[]>([]);
  const storage = createTabStorage(api);
  const [loadedKey, setLoadedKey] = createSignal<string>();
  const removedBeforeRestore = new Set<string>();
  const restored = () => loadedKey() !== undefined;

  createEffect(
    on(
      () => (api.kv.ready ? storage() : undefined),
      (resolvedStorage) => {
        if (!resolvedStorage || restored()) return;

        const { key, directory } = resolvedStorage;
        const restoredTabs = parsePersistedTabs(api.kv.get(key));

        let cancelled = false;
        onCleanup(() => {
          cancelled = true;
        });

        void validateRestoredTabs(api, restoredTabs, directory).then(
          (validatedTabs) => {
            if (cancelled || api.lifecycle.signal.aborted) return;

            batch(() => {
              setTabs((currentTabs) =>
                currentTabs.reduce(
                  (mergedTabs, currentTab) =>
                    openTab({ tabs: mergedTabs, tab: currentTab }),
                  validatedTabs.filter(
                    (tab) => !removedBeforeRestore.has(tab.sessionID),
                  ),
                ),
              );
              removedBeforeRestore.clear();
              setLoadedKey(key);
            });
          },
        );
      },
    ),
  );

  createEffect(() => {
    const key = loadedKey();

    if (key) {
      api.kv.set(key, persistedTabs(tabs()));
    }
  });

  const removeTab = (sessionID: string) => {
    if (!restored()) removedBeforeRestore.add(sessionID);
    setTabs((currentTabs) =>
      currentTabs.filter((tab) => tab.sessionID !== sessionID),
    );
  };

  return { tabs, setTabs, restored, removeTab };
}

async function validateRestoredTabs(
  api: TuiPluginApi,
  tabs: Tab[],
  directory: string,
): Promise<Tab[]> {
  const validated = await Promise.all(
    tabs.map(async (tab) => {
      if (api.state.session.get(tab.sessionID)) return tab;

      try {
        const result = await api.client.session.get(
          { sessionID: tab.sessionID, directory },
          { signal: api.lifecycle.signal },
        );
        return result.response.status === 404 ? undefined : tab;
      } catch {
        return tab;
      }
    }),
  );

  return validated.filter((tab): tab is Tab => tab !== undefined);
}

function createTabStorage(api: TuiPluginApi) {
  const [storage, setStorage] = createSignal<{
    key: string;
    directory: string;
  }>();
  let requested = false;

  createEffect(() => {
    if (requested || !api.state.ready) return;

    const directory = api.state.path.directory;
    const worktree = api.state.path.worktree;
    if (!directory || !worktree) return;

    requested = true;
    void api.client.project
      .current({ directory }, { signal: api.lifecycle.signal })
      .then((result) => {
        if (!result.data) return;
        setStorage({
          key: tabStorageKey(
            tabScope({ projectID: result.data.id, worktree, directory }),
          ),
          directory,
        });
      })
      .catch(() => undefined);
  });

  return storage;
}

function isTab(value: unknown): value is Tab {
  return (
    isRecord(value) &&
    typeof value.sessionID === "string" &&
    value.sessionID.length > 0 &&
    typeof value.title === "string" &&
    isTimestamp(value.lastActiveTs)
  );
}
