import type { TuiPluginModule } from "@opencode-ai/plugin/tui";
import { PROJECT_NAME } from "./consts.js";
import { SessionTabs } from "./session-tabs/SessionTabs.jsx";
import { resolveTabBindings } from "./session-tabs/sessionTabsKeymap.js";

const plugin: TuiPluginModule = {
  id: PROJECT_NAME,
  tui: async (api, options) => {
    const bindings = resolveTabBindings(options);

    api.slots.register({
      slots: {
        app_bottom() {
          return <SessionTabs api={api} bindings={bindings} />;
        },
      },
    });
  },
};

export default plugin;
