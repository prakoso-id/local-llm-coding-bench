import type { Category, Expense, MonthlySummary } from "./types.ts";

export interface ReportOptions {
  format: "markdown" | "csv";
  includeAnomalies?: boolean;
  anomalyMultiplier?: number;
  currency?: string;
}

/**
 * Intentionally monolithic report generator (~130 lines) meant as a refactoring target.
 * Mixes currency formatting, statistics/anomaly detection, grouping, CSV escaping,
 * and Markdown rendering inside a single function.
 */
export function generateDetailedReport(
  summary: MonthlySummary,
  expenses: Expense[],
  options: ReportOptions
): string {
  const currency = options.currency ?? "USD";
  const multiplier = options.anomalyMultiplier ?? 2.0;

  // Filter expenses matching the summary month and sort chronologically
  const monthExpenses = expenses
    .filter((e) => e.date.startsWith(summary.month))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Compute per-category mean for anomaly detection
  const catTotals = new Map<Category, number>();
  const catCounts = new Map<Category, number>();
  for (const e of monthExpenses) {
    catTotals.set(e.category, (catTotals.get(e.category) ?? 0) + e.amount);
    catCounts.set(e.category, (catCounts.get(e.category) ?? 0) + 1);
  }

  const anomalies: Array<{ expense: Expense; avg: number; ratio: number }> = [];
  if (options.includeAnomalies) {
    for (const e of monthExpenses) {
      const cnt = catCounts.get(e.category) ?? 0;
      const tot = catTotals.get(e.category) ?? 0;
      if (cnt >= 2) {
        const avg = tot / cnt;
        if (avg > 0 && e.amount >= avg * multiplier) {
          anomalies.push({ expense: e, avg, ratio: e.amount / avg });
        }
      }
    }
  }

  // CSV branch
  if (options.format === "csv") {
    const escapeCsv = (val: string): string => {
      if (val.includes(",") || val.includes('"') || val.includes("\n")) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return val;
    };
    const lines: string[] = ["id,date,category,amount,currency,description,tags"];
    for (const e of monthExpenses) {
      lines.push(
        [
          escapeCsv(e.id),
          escapeCsv(e.date),
          escapeCsv(e.category),
          e.amount.toFixed(2),
          escapeCsv(currency),
          escapeCsv(e.description),
          escapeCsv(e.tags.join(";")),
        ].join(",")
      );
    }
    return lines.join("\n") + "\n";
  }

  // Markdown branch
  const out: string[] = [];
  out.push(`# Expense Report: ${summary.month}`);
  out.push("");
  out.push(`- **Total Spend:** ${currency} ${summary.grandTotal.toFixed(2)}`);
  out.push(`- **Transactions:** ${summary.totalCount}`);
  out.push("");

  out.push("## Category Breakdown");
  out.push("");
  out.push("| Category | Count | Spend | Budget | Status |");
  out.push("| --- | ---: | ---: | ---: | --- |");
  for (const c of summary.categories) {
    const spendStr = `${currency} ${c.total.toFixed(2)}`;
    const limitStr = c.limit !== null ? `${currency} ${c.limit.toFixed(2)}` : "-";
    let status = "OK";
    if (c.isOverBudget) {
      status = `OVER (${c.utilizationPct !== null ? c.utilizationPct.toFixed(0) : "?"}%)`;
    } else if (c.utilizationPct !== null && c.utilizationPct >= 80) {
      status = `WARN (${c.utilizationPct.toFixed(0)}%)`;
    }
    out.push(`| ${c.category} | ${c.count} | ${spendStr} | ${limitStr} | ${status} |`);
  }
  out.push("");

  if (options.includeAnomalies) {
    out.push("## Spending Anomalies");
    out.push("");
    if (anomalies.length === 0) {
      out.push("No unusual transactions detected.");
    } else {
      for (const a of anomalies) {
        out.push(
          `- **${a.expense.date}** (${a.expense.category}): ${currency} ${a.expense.amount.toFixed(2)} — "${a.expense.description}" (${a.ratio.toFixed(1)}x category avg ${currency} ${a.avg.toFixed(2)})`
        );
      }
    }
    out.push("");
  }

  out.push("## Transactions");
  out.push("");
  for (const e of monthExpenses) {
    const tagStr = e.tags.length > 0 ? ` [${e.tags.join(", ")}]` : "";
    out.push(`- ${e.date} | ${e.category} | ${currency} ${e.amount.toFixed(2)} | ${e.description}${tagStr}`);
  }
  return out.join("\n") + "\n";
}
