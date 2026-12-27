import { z } from "zod";
import { validDate } from "@/features/assistant/model";
export const scheduleInput = z
  .object({
    id: z.string().uuid(),
    title: z.string().trim().min(1).max(160),
    direction: z.enum(["expense", "income"]),
    amount: z
      .number()
      .finite()
      .positive()
      .max(999999999)
      .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 0.0001),
    due_date: z.string().refine(validDate),
    category: z.string().trim().max(80),
    monthly: z.boolean(),
  })
  .refine((v) => v.direction === "income" || v.category.length > 0);
export type ScheduleInput = z.infer<typeof scheduleInput>;
export type Commitment = Omit<ScheduleInput, "monthly"> & {
  status: "pending" | "settled" | "skipped";
  settled_date?: string | null;
  ledger_id?: string | null;
};
export function scheduleDates(day: string, monthly: boolean) {
  if (!monthly) return [day];
  const [year, month, date] = day.split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const start = new Date(Date.UTC(year, month - 1 + i, 1));
    const last = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
    ).getUTCDate();
    start.setUTCDate(Math.min(date, last));
    return start.toISOString().slice(0, 10);
  }).filter(validDate);
}
