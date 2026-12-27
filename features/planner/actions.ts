"use server";

import { auth } from "@clerk/nextjs/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { entrySchema, type Entry } from "./model";

export async function readPlanner(workspace?: string) {
  const { userId, orgId } = await auth.protect();
  if (!userId || !orgId || (workspace && workspace !== orgId + ":" + userId))
    throw new Error("Select your household.");
  const items: Entry[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await createServerSupabaseClient()
      .from("planner_items")
      .select("id,title,detail,day,clock,kind,cadence,checks,version,metadata")
      .eq("org_id", orgId)
      .order("created_at")
      .order("id")
      .range(start, start + 499);
    if (error) throw new Error("Unable to load your planner.");
    items.push(...data.map((row) => entrySchema.parse(row)));
    if (data.length < 500) return items;
  }
}

export async function changePlanner(
  input: Entry,
  remove: boolean,
  workspace: string,
) {
  const { userId, orgId } = await auth.protect();
  if (!userId || !orgId || workspace !== orgId + ":" + userId) return false;
  const { id, kind, version, ...fields } = entrySchema.parse(input);
  const db = createServerSupabaseClient().from("planner_items");
  const result =
    version === 0 && !remove
      ? await db
          .insert({ id, kind, ...fields, org_id: orgId, owner_id: userId })
          .select("id")
          .single()
      : await (
          remove
            ? db.update({
                metadata: { ...input.metadata, archived: true },
                version: version + 1,
              })
            : db.update({ ...fields, version: version + 1 })
        )
          .eq("org_id", orgId)
          .eq("id", id)
          .eq("kind", kind)
          .eq("version", version)
          .select("id")
          .single();
  return !result.error && result.data?.id === id;
}

export async function addBatch(entries: Entry[], workspace: string) {
  const { userId, orgId } = await auth.protect();
  if (
    !userId ||
    !orgId ||
    workspace !== orgId + ":" + userId ||
    !entries.length ||
    entries.length > 12
  )
    return false;
  const rows = entries.map((input) => ({
    ...entrySchema.parse(input),
    version: 1,
    owner_id: userId,
    org_id: orgId,
  }));
  const { error } = await createServerSupabaseClient()
    .from("planner_items")
    .insert(rows);
  return !error;
}
