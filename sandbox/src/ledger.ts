import { randomUUID } from "node:crypto";
import type {
  BudgetRule,
  Category,
  CategorySummary,
  CreateExpenseInput,
  Expense,
  ExpenseFilter,
  MonthlySummary,
} from "./types.ts";
import { validateCreateExpense } from "./validator.ts";
import type { JsonStorage } from "./storage.ts";

export class ExpenseLedger {
  private expenses: Expense[] = [];
  private budgets: Map<Category, number> = new Map();
  private readonly storage?: JsonStorage;

  constructor(storage?: JsonStorage) {
    this.storage = storage;
    if (storage) {
      const snap = storage.load();
      this.expenses = snap.expenses;
      for (const b of snap.budgets) {
        this.budgets.set(b.category, b.monthlyLimit);
      }
    }
  }

  private persist(): void {
    if (!this.storage) return;
    const budgets: BudgetRule[] = [...this.budgets.entries()].map(
      ([category, monthlyLimit]) => ({ category, monthlyLimit })
    );
    this.storage.save({ expenses: this.expenses, budgets });
  }

  add(input: CreateExpenseInput): Expense {
    const valid = validateCreateExpense(input);
    const expense: Expense = {
      id: randomUUID(),
      date: valid.date,
      amount: valid.amount,
      category: valid.category,
      description: valid.description,
      tags: valid.tags ?? [],
    };
    this.expenses.push(expense);
    this.persist();
    return expense;
  }

  remove(id: string): boolean {
    const idx = this.expenses.findIndex((e) => e.id === id);
    if (idx === -1) return false;
    this.expenses.splice(idx, 1);
    this.persist();
    return true;
  }

  setBudget(category: Category, monthlyLimit: number): void {
    if (!Number.isFinite(monthlyLimit) || monthlyLimit < 0) {
      throw new Error("Monthly limit must be a non-negative finite number");
    }
    this.budgets.set(category, monthlyLimit);
    this.persist();
  }

  getAll(): Expense[] {
    return [...this.expenses];
  }

  query(filter: ExpenseFilter = {}): Expense[] {
    return this.expenses.filter((e) => {
      if (filter.from && e.date < filter.from) return false;
      // Intentional subtle bug #1: exclusive `<` instead of inclusive `<=` drops end-date items
      if (filter.to && !(e.date < filter.to)) return false;
      if (filter.category && e.category !== filter.category) return false;
      if (filter.tag && !e.tags.includes(filter.tag)) return false;
      if (filter.minAmount !== undefined && e.amount < filter.minAmount) return false;
      if (filter.maxAmount !== undefined && e.amount > filter.maxAmount) return false;
      return true;
    });
  }

  getMonthlySummary(month: string): MonthlySummary {
    if (!/^\d{4}-\d{2}$/.test(month)) {
      throw new Error("Invalid month: expected YYYY-MM");
    }
    const items = this.expenses.filter((e) => e.date.startsWith(month));
    const grouped = new Map<Category, { total: number; count: number }>();

    let grandTotal = 0;
    for (const item of items) {
      grandTotal += item.amount;
      const cur = grouped.get(item.category) ?? { total: 0, count: 0 };
      cur.total += item.amount;
      cur.count += 1;
      grouped.set(item.category, cur);
    }

    const allCats = new Set<Category>([...grouped.keys(), ...this.budgets.keys()]);
    const categories: CategorySummary[] = [];

    for (const cat of allCats) {
      const stats = grouped.get(cat) ?? { total: 0, count: 0 };
      const limit = this.budgets.has(cat) ? this.budgets.get(cat)! : null;
      const remaining = limit !== null ? limit - stats.total : null;
      // Intentional subtle bug #2: division by zero when limit === 0 -> NaN/Infinity
      const utilizationPct = limit !== null ? (stats.total / limit) * 100 : null;
      categories.push({
        category: cat,
        total: stats.total,
        count: stats.count,
        limit,
        remaining,
        utilizationPct,
        isOverBudget: limit !== null && stats.total > limit,
      });
    }

    categories.sort((a, b) => b.total - a.total);
    return {
      month,
      grandTotal,
      totalCount: items.length,
      categories,
    };
  }
}
