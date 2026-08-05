import type { TuiPluginApi, TuiRouteCurrent } from "@opencode-ai/plugin/tui";
import { createEffect, createSignal, on, onCleanup } from "solid-js";

import { createPersistedTabs } from "../persistence.js";
import { closeTab, openTab, type Tab } from "../tabs.js";

type RootTab = Pick<Tab, "sessionID" | "title">;

type RouteTask = {
  routeSessionID: string;
  rootPromise: Promise<RootTab | undefined>;
  suppressedRootIDs: Set<string>;
};

export function createSessionTabsController(api: TuiPluginApi) {
  const { tabs, setTabs, removeTab } = createPersistedTabs(api);
  const [activeRootID, setActiveRootID] = createSignal<string>();
  let currentTask: RouteTask | undefined;

  const unsubscribeFromSessionDeleted = api.event.on(
    "session.deleted",
    (event) => {
      const sessionID = event.properties.sessionID;
      currentTask?.suppressedRootIDs.add(sessionID);
      removeTab(sessionID);
      if (activeRootID() === sessionID) {
        setActiveRootID(undefined);
      }
    },
  );
  onCleanup(() => {
    currentTask = undefined;
    unsubscribeFromSessionDeleted();
  });

  createEffect(
    on(
      () => routeSessionID(api.route.current),
      (currentRouteSessionID) => {
        setActiveRootID(undefined);
        if (currentRouteSessionID === undefined) {
          currentTask = undefined;
          return;
        }

        const task: RouteTask = {
          routeSessionID: currentRouteSessionID,
          rootPromise: resolveRootTab(api, currentRouteSessionID),
          suppressedRootIDs: new Set(),
        };
        currentTask = task;

        void task.rootPromise.then((root) => {
          if (
            currentTask !== task ||
            !root ||
            task.suppressedRootIDs.has(root.sessionID) ||
            routeSessionID(api.route.current) !== currentRouteSessionID
          ) {
            return;
          }

          setTabs((currentTabs) =>
            openTab({
              tabs: currentTabs,
              tab: {
                ...root,
                lastActiveTs: Date.now(),
              },
            }),
          );
          setActiveRootID(root.sessionID);
        });
      },
    ),
  );

  const close = (sessionID: string) => {
    const currentTabs = tabs();
    const currentActiveRootID = activeRootID();
    const currentRouteSessionID = routeSessionID(api.route.current);
    const task = currentTask;
    const closeResult = closeTab({
      tabs: currentTabs,
      tabId: sessionID,
      activeTabId: currentActiveRootID,
    });

    task?.suppressedRootIDs.add(sessionID);
    removeTab(sessionID);

    if (closeResult.target) {
      navigateToCloseTarget(api, closeResult.target);
      return;
    }

    if (
      currentActiveRootID !== undefined ||
      currentRouteSessionID === undefined
    ) {
      return;
    }

    const unresolvedActiveTab = currentTabs.find(
      (tab) => tab.sessionID === sessionID,
    );
    if (
      !unresolvedActiveTab ||
      !task ||
      task.routeSessionID !== currentRouteSessionID
    ) {
      return;
    }

    void task.rootPromise.then((root) => {
      if (
        currentTask !== task ||
        root?.sessionID !== sessionID ||
        routeSessionID(api.route.current) !== currentRouteSessionID
      ) {
        return;
      }

      const latestResult = closeTab({
        tabs: [...tabs(), unresolvedActiveTab],
        tabId: sessionID,
        activeTabId: sessionID,
      });
      if (latestResult.target) {
        navigateToCloseTarget(api, latestResult.target);
      }
    });
  };

  const navigateBy = (offset: -1 | 1) => {
    const currentTabs = tabs();
    const currentActiveRootID = activeRootID();
    let targetIndex: number;

    if (currentActiveRootID === undefined) {
      targetIndex = offset === 1 ? 0 : currentTabs.length - 1;
    } else {
      if (currentTabs.length < 2) return false;

      const currentIndex = currentTabs.findIndex(
        (tab) => tab.sessionID === currentActiveRootID,
      );
      if (currentIndex === -1) return false;

      targetIndex =
        (currentIndex + offset + currentTabs.length) % currentTabs.length;
    }

    const target = currentTabs[targetIndex];

    if (!target) return false;

    api.route.navigate("session", { sessionID: target.sessionID });
    return true;
  };

  const closeActive = () => {
    const sessionID = activeRootID();
    if (!sessionID || !tabs().some((tab) => tab.sessionID === sessionID)) {
      return false;
    }

    close(sessionID);
    return true;
  };

  return {
    tabs,
    activeRootID,
    close,
    next: () => navigateBy(1),
    previous: () => navigateBy(-1),
    closeActive,
  };
}

async function resolveRootTab(
  api: TuiPluginApi,
  sessionID: string,
): Promise<RootTab | undefined> {
  const seen = new Set<string>();
  let currentID = sessionID;

  try {
    const directory = api.state.path.directory;
    while (!seen.has(currentID)) {
      seen.add(currentID);
      const session =
        api.state.session.get(currentID) ??
        (
          await api.client.session.get(
            { sessionID: currentID, directory },
            { signal: api.lifecycle.signal },
          )
        ).data;

      if (!session) return undefined;
      if (!session.parentID) {
        return { sessionID: session.id, title: session.title };
      }

      currentID = session.parentID;
    }
  } catch {
    return undefined;
  }
}

function navigateToCloseTarget(
  api: TuiPluginApi,
  target: { name: "session"; sessionID: string } | { name: "home" },
) {
  if (target.name === "session") {
    api.route.navigate("session", { sessionID: target.sessionID });
  } else {
    api.route.navigate("home");
  }
}

function routeSessionID(route: TuiRouteCurrent): string | undefined {
  return route.name === "session" && typeof route.params?.sessionID === "string"
    ? route.params.sessionID
    : undefined;
}
