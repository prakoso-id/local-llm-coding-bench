export type Category =
  | "food"
  | "transport"
  | "housing"
  | "utilities"
  | "software"
  | "hardware"
  | "other";

export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number; // positive number (e.g. USD or IDR)
  category: Category;
  description: string;
  tags: string[];
}

export interface CreateExpenseInput {
  date: string;
  amount: number;
  category: Category;
  description: string;
  tags?: string[];
}

export interface ExpenseFilter {
  from?: string; // inclusive YYYY-MM-DD
  to?: string; // inclusive YYYY-MM-DD
  category?: Category;
  tag?: string;
  minAmount?: number;
  maxAmount?: number;
}

export interface BudgetRule {
  category: Category;
  monthlyLimit: number;
}

export interface CategorySummary {
  category: Category;
  total: number;
  count: number;
  limit: number | null;
  remaining: number | null;
  utilizationPct: number | null;
  isOverBudget: boolean;
}

export interface MonthlySummary {
  month: string; // YYYY-MM
  grandTotal: number;
  totalCount: number;
  categories: CategorySummary[];
}
