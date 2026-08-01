import { describe, expect, it } from "vitest";
import {
  getResponsiveTabWidth,
  MAX_TAB_WIDTH,
  MIN_TAB_WIDTH,
} from "./tabsLayout.js";

describe("getResponsiveTabWidth", () => {
  it("uses the maximum width when there are no tabs", () => {
    expect(getResponsiveTabWidth(10, 0)).toBe(MAX_TAB_WIDTH);
  });

  it("keeps widths within the configured bounds", () => {
    expect(getResponsiveTabWidth(10, 1)).toBe(MIN_TAB_WIDTH);
    expect(getResponsiveTabWidth(100, 1)).toBe(MAX_TAB_WIDTH);
  });

  it("leaves room for the new-tab button on the same row", () => {
    expect(getResponsiveTabWidth(32, 1)).toBe(27);
  });

  it("uses two rows for four tabs", () => {
    expect(getResponsiveTabWidth(52, 4)).toBe(23);
  });

  it("uses the largest width without adding another row", () => {
    expect(getResponsiveTabWidth(51, 2)).toBe(23);
  });
});
