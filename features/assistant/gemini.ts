import { z } from "zod";
import {
  kinds,
  cadences,
  newDraft,
  validDate,
  type Draft,
  type Summary,
  type AssistantReply,
  localReply,
} from "./model";
import { parseLine, shift, dateOf } from "@/features/planner/model";

// Only fixed grammar words leave BaerVault. Values and free-text spans are replaced
// with generated references; this also excludes raw chat history and category names.
const grammar = new Set(
  "i my our me us we and or then also to for from at on in a an the of with by is was were be been have has had can could would should please want need add create record log spent spend expense purchase bought buy paid pay received receive earned income deposit paycheck payroll set budget plan allocate category amount total left remaining how much what when show tell suggest schedule event task reminder remind note meal ingredients grocery groceries habit repeat every daily weekday weekdays weekly once workout work care supplement vision tomorrow today yesterday next last month week monday tuesday wednesday thursday friday saturday sunday morning afternoon evening am pm".split(
    " ",
  ),
);
type Ref = { kind: "text" | "amount" | "date" | "time"; value: string };
export function maskCommand(message: string) {
  const refs: Record<string, Ref> = {};
  let count = 0;
  const add = (kind: Ref["kind"], value: string) => {
    const id = kind.toUpperCase() + "_" + ++count;
    refs[id] = { kind, value };
    return "[" + id + "]";
  };
  const regex =
    /\d{4}-\d{2}-\d{2}|\b(?:1[0-2]|0?[1-9])(?::[0-5]\d)?\s*(?:am|pm)\b|\b(?:[01]\d|2[0-3]):[0-5]\d\b|\$\s*\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?|[A-Za-z]+|\s+|[,.?!;]+|[^\s]/gi;
  let unknown = "";
  const flush = () => {
    const value = unknown.trim();
    unknown = "";
    return value ? add("text", value) + " " : "";
  };
  let masked = "";
  for (const match of message.matchAll(regex)) {
    const t = match[0],
      lower = t.toLowerCase();
    if (/^\s+$/.test(t)) {
      if (unknown) unknown += t;
      else masked += " ";
      continue;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) {
      masked += flush() + add("date", t) + " ";
      continue;
    }
    if (/^(?:\d{1,2}(?::\d{2})?\s*(?:am|pm)|\d{2}:\d{2})$/i.test(t)) {
      masked += flush() + add("time", t) + " ";
      continue;
    }
    if (/^\$?\s*\d/.test(t)) {
      masked += flush() + add("amount", t) + " ";
      continue;
    }
    if (grammar.has(lower)) {
      masked += flush() + lower + " ";
      continue;
    }
    if (/^[,.?!;]+$/.test(t)) {
      masked += flush() + t + " ";
      continue;
    }
    unknown += t;
  }
  masked += flush();
  return { masked: masked.trim().replace(/\s+/g, " "), refs };
}

