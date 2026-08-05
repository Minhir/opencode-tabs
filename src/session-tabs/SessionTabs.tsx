import type { TuiPluginApi } from "@opencode-ai/plugin/tui";
import { createMemo, createSignal, For, Show } from "solid-js";
import { NewTabButton } from "../components/NewTabButton.jsx";
import { TabItem } from "../components/TabItem.jsx";
import { resolveTabStatus } from "../tabStatus.js";
import {
  getResponsiveTabWidth,
  TAB_STRIP_PADDING,
  TABS_BOTTOM_MARGIN,
} from "../tabsLayout.js";
import { createSessionTabsController } from "./sessionTabsController.js";
import {
  createSessionTabsKeymap,
  type TabBinding,
} from "./sessionTabsKeymap.js";

type SessionTabsProps = {
  api: TuiPluginApi;
  bindings: readonly TabBinding[];
};

export function SessionTabs(props: SessionTabsProps) {
  const controller = createSessionTabsController(props.api);

  createSessionTabsKeymap(props.api, props.bindings, controller);

  const { tabs, activeRootID, close } = controller;
  const [boxWidth, setBoxWidth] = createSignal<number | null>(null);
  const tabWidth = createMemo(() => {
    const width = boxWidth();
    return width === null ? null : getResponsiveTabWidth(width, tabs().length);
  });

  return (
    <box
      width="100%"
      height="auto"
      minHeight={1}
      flexDirection="row"
      flexWrap="wrap"
      flexShrink={0}
      paddingX={TAB_STRIP_PADDING}
      marginBottom={TABS_BOTTOM_MARGIN}
      backgroundColor={props.api.theme.current.background}
      overflow="hidden"
      onSizeChange={function () {
        setBoxWidth(this.width);
      }}
    >
      <Show when={tabWidth()}>
        {(width) => (
          <For each={tabs()}>
            {(tab) => (
              <TabItem
                tab={tab}
                session={props.api.state.session.get(tab.sessionID)}
                width={width()}
                status={resolveTabStatus({
                  status: props.api.state.session.status(tab.sessionID),
                  permissionCount: props.api.state.session.permission(
                    tab.sessionID,
                  ).length,
                  questionCount: props.api.state.session.question(tab.sessionID)
                    .length,
                })}
                active={activeRootID() === tab.sessionID}
                colors={props.api.theme.current}
                onSelect={() =>
                  props.api.route.navigate("session", {
                    sessionID: tab.sessionID,
                  })
                }
                onClose={() => close(tab.sessionID)}
              />
            )}
          </For>
        )}
      </Show>
      <Show when={tabs().length > 0}>
        <NewTabButton
          colors={props.api.theme.current}
          onClick={() => props.api.route.navigate("home")}
        />
      </Show>
    </box>
  );
}
