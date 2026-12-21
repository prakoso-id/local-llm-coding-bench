import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from "node:fs";
import { dirname } from "node:path";
import type { BudgetRule, Expense } from "./types.ts";

export interface LedgerSnapshot {
  expenses: Expense[];
  budgets: BudgetRule[];
}

export class JsonStorage {
  private readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  load(): LedgerSnapshot {
    if (!existsSync(this.filePath)) {
      return { expenses: [], budgets: [] };
    }
    const raw = readFileSync(this.filePath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<LedgerSnapshot>;
    return {
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
    };
  }

  save(snapshot: LedgerSnapshot): void {
    const dir = dirname(this.filePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    const tmp = `${this.filePath}.tmp`;
    writeFileSync(tmp, JSON.stringify(snapshot, null, 2), "utf-8");
    renameSync(tmp, this.filePath);
  }
}
