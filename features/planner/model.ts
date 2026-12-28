import { z } from "zod";

export const types = [
  "Task",
  "Event",
  "Work",
  "Habit",
  "Care",
  "Supplement",
  "Workout",
  "Meal",
  "Grocery",
  "Note",
  "Vision",
] as const;
export const routines = ["Habit", "Care", "Supplement", "Workout"] as const;
export type Kind = (typeof types)[number];
export const plannerMetaSchema = z.object({
  priority: z.enum(["Low", "Normal", "High"]).optional(),
  endTime: z
    .string()
    .regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  repeatUntil: z.string().date().optional(),
  skips: z.array(z.string().date()).max(1000).optional(),
  checklist: z
    .array(z.object({ title: z.string().max(160), done: z.boolean() }))
    .max(40)
    .optional(),
  quantity: z.string().max(80).optional(),
  target: z.string().max(80).optional(),
  mealSlot: z.enum(["Breakfast", "Lunch", "Dinner", "Snack"]).optional(),
  pinned: z.boolean().optional(),
  archived: z.boolean().optional(),
  reminder: z.boolean().optional(),
  label: z.string().max(80).optional(),
  boardOrder: z.number().finite().min(-1e9).max(1e9).optional(),
  tone: z.enum(["sun", "forest", "slate", "paper"]).optional(),
  measure: z
    .object({
      goal: z.number().finite().positive().max(100000),
      unit: z.string().trim().min(1).max(30),
    })
    .optional(),
  readings: z
    .record(z.string().date(), z.number().finite().min(0).max(100000))
    .refine((v) => Object.keys(v).length <= 366)
    .optional(),
});
export type PlannerMeta = z.infer<typeof plannerMetaSchema>;
export const entrySchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(160),
  kind: z.enum(types),
  detail: z.string().max(8000),
  day: z.string().date(),
  clock: z.string().regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/),
  cadence: z.enum(["Once", "Daily", "Weekdays", "Weekly"]),
  checks: z.array(z.string().date()),
  version: z.number().int().nonnegative(),
  metadata: plannerMetaSchema.optional(),
});
export type Entry = z.infer<typeof entrySchema>;
export function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function dateOf(day: string) {
  return new Date(day + "T12:00:00");
}
export function shift(day: string, offset: number) {
  const d = dateOf(day);
  d.setDate(d.getDate() + offset);
  return dateKey(d);
}
export function occurs(item: Entry, day: string) {
  if (
    item.metadata?.archived ||
    day < item.day ||
    (item.metadata?.repeatUntil && day > item.metadata.repeatUntil) ||
    item.metadata?.skips?.includes(day)
  )
    return false;
  const weekday = dateOf(day).getDay();
  switch (item.cadence) {
    case "Daily":
      return true;
    case "Weekdays":
      return weekday > 0 && weekday < 6;
    case "Weekly":
      return weekday === dateOf(item.day).getDay();
    default:
      return item.day === day;
  }
}
export function blank(kind: Kind, day: string): Entry {
  return {
    kind,
    day,
    title: "",
    detail: "",
    clock: "",
    id: crypto.randomUUID(),
    version: 0,
    checks: [],
    cadence:
      kind === "Habit" || kind === "Care" || kind === "Supplement"
        ? "Daily"
        : "Once",
  };
}
// Only logged dates can be reevaluated against a numeric goal. Keep older
// completion checks without a retained reading (including pre-numeric history).
export function reconcileReadingChecks(item: Entry): Entry {
  const goal = item.metadata?.measure?.goal;
  const readings = item.metadata?.readings;
  if (!goal || !readings) return item;

  const checks = new Set(item.checks);
  for (const [day, value] of Object.entries(readings)) {
    if (value >= goal) checks.add(day);
    else checks.delete(day);
  }
  return { ...item, checks: [...checks] };
}
export function recordReading(item: Entry, day: string, value: number): Entry {
  const goal = item.metadata?.measure?.goal;
  if (
    !goal ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 100000 ||
    !occurs(item, day)
  )
    return item;
  const readings = {
    ...item.metadata?.readings,
    [day]: Math.round(value * 100) / 100,
  };
  const trimmed = Object.fromEntries(
    Object.entries(readings)
      .filter(([key]) => key !== day)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 365)
      .concat([[day, readings[day]]]),
  );
  return {
    ...item,
    metadata: { ...item.metadata, readings: trimmed },
    checks:
      trimmed[day] >= goal
        ? [...new Set([...item.checks, day])]
        : item.checks.filter((d) => d !== day),
  };
}
export function toggle(item: Entry, day: string) {
  if (item.metadata?.measure)
    return recordReading(
      item,
      day,
      item.checks.includes(day) ? 0 : item.metadata.measure.goal,
    );
  return {
    ...item,
    checks: item.checks.includes(day)
      ? item.checks.filter((d) => d !== day)
      : [...item.checks, day],
  };
}
export function timeLabel(time: string) {
  if (!time) return "Anytime";
  const h = Number(time.slice(0, 2));
  return (h % 12 || 12) + time.slice(2) + (h < 12 ? " am" : " pm");
}
export const demoDay = "2026-08-20";
export function sampleItems(): Entry[] {
  const entries: [Kind, string, string?, string?, number?, boolean?][] = [
    ["Event", "Morning walk", "07:30", "Along the river", 0, true],
    ["Work", "Design review", "09:00", "Bring the new sketches", 0, true],
    ["Task", "Pick up groceries", "12:30"],
    ["Work", "Finish project brief", "15:00"],
    ["Workout", "Evening run", "17:30", "4 × 400 m with recovery"],
    ["Meal", "Lemon pasta", "19:00", "Pasta, lemon, parmesan"],
    ["Task", "Reserve a campsite", "10:00", "", 1],
    ["Work", "Send weekly update", "14:00", "", 1],
    ["Event", "Lunch with friends", "12:00", "", 2],
    ["Event", "Book club", "18:00", "", -1],
    ["Habit", "Drink water", "", "", -4, true],
    ["Habit", "Read for 20 minutes", "", "", -4],
    ["Habit", "Go outside", "", "", -4, true],
    ["Care", "Evening skincare", "21:00"],
    ["Supplement", "Check supplies", "08:00"],
    ["Grocery", "Oat milk", "", "", 0, true],
    ["Grocery", "Fresh berries"],
    ["Grocery", "Sourdough"],
    [
      "Note",
      "Weekend plans",
      "",
      "Pack a picnic, hike the overlook and try a new bakery on the way home.",
    ],
    [
      "Note",
      "Books to read",
      "",
      "A field guide to the night sky\nA cookbook for two",
    ],
    ["Vision", "A week in the Alps", "", "Take the train through Switzerland."],
    [
      "Vision",
      "My first half marathon",
      "",
      "Build up the long run, one Sunday at a time.",
    ],
  ];
  return entries.map(
    ([kind, title, clock = "", detail = "", offset = 0, done], i) => ({
      id: "00000000-0000-4000-8000-" + String(i).padStart(12, "0"),
      kind,
      title,
      clock,
      detail,
      day: shift(demoDay, offset),
      checks: done ? [demoDay] : [],
      version: 1,
      cadence:
        kind === "Habit" || kind === "Care" || kind === "Supplement"
          ? "Daily"
          : "Once",
    }),
  );
}

