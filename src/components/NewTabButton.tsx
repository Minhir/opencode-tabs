import type { TuiThemeCurrent } from "@opencode-ai/plugin/tui";
import { NEW_TAB_BUTTON_WIDTH } from "../tabsLayout.js";

type NewTabButtonProps = {
  colors: TuiThemeCurrent;
  onClick: () => void;
};

export function NewTabButton(props: NewTabButtonProps) {
  return (
    <box
      width={NEW_TAB_BUTTON_WIDTH}
      height={1}
      flexDirection="row"
      flexShrink={0}
      justifyContent="center"
      alignItems="center"
      paddingLeft={1}
      paddingRight={1}
      onMouseUp={(event) => {
        if (event.button === 0) props.onClick();
      }}
    >
      <text fg={props.colors.textMuted} wrapMode="none">
        +
      </text>
    </box>
  );
}
