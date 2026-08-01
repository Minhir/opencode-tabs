import babel from "@rollup/plugin-babel";
import { defineConfig } from "tsdown";

export default defineConfig({
  entry: "src/tui.tsx",
  plugins: [
    babel({
      babelHelpers: "bundled",
      extensions: [".ts", ".tsx"],
      presets: [
        "@babel/preset-typescript",
        [
          "babel-preset-solid",
          { moduleName: "@opentui/solid", generate: "universal" },
        ],
      ],
    }),
  ],
});
