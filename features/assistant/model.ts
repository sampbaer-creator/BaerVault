import { z } from "zod";
import {
  types,
  parseLine,
  type Entry,
  shift,
  dateOf,
} from "@/features/planner/model";
import { isValidDate } from "@/lib/helpers/validation";
import {
  categoryActual,
  totalIncome,
  totalPlanned,
  totalSpending,
  type BudgetMonth,
} from "@/lib/demo/finance";

export const kinds = ["Expense", "Income", "Budget", ...types] as const;
export type ActionKind = (typeof kinds)[number];
export const cadences = ["Once", "Daily", "Weekdays", "Weekly"] as const;
export const validDate = (d: string) =>
  isValidDate(d) && d >= "2000-01-01" && d <= "2200-12-31";
const fields = z.object({
  kind: z.enum(kinds),
  title: z.string().trim().min(1).max(160),
  day: z.string(),
  category: z.string().trim().max(80),
  amount: z.number().finite().min(0).max(999999999),
  detail: z.string().max(8000),
  clock: z.string().regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/),
  cadence: z.enum(cadences),
});
export const draftSchema = fields.superRefine((v, ctx) => {
  if (!validDate(v.day))
    ctx.addIssue({
      code: "custom",
      message: "Choose a valid date",
      path: ["day"],
    });
  if (["Expense", "Income"].includes(v.kind) && v.amount <= 0)
    ctx.addIssue({
      code: "custom",
      message: "Enter a positive amount",
      path: ["amount"],
    });
  if (Math.abs(v.amount * 100 - Math.round(v.amount * 100)) > 0.0001)
    ctx.addIssue({
      code: "custom",
      message: "Use at most two decimal places",
      path: ["amount"],
    });
  if (["Expense", "Budget"].includes(v.kind) && !v.category)
    ctx.addIssue({
      code: "custom",
      message: "Choose a category",
      path: ["category"],
    });
});
export type Draft = z.infer<typeof draftSchema>;
export const confirmationSchema = z.object({
  batch: z.string().uuid(),
  rows: z.array(draftSchema).min(1).max(12),
});
export const assistantReplySchema = z.object({
  message: z.string().min(1).max(3000),
  rows: z.array(fields).max(12),
});
export type AssistantReply = z.infer<typeof assistantReplySchema>;
export const messageSchema = z.object({
  message: z.string().trim().min(1).max(1600),
  day: z.string().refine(validDate),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().max(3000),
      }),
    )
    .max(6),
  shareBudget: z.boolean(),
});
export type AssistantRequest = z.infer<typeof messageSchema>;
export function newDraft(kind: ActionKind, day: string): Draft {
  return {
    kind,
    day,
    title: "",
    category: "",
    amount: 0,
    detail: "",
    clock: "",
    cadence: ["Habit", "Care", "Supplement"].includes(kind) ? "Daily" : "Once",
  };
}
export function toPlanner(row: Draft, id: string): Entry | null {
  const kind = types.find((t) => t === row.kind);
  return kind
    ? {
        id,
        kind,
        title: row.title,
        day: row.day,
        detail: row.detail,
        clock: row.clock,
        cadence: row.cadence,
        checks: [],
        version: 1,
      }
    : null;
}
export const monthKey = (day: string) =>
  day.slice(0, 4) + "-" + Number(day.slice(5, 7));
export const summarize = (b: BudgetMonth) => ({
  month: b.month,
  planned: totalPlanned(b),
  spent: totalSpending(b),
  income: totalIncome(b),
  remaining: totalPlanned(b) - totalSpending(b),
  categories: b.categories.map((c) => ({
    name: c.name,
    planned: c.plannedAmount,
    spent: categoryActual(c),
    remaining: c.plannedAmount - categoryActual(c),
  })),
});
export type Summary = ReturnType<typeof summarize>;
export const formatMoney = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    n,
  );
