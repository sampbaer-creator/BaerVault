"use server";
import { auth } from "@clerk/nextjs/server";
import { createHash } from "node:crypto";
import { getCurrentHousehold } from "@/lib/data/households";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { refreshFinanceViews } from "@/lib/data/revalidate";
import { revalidatePath } from "next/cache";
import { validDate } from "@/features/assistant/model";
import {
  scheduleDates,
  scheduleInput,
  type Commitment,
} from "./schedule-model";
import { z } from "zod";
import { shift } from "./model";
async function scope(workspace: string) {
  const { orgId, userId } = await auth.protect();
  if (!orgId || !userId || workspace !== orgId + ":" + userId)
    throw Error("Select your household.");
  return getCurrentHousehold();
}
export async function readSchedule(
  workspace: string,
  from: string,
  through: string,
) {
  const household = await scope(workspace);
  if (
    !validDate(from) ||
    !validDate(through) ||
    through < from ||
    through > shift(from, 370)
  )
    throw Error("Invalid period.");
  const { data, error } = await createServerSupabaseClient()
    .from("finance_commitments")
    .select("id,title,direction,amount,due_date,category,status,settled_date")
    .eq("household_id", household.id)
    .lte("due_date", through)
    .or("due_date.gte." + from + ",status.eq.pending")
    .order("due_date")
    .limit(1000);
  if (error || !data || data.length === 1000)
    throw Error("Unable to load schedule.");
  return data as Commitment[];
}
export async function createSchedule(workspace: string, input: unknown) {
  try {
    const household = await scope(workspace);
    const { monthly, ...item } = scheduleInput.parse(input);
    const rows = scheduleDates(item.due_date, monthly).map((due_date, i) => {
      const digest = createHash("sha256")
        .update(item.id + ":" + i)
        .digest("hex")
        .slice(0, 32);
      const id =
        i === 0
          ? item.id
          : digest.replace(
              /^(........)(....)(....)(....)(............)$/,
              "$1-$2-$3-$4-$5",
            );
      return { ...item, id, due_date, household_id: household.id };
    });
    const { error } = await createServerSupabaseClient()
      .from("finance_commitments")
      .upsert(rows, { onConflict: "id", ignoreDuplicates: true });
    if (error) return false;
    revalidatePath("/money");
    return true;
  } catch {
    return false;
  }
}
export async function settleSchedule(
  workspace: string,
  id: string,
  date: string,
  skip: boolean,
) {
  try {
    await scope(workspace);
    if (
      !z.string().uuid().safeParse(id).success ||
      !validDate(date) ||
      typeof skip !== "boolean"
    )
      return false;
    const { data, error } = await createServerSupabaseClient().rpc(
      "settle_finance_commitment",
      { p_id: id, p_date: date, p_skip: skip },
    );
    if (error || data !== true) return false;
    refreshFinanceViews();
    revalidatePath("/money");
    return true;
  } catch {
    return false;
  }
}
