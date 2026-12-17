import type { Metadata } from "next";
import { MealGroceryTool } from "@/tools/management/meal-grocery-tool";

export const metadata: Metadata = {
  title: "Meal & Grocery Planner",
  description: "7-day breakfast/lunch/dinner schedule, auto-built grocery shopping list and weekly grocery budget tracker.",
};

export default function Page() {
  return <MealGroceryTool />;
}