function guessCategory(s: string, names: string[]) {
  const exact = names.find((n) => s.toLowerCase().includes(n.toLowerCase()));
  if (exact) return exact;
  const guessed =
    /costco|smith.s|walmart|grocery|groceries|supermarket|aldi/i.test(s)
      ? "Groceries"
      : /restaurant|dining|coffee|cafe|chick-fil-a|pizza/i.test(s)
        ? "Dining"
        : /gas|fuel|shell|chevron/i.test(s)
          ? "Gas & transport"
          : /rent|mortgage/i.test(s)
            ? "Housing"
            : "";
  return (
    names.find((n) => n.toLowerCase() === guessed.toLowerCase()) || guessed
  );
}
// Local demo/fallback handles explicit, bounded instructions only. No writes happen here.
export function localReply(
  message: string,
  day: string,
  summary: Summary | null,
): AssistantReply {
  const names = summary?.categories.map((c) => c.name) || [];
  const rows: Draft[] = [];
  const segments = message
    .split(
      /\n|;|,\s+(?=[a-z])|\band (?:then )?(?=(?:add|buy|remind|spent|record|got paid|log|note|schedule|set|plan)\b)/i,
    )
    .map((t) => t.trim())
    .filter(Boolean);
  for (const segment of segments) {
    if (
      /\?|^(?:how|what|why|can you tell|show me|analyze|review)\b/i.test(
        segment,
      )
    )
      continue;
    const dateMatch = segment.match(/\b\d{4}-\d{2}-\d{2}\b/);
    const clean = segment.replace(/\b\d{4}-\d{2}-\d{2}\b/, "").trim();
    let activeDay =
      dateMatch && validDate(dateMatch[0])
        ? dateMatch[0]
        : parseLine(clean, day).day;
    if (/\byesterday\b/i.test(clean)) activeDay = shift(day, -1);
    const nextMonth = /\bnext month\b/i.test(clean);
    if (nextMonth) {
      const d = dateOf(day);
      d.setDate(1);
      d.setMonth(d.getMonth() + 1);
      activeDay =
        d.getFullYear() +
        "-" +
        String(d.getMonth() + 1).padStart(2, "0") +
        "-01";
    }
    const cash = clean.match(/(?:\$\s*)?(\d[\d,]*(?:\.\d{1,2})?)(?![\d.])/);
    const amount = cash ? Number(cash[1].replaceAll(",", "")) : 0;
    const plan = /\b(?:budget|allocate|set .* to)\b/i.test(clean);
    const incoming =
      /\b(?:income|paycheck|paid me|got paid|earned|received|deposit)\b/i.test(
        clean,
      );
    const expense =
      (/\b(?:spent|purchase|expense|paid|costs?|record|log)\b/i.test(clean) ||
        (/\badd\b/i.test(clean) && /\$|\bdollars?\b/i.test(clean))) &&
      !incoming;
    if (cash && amount >= 0 && (plan || incoming || expense)) {
      const kind = plan ? "Budget" : incoming ? "Income" : "Expense";
      const category = kind === "Income" ? "" : guessCategory(clean, names);
      const title =
        kind === "Budget"
          ? category || "Budget"
          : clean
              .replace(cash[0], "")
              .replace(
                /^(?:i\s+)?(?:spent|paid|record|log|add|got paid|received|earned|income|expense|purchase)\s*(?:at |for |from )?/i,
                "",
              )
              .replace(/\s+(?:today|tomorrow|yesterday|next month)\b/gi, "")
              .replace(/^\s*(?:at|from|for)\s+/i, "")
              .trim() || kind;
      rows.push({
        ...newDraft(kind, activeDay),
        title: title.slice(0, 160),
        amount,
        category,
      });
    } else if (
      /^(?:buy|grocery|habit|workout|work|event|task|note|meal|vision|care|supplement|remind|schedule|add|plan)\b/i.test(
        clean,
      ) ||
      segments.length > 1 ||
      /\b(today|tomorrow|at \d|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(
        clean,
      )
    ) {
      const parsed = parseLine(
        clean.replace(/^(?:remind me to|schedule|add)\s+/i, ""),
        activeDay,
      );
      rows.push({
        ...newDraft(parsed.kind, activeDay),
        ...parsed,
        day: activeDay,
      });
    }
  }
  if (rows.length)
    return {
      message: "I prepared these entries. Review each field before saving.",
      rows: rows.slice(0, 12),
    };
  if (summary) {
    const category = summary.categories.find((c) =>
      message.toLowerCase().includes(c.name.toLowerCase()),
    );
    if (category)
      return {
        message:
          category.name +
          " has " +
          formatMoney(category.remaining) +
          " remaining (" +
          formatMoney(category.spent) +
          " spent of " +
          formatMoney(category.planned) +
          " planned).",
        rows: [],
      };
    if (
      /budget|spend|spent|remain|left|income|balance|summary|save/i.test(
        message,
      )
    )
      return {
        message:
          summary.month +
          ": " +
          formatMoney(summary.spent) +
          " recorded spending, " +
          formatMoney(summary.income) +
          " income, and " +
          formatMoney(summary.remaining) +
          " remaining in the plan.",
        rows: [],
      };
  }
  return {
    message:
      "Try “spent $42 at Costco”, “received $500 from payroll”, “budget $600 for groceries”, or “buy milk”. You can also use Quick Add.",
    rows: [],
  };
}

export function budgetQuestionDay(message: string, day: string) {
  const d = dateOf(day);
  if (/\blast month\b/i.test(message)) {
    d.setDate(1);
    d.setMonth(d.getMonth() - 1);
  } else if (/\bnext month\b/i.test(message)) {
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
  } else return day;
  return (
    d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-01"
  );
}
