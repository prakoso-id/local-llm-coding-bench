import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ExpenseLedger } from "../src/ledger.ts";
import { generateDetailedReport } from "../src/report.ts";
import { isValidIsoDate } from "../src/validator.ts";

describe("validator", () => {
  it("validates ISO dates strictly", () => {
    assert.equal(isValidIsoDate("2026-12-16"), true);
    assert.equal(isValidIsoDate("2026-02-29"), false); // 2026 is not a leap year
    assert.equal(isValidIsoDate("2024-02-29"), true);
    assert.equal(isValidIsoDate("16-12-2026"), false);
  });
});

describe("ExpenseLedger", () => {
  it("adds, queries by category, and removes expenses", () => {
    const ledger = new ExpenseLedger();
    const e1 = ledger.add({
      date: "2026-12-01",
      amount: 12.5,
      category: "food",
      description: "Coffee & sandwich",
      tags: ["work"],
    });
    ledger.add({
      date: "2026-12-05",
      amount: 45.0,
      category: "software",
      description: "Cloud backup",
      tags: ["infra"],
    });

    assert.equal(ledger.query({ category: "food" }).length, 1);
    assert.equal(ledger.remove(e1.id), true);
    assert.equal(ledger.getAll().length, 1);
  });

  it("computes monthly summary and budget alerts", () => {
    const ledger = new ExpenseLedger();
    ledger.setBudget("food", 100);
    ledger.add({ date: "2026-12-02", amount: 40, category: "food", description: "Groceries" });
    ledger.add({ date: "2026-12-10", amount: 75, category: "food", description: "Team dinner" });

    const summary = ledger.getMonthlySummary("2026-12");
    assert.equal(summary.grandTotal, 115);
    assert.equal(summary.totalCount, 2);
    const food = summary.categories.find((c) => c.category === "food")!;
    assert.equal(food.isOverBudget, true);
    assert.equal(food.remaining, -15);
  });
});

describe("generateDetailedReport", () => {
  it("renders markdown and CSV reports", () => {
    const ledger = new ExpenseLedger();
    ledger.add({ date: "2026-12-01", amount: 10, category: "food", description: "Lunch" });
    ledger.add({ date: "2026-12-02", amount: 12, category: "food", description: "Dinner" });
    ledger.add({ date: "2026-12-03", amount: 80, category: "food", description: "Feast, special" });

    const summary = ledger.getMonthlySummary("2026-12");
    const md = generateDetailedReport(summary, ledger.getAll(), {
      format: "markdown",
      includeAnomalies: true,
    });
    assert.match(md, /# Expense Report: 2026-12/);
    assert.match(md, /Feast, special/);

    const csv = generateDetailedReport(summary, ledger.getAll(), { format: "csv" });
    assert.match(csv, /"Feast, special"/);
  });
});