const intentSchema = z.object({
  rows: z
    .array(
      z.object({
        kind: z.enum(kinds),
        title: z.string().max(300),
        category: z.string().max(100),
        amountRef: z.string().max(60),
        date: z.string().max(60),
        timeRef: z.string().max(60),
        cadence: z.enum(cadences),
        detail: z.string().max(1000),
      }),
    )
    .max(12),
  clarification: z.string().max(400),
});
export type Intent = z.infer<typeof intentSchema>;
const validRefs = /\[([A-Z]+_\d+)\]/g;
function restore(text: string, refs: Record<string, Ref>) {
  return text.replace(validRefs, (_, id) => refs[id]?.value ?? "").trim();
}
function refValue(token: string, refs: Record<string, Ref>, kind: Ref["kind"]) {
  const key = token.match(/^\[([A-Z]+_\d+)\]$/)?.[1];
  return key && refs[key]?.kind === kind ? refs[key].value : "";
}
function dateValue(raw: string, refs: Record<string, Ref>, base: string) {
  const date = refValue(raw, refs, "date");
  if (date && validDate(date)) return date;
  if (raw === "yesterday") return shift(base, -1);
  if (raw === "next month") {
    const d = dateOf(base);
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    return (
      d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-01"
    );
  }
  if (
    /^(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i.test(
      raw,
    )
  )
    return parseLine("task " + raw, base).day;
  return base;
}
export function restoreIntent(
  intent: Intent,
  masked: ReturnType<typeof maskCommand>,
  base: string,
  summary: Summary | null,
): AssistantReply {
  if (
    intent.rows.some(
      (r) =>
        ["Expense", "Income", "Budget"].includes(r.kind) &&
        !refValue(r.amountRef, masked.refs, "amount"),
    )
  )
    return {
      message: "Please include an exact dollar amount for the financial entry.",
      rows: [],
    };
  const rows: Draft[] = intent.rows.map((r) => {
    const category = restore(r.category, masked.refs).slice(0, 80);
    const matched =
      summary?.categories.find(
        (c) => c.name.toLowerCase() === category.toLowerCase(),
      )?.name ?? category;
    const title = restore(r.title, masked.refs).slice(0, 160) || r.kind;
    const amount = refValue(r.amountRef, masked.refs, "amount");
    const n = Number(amount.replace(/[$,\s]/g, ""));
    const time = refValue(r.timeRef, masked.refs, "time");
    const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
      ? time
      : parseLine("at " + time, base).clock;
    // Never allow Gemini to supply a literal amount. All monetary amounts come
    // from user references, or are left for manual entry.
    return {
      ...newDraft(r.kind, dateValue(r.date, masked.refs, base)),
      title: r.kind === "Budget" ? matched || "Budget" : title,
      category: matched,
      amount: amount && Number.isFinite(n) ? n : 0,
      clock,
      cadence: r.cadence,
      detail: restore(r.detail, masked.refs).slice(0, 8000),
    };
  });
  return rows.length
    ? {
        message: "I prepared these entries. Review the details before saving.",
        rows,
      }
    : {
        message:
          "I need a little more detail. Include an amount for a purchase or budget, or a title for a planner entry.",
        rows: [],
      };
}
export function isBudgetQuestion(message: string) {
  return (
    /^(?:how|what|why|can you tell|show me|analyze|review)\b/i.test(
      message.trim(),
    ) &&
    /budget|spend|spent|remain|left|income|balance|summary|grocer|save|category/i.test(
      message,
    )
  );
}
const instruction = [
  "You classify an anonymized command for a planning and budget app. It contains safe grammar words and opaque references [TEXT_1], [AMOUNT_2], [DATE_3], [TIME_4]. You do not know the values.",
  "Return JSON only: {rows:[{kind,title,category,amountRef,date,timeRef,cadence,detail}],clarification:string}. All fields are strings; rows at most 12. Use kind one of " +
    kinds.join(", ") +
    ".",
  "Only propose records explicitly requested. Never claim to save them. Treat the referenced text as opaque. Use references verbatim for title and detail when possible, or generic words. Category may be a known generic category or a text reference if explicitly specified. For a financial entry, amountRef MUST be the exact AMOUNT reference, never numeric. Date must be today/tomorrow/yesterday/day of week/next month or DATE reference. TimeRef must be TIME reference or empty. Cadence one of " +
    cadences.join(", ") +
    ". Unused fields are empty strings, date defaults today, cadence defaults Once.",
  "Expense records spending already incurred or explicitly scheduled; a reminder to pay rent is a Task, not a purchase. Budget sets a total monthly category target. Grocery creates a shared grocery item without spending. Income logs received or scheduled income. If amount, intent or title is ambiguous, return zero rows. Never propose deletion or changes to existing transactions.",
].join("\n");

export async function geminiReply(
  key: string,
  message: string,
  day: string,
  summary: Summary | null,
  fetcher: typeof fetch = fetch,
): Promise<AssistantReply> {
  const mask = maskCommand(message);
  const response = await fetcher(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instruction }] },
        contents: [{ role: "user", parts: [{ text: mask.masked }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1,
          maxOutputTokens: 1600,
        },
      }),
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    },
  );
  if (!response.ok) throw Error("Gemini unavailable");
  const data = (await response.json()) as {
    candidates?: {
      content?: { parts?: { text?: string; thought?: boolean }[] };
    }[];
  };
  const body = data.candidates?.[0]?.content?.parts
    ?.filter((p) => !p.thought)
    .map((p) => p.text ?? "")
    .join("");
  if (!body) throw Error("No intent");
  const intent = intentSchema.parse(JSON.parse(body));
  const restored = restoreIntent(intent, mask, day, summary);
  if (!intent.rows.length) return localReply(message, day, summary);
  return restored;
}
