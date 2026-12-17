import type { Metadata } from "next";
import { MonthlyBudgetTool } from "@/tools/management/monthly-budget-tool";

export const metadata: Metadata = {
  title: "Monthly Budget & Expense Manager",
  description: "Income vs category expense tracker, monthly savings goal progress bar, recurring bills and PDF/Excel export.",
};

export default function Page() {
  return <MonthlyBudgetTool />;
}
