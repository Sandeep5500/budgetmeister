export type TxnType =
  | "card_purchase"
  | "recurring_card"
  | "zelle_in"
  | "zelle_out"
  | "wire_in"
  | "wire_out"
  | "fee"
  | "ach"
  | "atm"
  | "return"
  | "other";

export type Category =
  | "Dining"
  | "Coffee"
  | "Groceries"
  | "Transport"
  | "Travel"
  | "Shopping"
  | "Subscriptions"
  | "Bills & Utilities"
  | "Rent & Housing"
  | "Personal Care"
  | "Entertainment"
  | "Health"
  | "Education"
  | "Alcohol"
  | "Cash & ATM"
  | "Fees"
  | "Income"
  | "Transfers"
  | "Other";

export const ALL_CATEGORIES: Category[] = [
  "Dining",
  "Coffee",
  "Groceries",
  "Transport",
  "Travel",
  "Shopping",
  "Subscriptions",
  "Bills & Utilities",
  "Rent & Housing",
  "Personal Care",
  "Entertainment",
  "Health",
  "Education",
  "Alcohol",
  "Cash & ATM",
  "Fees",
  "Income",
  "Transfers",
  "Other",
];

// Categories that count as "spending". Excluded from totals/charts:
//  - Income, Transfers (movement, not consumption)
//  - Education (excludes the tuition outlier that would dominate every chart;
//    these txns still appear in the transactions list so they're not hidden)
export const SPENDING_CATEGORIES: Category[] = [
  "Dining",
  "Coffee",
  "Groceries",
  "Transport",
  "Travel",
  "Shopping",
  "Subscriptions",
  "Bills & Utilities",
  "Rent & Housing",
  "Personal Care",
  "Entertainment",
  "Health",
  "Alcohol",
  "Cash & ATM",
  "Fees",
  "Other",
];

export const CATEGORY_COLORS: Record<Category, string> = {
  Dining: "#ff6b8a",
  Coffee: "#ffb84f",
  Groceries: "#9fff5b",
  Transport: "#4fe3ff",
  Travel: "#a780ff",
  Shopping: "#ff4fd8",
  Subscriptions: "#ff8c42",
  "Bills & Utilities": "#5b8fff",
  "Rent & Housing": "#c97aff",
  "Personal Care": "#ffd166",
  Entertainment: "#06d6a0",
  Health: "#ef476f",
  Education: "#7dd3fc",
  Alcohol: "#f472b6",
  "Cash & ATM": "#a3a3a3",
  Fees: "#ff5252",
  Income: "#7afca5",
  Transfers: "#7a8aab",
  Other: "#8d9cb5",
};

// Top-level grouping for dashboards. Sub-categories (the leaf `Category`) are
// what each transaction is actually tagged with; main categories are a UX
// convenience for "give me the 5-bucket overview".
export type MainCategory =
  | "Food & Drink"
  | "Transport"
  | "Lifestyle"
  | "Bills & Recurring"
  | "Money Movement"
  | "Other";

export const ALL_MAIN_CATEGORIES: MainCategory[] = [
  "Food & Drink",
  "Transport",
  "Lifestyle",
  "Bills & Recurring",
  "Money Movement",
  "Other",
];

export const CATEGORY_TO_MAIN: Record<Category, MainCategory> = {
  // Food & Drink
  Dining: "Food & Drink",
  Coffee: "Food & Drink",
  Groceries: "Food & Drink",
  Alcohol: "Food & Drink",
  // Transport
  Transport: "Transport",
  Travel: "Transport",
  // Lifestyle
  Shopping: "Lifestyle",
  Entertainment: "Lifestyle",
  "Personal Care": "Lifestyle",
  Health: "Lifestyle",
  // Bills & Recurring
  Subscriptions: "Bills & Recurring",
  "Bills & Utilities": "Bills & Recurring",
  "Rent & Housing": "Bills & Recurring",
  Education: "Bills & Recurring",
  // Money Movement
  Income: "Money Movement",
  Transfers: "Money Movement",
  "Cash & ATM": "Money Movement",
  Fees: "Money Movement",
  // Other
  Other: "Other",
};

export const MAIN_CATEGORY_COLORS: Record<MainCategory, string> = {
  "Food & Drink": "#ff6b8a",
  Transport: "#4fe3ff",
  Lifestyle: "#ff4fd8",
  "Bills & Recurring": "#ff8c42",
  "Money Movement": "#7afca5",
  Other: "#8d9cb5",
};

// Sub-types within "Subscriptions" — used by the Signals dashboard to group
// recurring charges into meaningful buckets (Netflix ≠ Claude ≠ AWS).
export type SubscriptionType =
  | "Streaming"
  | "AI & Dev Tools"
  | "Cloud & Storage"
  | "News & Reading"
  | "Fitness & Health"
  | "Productivity"
  | "Gaming"
  | "Other Recurring";

export const ALL_SUBSCRIPTION_TYPES: SubscriptionType[] = [
  "Streaming",
  "AI & Dev Tools",
  "Cloud & Storage",
  "News & Reading",
  "Fitness & Health",
  "Productivity",
  "Gaming",
  "Other Recurring",
];

export const SUBSCRIPTION_TYPE_COLORS: Record<SubscriptionType, string> = {
  Streaming: "#ff6b8a",
  "AI & Dev Tools": "#a780ff",
  "Cloud & Storage": "#4fe3ff",
  "News & Reading": "#ffb84f",
  "Fitness & Health": "#9fff5b",
  Productivity: "#5b8fff",
  Gaming: "#06d6a0",
  "Other Recurring": "#8d9cb5",
};

export interface ParsedTransaction {
  postDate: string; // ISO date YYYY-MM-DD
  txDate: string;   // ISO date YYYY-MM-DD (may equal postDate)
  description: string;
  rawDescription: string;
  amount: number;   // signed, debits negative, credits positive (USD)
  balance: number;  // running balance after this txn
  type: TxnType;
  merchant: string; // normalized merchant name
}

export interface StatementPeriod {
  start: string; // ISO
  end: string;   // ISO
  accountId?: string;
}

export interface ParsedStatement {
  period: StatementPeriod;
  beginningBalance: number;
  endingBalance: number;
  transactions: ParsedTransaction[];
}

export interface StoredTransaction extends ParsedTransaction {
  id: string;            // stable hash
  category: Category;
  categorySource: "auto" | "override";
  statementId: string;
}
