import { expect, it } from "vitest";

import { resolveTabStatus } from "./tabStatus.js";

it("resolves execution state with user-attention precedence", () => {
  expect(
    resolveTabStatus({
      status: undefined,
      permissionCount: 0,
      questionCount: 0,
    }),
  ).toBeUndefined();
  expect(
    resolveTabStatus({
      status: { type: "busy" },
      permissionCount: 0,
      questionCount: 0,
    }),
  ).toBe("busy");
  expect(
    resolveTabStatus({
      status: { type: "busy" },
      permissionCount: 0,
      questionCount: 1,
    }),
  ).toBe("question");
  expect(
    resolveTabStatus({
      status: { type: "retry", attempt: 1, message: "retry", next: 100 },
      permissionCount: 1,
      questionCount: 1,
    }),
  ).toBe("permission");
});
