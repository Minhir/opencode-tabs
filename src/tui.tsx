import type { TuiPluginModule } from "@opencode-ai/plugin/tui";
import { PROJECT_NAME } from "./consts.js";
import { SessionTabs } from "./session-tabs/SessionTabs.jsx";

const plugin: TuiPluginModule = {
  id: PROJECT_NAME,
  tui: async (api) => {
    api.slots.register({
      slots: {
        app_bottom() {
          return <SessionTabs api={api} />;
        },
      },
    });
  },
};

export default plugin;
