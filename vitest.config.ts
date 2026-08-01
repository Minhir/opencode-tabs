import babel from "@rollup/plugin-babel";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    babel({
      babelHelpers: "bundled",
      extensions: [".ts", ".tsx"],
      include: ["src/**/*.ts", "src/**/*.tsx"],
      presets: [
        ["@babel/preset-typescript", { allExtensions: true, isTSX: true }],
        [
          "babel-preset-solid",
          { moduleName: "@opentui/solid", generate: "universal" },
        ],
      ],
    }),
  ],
});
