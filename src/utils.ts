export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isTimestamp(value: unknown): value is number {
  return Number.isFinite(value);
}