// Local, deliberately limited shorthand. Previewing text never mutates data.
export function parseLine(raw: string, base: string) {
  const input = raw.trim();
  const prefix = input.match(
    /^(buy|grocery|habit|workout|work|event|task|note|meal|vision|care|supplement)\s*:?\s+/i,
  );
  const explicit = prefix?.[1].toLowerCase();
  let text = input.slice(prefix?.[0].length || 0);
  let day = base;
  let clock = "";
  if (explicit !== "note" && explicit !== "buy" && explicit !== "grocery") {
    text = text.replace(
      /\b(today|tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,
      (word) => {
        const w = word.toLowerCase();
        const idx = [
          "sunday",
          "monday",
          "tuesday",
          "wednesday",
          "thursday",
          "friday",
          "saturday",
        ].indexOf(w);
        day = shift(
          base,
          idx < 0
            ? Number(w === "tomorrow")
            : (idx - dateOf(base).getDay() + 7) % 7,
        );
        return "";
      },
    );
    text = text.replace(
      /\b(?:at\s+)?(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i,
      (_, hours, minutes, part) => {
        clock =
          String(
            (Number(hours) % 12) + (part.toLowerCase() === "pm" ? 12 : 0),
          ).padStart(2, "0") +
          ":" +
          (minutes || "00");
        return "";
      },
    );
  }
  const kind: Kind =
    explicit === "buy"
      ? "Grocery"
      : (types.find((t) => t.toLowerCase() === explicit) ??
        (clock ? "Event" : "Task"));
  return { title: text.trim().replace(/\s+/g, " ") || input, day, kind, clock };
}
