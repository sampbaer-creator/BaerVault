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

export const kinds = [
  "Expense",
  "Income",
  "Budget",
  "Category",
  ...types,
] as const;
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
  operation: z.enum(["move", "complete", "archive", "restore"]).optional(),
  targetId: z.string().uuid().optional(),
  targetVersion: z.number().int().positive().optional(),
});
export const draftSchema = fields.superRefine((v, ctx) => {
  if (
    v.operation &&
    (!v.targetId || !v.targetVersion || !types.some((t) => t === v.kind))
  )
    ctx.addIssue({
      code: "custom",
      message: "Select an existing planner entry",
      path: ["targetId"],
    });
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
  if (["Expense", "Budget", "Category"].includes(v.kind) && !v.category)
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
  const exact = [...names]
    .sort((a, b) => b.length - a.length)
    .find((n) => s.toLowerCase().includes(n.toLowerCase()));
  if (exact) return exact;
  const options = [
    [
      /costco|smith.s|walmart|grocery|groceries|supermarket|aldi/i,
      /grocer/i,
      "Groceries",
    ],
    [
      /restaurant|dining|coffee|cafe|chick-fil-a|pizza|lunch|dinner/i,
      /din|restaurant|food out/i,
      "Dining",
    ],
    [/\bgas\b|fuel|shell|chevron/i, /gas|fuel|transport/i, "Gas & transport"],
    [/rent|mortgage/i, /housing|rent/i, "Housing"],
  ] as const;
  const option = options.find(([pattern]) => pattern.test(s));
  return option ? names.find((n) => option[1].test(n)) || option[2] : "";
}
const questionStart =
  /^(?:how|what|why|can you tell|show me|analyze|review|which|list|do i have)\b/i;
export function isBudgetQuestion(message: string) {
  return (
    questionStart.test(message.trim()) ||
    (/\?$/.test(message.trim()) &&
      !/^(?:can|could|would) you (?:add|log|create|set|record|buy|remind)\b/i.test(
        message.trim(),
      ))
  );
}
const monthNames = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
export function budgetQuestionDay(message: string, day: string) {
  const d = dateOf(day);
  const iso = message.match(/\b\d{4}-\d{2}-\d{2}\b/);
  if (iso && validDate(iso[0])) return iso[0];
  if (/\blast month\b/i.test(message) || /\bnext month\b/i.test(message)) {
    d.setDate(1);
    d.setMonth(d.getMonth() + (/\blast month\b/i.test(message) ? -1 : 1));
  } else {
    const named = message.match(
      new RegExp(
        "\\b(?:in|for) (" + monthNames.join("|") + ")\\b(?: (\\d{4}))?",
        "i",
      ),
    );
    if (!named) return day;
    d.setDate(1);
    d.setMonth(monthNames.indexOf(named[1].toLowerCase()));
    if (named[2]) d.setFullYear(Number(named[2]));
  }
  const result =
    d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-01";
  return validDate(result) ? result : day;
}
const dateWords =
  /\b(?:on\s+)?(?:today|tomorrow|yesterday|next month|last month|this month|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi;
function entryDate(s: string, day: string) {
  const explicit = s.match(/\b\d{4}-\d{2}-\d{2}\b/);
  if (explicit)
    return {
      day: explicit[0],
      text: s
        .replace(explicit[0], "")
        .replace(/\bon\s*$/i, "")
        .trim(),
    };
  let result = budgetQuestionDay(s, day);
  if (/\byesterday\b/i.test(s)) result = shift(day, -1);
  else if (/\bnext week\b/i.test(s)) result = shift(day, 7);
  else if (result === day) result = parseLine(s, day).day;
  return {
    day: result,
    text: s.replace(dateWords, "").replace(/\s+/g, " ").trim(),
  };
}
const askAmount = "What is the exact dollar amount?";
const askCategory = "Which category should I use?";
const noRows = (message: string): AssistantReply => ({ message, rows: [] });
export function effectiveMessage(
  message: string,
  history: AssistantRequest["history"] = [],
) {
  const last = history.at(-1),
    prior = history.at(-2);
  if (last?.role === "assistant" && prior?.role === "user") {
    if (
      last.text === askAmount &&
      /^\$?\s*\d[\d,]*(?:\.\d{1,2})?(?: dollars?)?$/i.test(message.trim())
    )
      return prior.text + " $" + message.replace(/^\$\s*/, "");
    if (
      last.text === askCategory &&
      /^[\p{L}\d &'-]{1,80}$/u.test(message.trim())
    )
      return /\bcategory\b/i.test(prior.text) &&
        /^(?:add|create|make|new)/i.test(prior.text) &&
        !/expense|purchase|spent|log/i.test(prior.text)
        ? "create category called " + message
        : prior.text + " in category " + message;
  }
  return message;
}
function answerBudget(
  message: string,
  summary: Summary | null,
): AssistantReply {
  if (!summary)
    return noRows(
      "Enable budget totals to answer questions about your actual ledger.",
    );
  const prefix = summary.month + ": ";
  const category = [...summary.categories]
    .sort((a, b) => b.name.length - a.name.length)
    .find((c) => message.toLowerCase().includes(c.name.toLowerCase()));
  if (category)
    return noRows(
      category.name +
        " has " +
        formatMoney(category.remaining) +
        " remaining (" +
        formatMoney(category.spent) +
        " spent of " +
        formatMoney(category.planned) +
        " planned) in " +
        summary.month +
        ".",
    );
  if (
    /categories|category list/i.test(message) &&
    !/most|top|biggest|over/i.test(message)
  )
    return noRows(
      prefix +
        (summary.categories
          .map((c) => c.name + " (" + formatMoney(c.remaining) + " left)")
          .join("; ") || "No categories yet."),
    );
  if (/overspent|over budget/i.test(message))
    return noRows(
      prefix +
        (summary.categories
          .filter((c) => c.remaining < 0)
          .map(
            (c) => c.name + " is " + formatMoney(-c.remaining) + " over budget",
          )
          .join("; ") || "No categories are over budget."),
    );
  if (/most|top|biggest/i.test(message)) {
    const top = [...summary.categories].sort((a, b) => b.spent - a.spent)[0];
    return noRows(
      prefix +
        (top && top.spent > 0
          ? top.name +
            " has the highest recorded spending: " +
            formatMoney(top.spent) +
            "."
          : "No spending recorded."),
    );
  }
  if (/cash flow|income minus|income after|net income/i.test(message))
    return noRows(
      prefix +
        formatMoney(summary.income - summary.spent) +
        " recorded income minus spending.",
    );
  return noRows(
    prefix +
      formatMoney(summary.spent) +
      " recorded spending, " +
      formatMoney(summary.income) +
      " income, " +
      formatMoney(summary.planned) +
      " planned, and " +
      formatMoney(summary.remaining) +
      " remaining in the plan.",
  );
}
function namedCategory(s: string) {
  return s
    .replace(
      /^(?:add|create|make|new)\s+(?:a\s+)?(?:new\s+)?(?:budget\s+)?category\s*(?:called|named|for|:)?\s*/i,
      "",
    )
    .replace(/^(?:add|create|make|new)\s+(?:a\s+)?(?:new\s+)?/i, "")
    .replace(/\s+(?:budget )?category\s*$/i, "")
    .replace(/^["']|["']$/g, "")
    .trim();
}
// Explicit commands only. Every operation is presented for confirmation before a write.
export function localReply(
  message: string,
  day: string,
  summary: Summary | null,
  history: AssistantRequest["history"] = [],
): AssistantReply {
  const input = effectiveMessage(message, history)
    .trim()
    .replace(/^(?:please\s+|(?:can|could|would) you\s+)/i, "")
    .replace(/[?!.]+$/, "");
  if (
    isBudgetQuestion(message) &&
    input === message.replace(/[?!.]+$/, "").trim()
  ) {
    return /budget|spend|spent|remain|left|income|balance|summary|save|categor|grocer|cash flow|overspent/i.test(
      message,
    ) ||
      summary?.categories.some(
        (c) =>
          message.toLowerCase().includes(c.name.toLowerCase()) ||
          (c.name.toLowerCase() === "groceries" &&
            /\bgrocer(?:y|ies)\b/i.test(message)),
      )
      ? answerBudget(message, summary)
      : noRows(
          "I can answer questions about your budget, spending, income and categories, and add entries to your planner.",
        );
  }
  if (
    /^(?:delete|remove|undo|edit|change|move|refund|transfer|cancel)\b/i.test(
      input,
    )
  )
    return noRows(
      "Use the existing budget or planner screen to edit, move or remove saved entries. Here I can add purchases, categories, income and planner items, or set a category budget.",
    );
  const names = summary?.categories.map((c) => c.name) || [];
  const rows: Draft[] = [];
  const segments = input
    .split(
      /\n|;|,\s+(?=(?:add|buy|remind|spent|record|log|note|schedule|set|create|plan|received)\b)|\band (?:then )?(?=(?:add|buy|remind|spent|record|got paid|log|note|schedule|set|create|received|plan)\b)/i,
    )
    .map((x) => x.trim())
    .filter(Boolean);
  for (const segment of segments) {
    const dated = entryDate(segment, day),
      s = dated.text;
    if (!validDate(dated.day)) return noRows("Please enter a valid date.");
    const base = dated.day;
    const grocery = s.match(
      /^(?:buy|grocery(?: list)?\s*:|add\s+)(.+?)(?:\s+to (?:my |the |our )?(?:groceries|grocery list))?$/i,
    );
    if (
      grocery &&
      (/^(?:buy|grocery)\b/i.test(s) ||
        /\bto (?:my |the |our )?(?:groceries|grocery list)$/i.test(s))
    ) {
      for (const title of grocery[1]
        .split(/,\s*|\s+and\s+/i)
        .map((x) => x.trim())
        .filter(Boolean))
        rows.push({ ...newDraft("Grocery", base), title: title.slice(0, 160) });
      continue;
    }
    const planner = s.match(
      /^(?:add\s+(?:a\s+)?|create\s+(?:a\s+)?)?(task|event|habit|workout|work|note|meal|vision|care|supplement)\b\s*:?\s*(?:to\s+)?(.*)$/i,
    );
    const reminder = s.match(/^(?:remind me to|remind me|schedule)\s+(.+)/i);
    if (
      planner ||
      reminder ||
      /^plan (?:dinner|lunch|breakfast|meal)\b/i.test(s)
    ) {
      const kind = (
        planner
          ? types.find((t) => t.toLowerCase() === planner[1].toLowerCase())
          : reminder
            ? "Task"
            : "Meal"
      )!;
      let body = planner
        ? planner[2]
        : reminder
          ? reminder[1]
          : s.replace(/^plan\s+/i, "");
      let detail = "",
        cadence = newDraft(kind, base).cadence;
      if (/\b(?:every weekday|weekdays)\b/i.test(body)) cadence = "Weekdays";
      else if (/\b(?:every day|daily)\b/i.test(body)) cadence = "Daily";
      else if (/\b(?:weekly|every week)\b/i.test(body)) cadence = "Weekly";
      body = body
        .replace(
          /\b(?:every weekday|weekdays|every day|daily|weekly|every week)\b/gi,
          "",
        )
        .trim();
      if (kind === "Meal" && /\s+with\s+/i.test(body)) {
        const parts = body.split(/\s+with\s+/i);
        body = parts.shift()!;
        detail = parts.join(" with ");
      }
      if (!body) return noRows("What should I call this entry?");
      const parsed = parseLine(kind + " " + body, base);
      rows.push({
        ...newDraft(kind, base),
        title: parsed.title.slice(0, 160),
        clock: parsed.clock,
        detail,
        cadence,
      });
      continue;
    }
    const explicitCategory =
      /^(?:add|create|make|new)\b.*\bcategory\b/i.test(s) &&
      !/\b(?:expense|purchase|spent|log)\b/i.test(s);
    const plan =
      /^(?:budget|allocate|set\b|make\b)/i.test(s) && !explicitCategory;
    const incoming =
      /\b(?:income|paycheck|paid me|got paid|earned|received|deposit)\b/i.test(
        s,
      );
    const expense =
      /\b(?:spent|purchase|expense|paid|bought|record|log)\b/i.test(s) ||
      /^add\s+\$?\d/i.test(s);
    if (explicitCategory || plan || incoming || expense) {
      const numericText = s.replace(
        /\b(?:\d{1,2}:\d{2}\s*(?:am|pm)?|\d{1,2}\s*(?:am|pm))\b/gi,
        "",
      );
      // Explicit currency wins over quantities and times. Never guess which of two
      // unmarked numbers is the dollar amount, or split a malformed decimal.
      const marked = [
        ...numericText.matchAll(
          /\$\s*[-+]?\d[\d,.]*|[-+]?\d[\d,.]*\s+dollars?\b/gi,
        ),
      ];
      const bare = explicitCategory
        ? []
        : [...numericText.matchAll(/(?<![\w.])[-+]?\d[\d,.]*(?![\w.])/g)];
      const candidates = marked.length ? marked : bare;
      if (candidates.length > 1)
        return noRows(
          "Please specify one purchase or budget amount per entry. Use a dollar sign for the amount.",
        );
      const cash = candidates[0];
      if (numericText.includes("$") && !marked.length) return noRows(askAmount);
      const rawAmount =
        cash?.[0].replace(/[$\s]|dollars?/gi, "").replace(/,$/, "") || "";
      if (cash && !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(rawAmount))
        return noRows(
          "Please enter a valid nonnegative amount with up to two decimal places.",
        );
      const amount = cash ? Number(rawAmount.replace(/,/g, "")) : 0;
      if (!cash && !explicitCategory) return noRows(askAmount);
      if (
        cash &&
        (!Number.isFinite(amount) ||
          amount > 999999999 ||
          /-\s*\$\s*\d/.test(s))
      )
        return noRows(
          "Please enter a valid nonnegative amount with up to two decimal places.",
        );
      const kind = explicitCategory
        ? cash
          ? "Budget"
          : "Category"
        : plan
          ? "Budget"
          : incoming
            ? "Income"
            : "Expense";
      if ((kind === "Expense" || kind === "Income") && amount <= 0)
        return noRows("Please enter a positive dollar amount.");
      const rest = cash
        ? s
            .replace(cash[0], "")
            .replace(/\b(?:dollars?|per month|a month|monthly)\b/gi, "")
            .replace(/\s+/g, " ")
            .trim()
        : s;
      let category = "";
      const specified = rest.match(
        /\s+(?:in|under|to)\s+(?:the\s+)?(?:category\s+)?([^,]+?)(?:\s+category)?$/i,
      );
      if (explicitCategory)
        category = namedCategory(
          rest
            .replace(/\s+with\s*(?:a\s*)?(?:budget(?: of)?)?\s*$/i, "")
            .replace(/\s+(?:at|for|with|of)\s*$/i, ""),
        );
      else if (plan)
        category = rest
          .replace(/^(?:budget|allocate|set|make)\s*/i, "")
          .replace(/^(?:for|to)\s+/i, "")
          .replace(/\s+(?:budget|category|to|at|for)\s*$/i, "")
          .trim();
      else if (!incoming)
        category = specified?.[1].trim() || guessCategory(rest, names);
      category =
        names.find((n) => n.toLowerCase() === category.toLowerCase()) ||
        category;
      if (kind !== "Income" && !category) return noRows(askCategory);
      const title =
        kind === "Budget" || kind === "Category"
          ? category
          : rest
              .replace(
                /^(?:i\s+)?(?:add\s+(?:a\s+)?|record\s+|log\s+)?(?:spent|paid|bought|got paid|received|earned|income|expense|purchase|paycheck)?\s*/i,
                "",
              )
              .replace(/^(?:at|from|for)\s+/i, "")
              .replace(
                /\s+(?:in|under|to)\s+(?:the\s+)?(?:category\s+)?[^,]+$/i,
                "",
              )
              .trim() || kind;
      rows.push({
        ...newDraft(kind, base),
        title: title.slice(0, 160),
        category: category.slice(0, 80),
        amount,
      });
      continue;
    }
    return noRows(
      "Try “spent $42 at Costco”, “add a travel category”, “budget $600 for groceries”, “add milk to groceries”, or “remind me to call tomorrow”.",
    );
  }
  if (rows.length > 12)
    return noRows("Please add at most 12 entries at a time.");
  return rows.length
    ? {
        message: "I prepared these entries. Review each field before saving.",
        rows,
      }
    : noRows("What would you like to add?");
}
