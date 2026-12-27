"use server";

import { auth } from "@clerk/nextjs/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getCurrentHousehold } from "@/lib/data/households";
import { refreshFinanceViews } from "@/lib/data/revalidate";
import { readPlanner } from "@/features/planner/actions";
import { assistantV2, assistantNeedsPlanner } from "./v2";
import { revalidatePath } from "next/cache";

import {
  confirmationSchema,
  messageSchema,
  budgetQuestionDay,
  effectiveMessage,
  validDate,
  type Summary,
  type AssistantReply,
} from "./model";

async function assertWorkspace(workspace: string) {
  const session = await auth.protect();
  if (
    !session.orgId ||
    !session.userId ||
    workspace !== session.orgId + ":" + session.userId
  )
    throw Error("Select your household.");
}

// Read the selected month without creating a budget or modifying existing records.

async function loadSummary(day: string): Promise<Summary> {
  const year = Number(day.slice(0, 4)),
    month = Number(day.slice(5, 7));
  await getCurrentHousehold();
  const { data, error } = await createServerSupabaseClient().rpc(
    "assistant_budget_summary",
    { p_year: year, p_month: month },
  );
  if (error || !data) throw Error("Could not read budget.");
  return {
    ...data,
    month: new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }),
  } as Summary;
}

export async function assistantContext(workspace: string, day: string) {
  try {
    await assertWorkspace(workspace);
    if (!validDate(day)) return null;
    return await loadSummary(day);
  } catch {
    return null;
  }
}
export async function askAssistant(
  workspace: string,
  input: unknown,
): Promise<
  | { ok: true; reply: AssistantReply; source: "local" }
  | { ok: false; error: string }
> {
  try {
    await assertWorkspace(workspace);
    const request = messageSchema.parse(input);
    const message = effectiveMessage(request.message, request.history);
    const [summary, planner] = await Promise.all([
      request.shareBudget
        ? loadSummary(budgetQuestionDay(message, request.day)).catch(() => null)
        : null,
      assistantNeedsPlanner(message) ? readPlanner(workspace) : [],
    ]);
    return {
      ok: true,
      source: "local",
      reply: assistantV2(
        request.message,
        request.day,
        summary,
        request.history,
        planner,
      ),
    };
  } catch {
    return {
      ok: false,
      error: "Could not prepare a reply. Check your household and try again.",
    };
  }
}
export async function confirmAssistant(workspace: string, input: unknown) {
  try {
    await assertWorkspace(workspace);
    const { batch, rows } = confirmationSchema.parse(input);
    await getCurrentHousehold();
    const { data, error } = await createServerSupabaseClient().rpc(
      "commit_assistant_batch",
      { p_batch: batch, p_rows: rows },
    );
    if (error || data !== true)
      return {
        ok: false as const,
        error:
          "Nothing was confirmed. Keep this draft, check the fields, and retry.",
      };
    refreshFinanceViews();
    revalidatePath("/dashboard");
    return { ok: true as const };
  } catch {
    return {
      ok: false as const,
      error: "Could not confirm these entries. Check the fields and try again.",
    };
  }
}
