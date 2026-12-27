"use server";

import { auth } from "@clerk/nextjs/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getCurrentHousehold } from "@/lib/data/households";
import { refreshFinanceViews } from "@/lib/data/revalidate";
import { revalidatePath } from "next/cache";
import { geminiReply, isBudgetQuestion } from "./gemini";
import {
  confirmationSchema,
  messageSchema,
  localReply,
  budgetQuestionDay,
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
// Only the category names and totals can be included in an opted-in AI request.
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
  | { ok: true; reply: AssistantReply; source: "ai" | "local" | "budget" }
  | { ok: false; error: string }
> {
  try {
    await assertWorkspace(workspace);
    const request = messageSchema.parse(input);
    const summary = request.shareBudget
      ? await loadSummary(
          isBudgetQuestion(request.message)
            ? budgetQuestionDay(request.message, request.day)
            : request.day,
        )
      : null;
    const db = createServerSupabaseClient();
    if (isBudgetQuestion(request.message))
      return {
        ok: true,
        source: "budget",
        reply: summary
          ? localReply(request.message, request.day, summary)
          : {
              message:
                "Enable budget totals to answer questions about your actual ledger.",
              rows: [],
            },
      };
    if (!process.env.GEMINI_API_KEY)
      return {
        ok: true,
        source: "local",
        reply: localReply(request.message, request.day, summary),
      };
    const { data: allowed, error } = await db.rpc("consume_assistant_quota");
    if (error || allowed !== true)
      return {
        ok: false,
        error:
          "Please wait a few seconds or use Quick Add. The AI request limit may have been reached.",
      };
    // No tool calls and no mutation capability. The model only generates a proposed reply.
    try {
      const reply = await geminiReply(
        process.env.GEMINI_API_KEY,
        request.message,
        request.day,
        summary,
      );
      return { ok: true, source: "ai", reply };
    } catch {
      return {
        ok: true,
        source: "local",
        reply: localReply(request.message, request.day, summary),
      };
    }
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
