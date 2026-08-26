import type { TuiPluginApi, TuiThemeCurrent } from "@opencode-ai/plugin/tui";
import type { TextRenderable } from "@opentui/core";
import {
  type Accessor,
  createEffect,
  createSignal,
  onCleanup,
  Show,
} from "solid-js";

import {
  BUSY_SPINNER_FRAMES,
  type TabStatus,
  tabStatusColor,
  tabStatusGlyph,
} from "../tabStatus.js";
import type { Tab } from "../tabs.js";

const CROSS_ICON = "×";

function createAnimation({
  frameDurationMs,
  numberOfFrames,
  active,
}: {
  frameDurationMs: number;
  numberOfFrames: number;
  active: Accessor<boolean>;
}) {
  const [frame, setFrame] = createSignal(0);

  createEffect(() => {
    setFrame(0);

    if (!active()) {
      return;
    }

    const timer = setInterval(
      () => setFrame((currentFrame) => (currentFrame + 1) % numberOfFrames),
      frameDurationMs,
    );
    onCleanup(() => clearInterval(timer));
  });

  return frame;
}

type TabItemProps = {
  tab: Tab;
  session: ReturnType<TuiPluginApi["state"]["session"]["get"]>;
  width: number;
  status?: TabStatus;
  active: boolean;
  colors: TuiThemeCurrent;
  onSelect: () => void;
  onClose: () => void;
};

export function TabItem(props: TabItemProps) {
  const animationFrame = createAnimation({
    frameDurationMs: 80,
    numberOfFrames: BUSY_SPINNER_FRAMES.length,
    active: () => props.status === "busy" || props.status === "retry",
  });
  const [titleSize, setTitleSize] = createSignal({ width: 0, scrollWidth: 0 });
  const backgroundColor = () =>
    props.active ? props.colors.backgroundElement : props.colors.background;
  const title = () =>
    props.session?.title.trim() ||
    props.tab.title.trim() ||
    props.tab.sessionID;
  const titleOverflows = () => {
    const { width, scrollWidth } = titleSize();
    return scrollWidth > width;
  };
  let titleText: TextRenderable | undefined;

  const updateTitleSize = () => {
    if (titleText === undefined) return;
    setTitleSize({
      width: titleText.width,
      scrollWidth: titleText.scrollWidth,
    });
  };

  return (
    <box
      width={props.width}
      height={1}
      flexDirection="row"
      flexShrink={0}
      overflow="hidden"
    >
      <box
        width={props.width - 1}
        height={1}
        flexDirection="row"
        flexShrink={0}
        alignItems="center"
        paddingLeft={1}
        backgroundColor={backgroundColor()}
        onMouseUp={(event) => {
          if (event.button === 0) props.onSelect();
          if (event.button === 1) props.onClose();
        }}
      >
        <Show when={props.status} keyed>
          {(status: TabStatus) => (
            <box height={1} flexShrink={0} paddingRight={1}>
              <text fg={props.colors[tabStatusColor(status)]} wrapMode="none">
                {tabStatusGlyph(status, animationFrame())}
              </text>
            </box>
          )}
        </Show>
        <box
          height={1}
          flexGrow={1}
          overflow="hidden"
          flexShrink={1}
          flexBasis={0}
          minWidth={1}
        >
          <text
            ref={(element) => {
              titleText = element;
            }}
            content={title()}
            width="100%"
            height={1}
            fg={props.active ? props.colors.primary : props.colors.textMuted}
            wrapMode="none"
            onSizeChange={updateTitleSize}
            on:line-info-change={updateTitleSize}
          />
          <Show when={titleOverflows()}>
            <text
              position="absolute"
              top={0}
              right={0}
              fg={props.active ? props.colors.primary : props.colors.textMuted}
              wrapMode="none"
            >
              …
            </text>
          </Show>
        </box>
        <box
          paddingLeft={1}
          flexShrink={0}
          onMouseUp={(event) => {
            event.stopPropagation();
            if (event.button !== 0 && event.button !== 1) return;
            props.onClose();
          }}
        >
          <text fg={props.colors.textMuted} wrapMode="none">
            {CROSS_ICON}
          </text>
        </box>
      </box>
      <text fg={props.colors.borderSubtle}>│</text>
    </box>
  );
}
