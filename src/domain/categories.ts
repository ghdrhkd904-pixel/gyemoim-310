import config from "../../config/category-keywords.json";

export interface ExpenseCategory {
  id: string;
  label: string;
  emoji: string;
}

export const EXPENSE_CATEGORIES: ExpenseCategory[] = config.categories.map(({ id, label, emoji }) => ({ id, label, emoji }));

export function categoryOf(id: string | undefined): ExpenseCategory {
  return EXPENSE_CATEGORIES.find((c) => c.id === id) ?? EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
}

/** 모임 대표 이모지 후보 */
export const MEETING_EMOJIS = ["🏕️", "⛺", "🏡", "🌊", "🎣", "🔥", "🛷", "⛰️", "🍖", "🍻", "💍", "🎂", "🚗", "✈️", "🎳", "⛳"];
