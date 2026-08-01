export type Tab = {
  sessionID: string;
  title: string;
  lastActiveTs: number;
};

type CloseTarget = { name: "session"; sessionID: string } | { name: "home" };

type CloseResult = {
  tabs: Tab[];
  target?: CloseTarget;
};

export function openTab({ tabs, tab }: { tabs: Tab[]; tab: Tab }): Tab[] {
  const exists = !!tabs.find((item) => item.sessionID === tab.sessionID);

  if (!exists) return [...tabs, tab];

  return tabs.map((item) => (item.sessionID === tab.sessionID ? tab : item));
}

export function closeTab({
  tabs,
  tabId,
  activeTabId,
}: {
  tabs: Tab[];
  tabId: string;
  activeTabId?: string;
}): CloseResult {
  const remainingTabs = tabs.filter((tab) => tab.sessionID !== tabId);

  if (remainingTabs.length === tabs.length) return { tabs };
  if (tabId !== activeTabId) return { tabs: remainingTabs };

  const nextTab = mostRecentlyActiveTab(remainingTabs);

  return {
    tabs: remainingTabs,
    target: nextTab
      ? { name: "session", sessionID: nextTab.sessionID }
      : { name: "home" },
  };
}

function mostRecentlyActiveTab(tabs: readonly Tab[]): Tab | null {
  return tabs.reduce<Tab | null>(
    (best, tab) => (!best || tab.lastActiveTs > best.lastActiveTs ? tab : best),
    null,
  );
}
