import type { Category, CreateExpenseInput } from "./types.ts";

export const VALID_CATEGORIES: readonly Category[] = [
  "food",
  "transport",
  "housing",
  "utilities",
  "software",
  "hardware",
  "other",
] as const;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function validateCreateExpense(input: unknown): CreateExpenseInput {
  if (!input || typeof input !== "object") {
    throw new Error("Payload must be an object");
  }
  const obj = input as Record<string, unknown>;

  if (typeof obj.date !== "string" || !isValidIsoDate(obj.date)) {
    throw new Error("Invalid date: expected valid YYYY-MM-DD");
  }
  if (typeof obj.amount !== "number" || !Number.isFinite(obj.amount) || obj.amount <= 0) {
    throw new Error("Invalid amount: expected positive finite number");
  }
  if (typeof obj.category !== "string" || !VALID_CATEGORIES.includes(obj.category as Category)) {
    throw new Error(`Invalid category: must be one of ${VALID_CATEGORIES.join(", ")}`);
  }
  if (typeof obj.description !== "string" || obj.description.trim().length === 0) {
    throw new Error("Invalid description: must be non-empty string");
  }

  let tags: string[] = [];
  if (obj.tags !== undefined) {
    if (!Array.isArray(obj.tags) || !obj.tags.every((t) => typeof t === "string")) {
      throw new Error("Invalid tags: expected array of strings");
    }
    tags = obj.tags.map((t) => t.trim()).filter(Boolean);
  }

  return {
    date: obj.date,
    amount: obj.amount,
    category: obj.category as Category,
    description: obj.description.trim(),
    tags,
  };
}
