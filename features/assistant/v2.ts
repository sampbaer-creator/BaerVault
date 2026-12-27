import { occurs, shift, timeLabel, type Entry } from "@/features/planner/model";
import {
  localReply,
  validDate,
  newDraft,
  type AssistantReply,
  type AssistantRequest,
  type Summary,
  type Draft,
} from "./model";

const reply = (message: string, rows: Draft[] = []): AssistantReply => ({
  message,
  rows,
});
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
const days = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
export function requestedDay(text: string, today: string): string {
  const iso = text.match(/\b\d{4}-\d{2}-\d{2}\b/);
  if (iso) return iso[0];
  if (/\btomorrow\b/i.test(text)) return shift(today, 1);
  if (/\byesterday\b/i.test(text)) return shift(today, -1);
  const weekday = days.findIndex((d) =>
    new RegExp("\\b" + d + "\\b", "i").test(text),
  );
  if (weekday >= 0)
    return shift(
      today,
      (weekday - new Date(today + "T12:00:00").getDay() + 7) % 7,
    );
  return today;
}
export function assistantNeedsPlanner(message: string) {
  return (
    /^(?:move|reschedule|complete|finish|mark|archive|delete|remove|restore|reopen)\b/i.test(
      message,
    ) ||
    /^(?:what|show|list|do i have|how many)\b.*\b(?:calendar|schedule|tasks?|habits?|appointments?|agenda|grocer(?:y|ies))\b/i.test(
      message,
    )
  );
}

export function assistantV2(
  message: string,
  today: string,
  summary: Summary | null,
  history: AssistantRequest["history"] = [],
  planner: Entry[] = [],
): AssistantReply {
  const text = message.trim().replace(/[?!.]+$/, "");
  const day = requestedDay(text, today);
  if (
    /^(?:what|show|list|do i have|how many)\b.*\b(?:calendar|schedule|tasks?|habits?|appointments?|agenda)\b/i.test(
      text,
    )
  ) {
    const rows = planner
      .filter(
        (i) =>
          !["Note", "Vision", "Grocery"].includes(i.kind) && occurs(i, day),
      )
      .sort((a, b) => a.clock.localeCompare(b.clock));
    return reply(
      rows.length
        ? day +
            ":\n" +
            rows
              .slice(0, 40)
              .map(
                (i) =>
                  timeLabel(i.clock) +
                  " · " +
                  i.title +
                  (i.checks.includes(day) ? " (done)" : ""),
              )
              .join("\n")
        : "No scheduled entries found for " + day + ".",
    );
  }
  const move = text.match(
    /^(?:move|reschedule)\s+(?:my\s+)?(.+?)\s+to\s+(.+)$/i,
  );
  const change = text.match(
    /^(complete|finish|mark|archive|delete|remove|restore|reopen)\s+(?:my\s+)?(.+?)(?:\s+(?:as )?(?:done|complete|completed))?$/i,
  );
  if (move || (change && !/\bpaid\b/i.test(text))) {
    const operation = move
      ? "move"
      : /^(restore|reopen)$/i.test(change![1])
        ? "restore"
        : /^(archive|delete|remove)$/i.test(change![1])
          ? "archive"
          : "complete";
    const name = normalize(move ? move[1] : change![2]);
    const matches = planner.filter(
      (i) =>
        (operation === "restore"
          ? i.metadata?.archived
          : !i.metadata?.archived) &&
        (normalize(i.title) === name || normalize(i.title).includes(name)),
    );
    if (matches.length !== 1)
      return reply(
        matches.length
          ? "Several entries match. Use the exact title: " +
              matches
                .slice(0, 5)
                .map((i) => i.title)
                .join(", ")
          : "I couldn't find that planner entry. Try its exact title.",
      );
    const i = matches[0];
    if (operation === "complete" && i.metadata?.measure)
      return reply(
        "This routine has a numeric goal. Open its progress control to enter the actual amount.",
      );
    if (operation === "move" && i.cadence !== "Once")
      return reply(
        "This entry repeats. Use its editor to move or skip a single occurrence.",
      );
    if (
      move &&
      (!/\b(?:today|tomorrow|yesterday|sunday|monday|tuesday|wednesday|thursday|friday|saturday|\d{4}-\d{2}-\d{2})\b/i.test(
        move[2],
      ) ||
        !validDate(requestedDay(move[2], today)))
    )
      return reply(
        "Which date should I move it to? Use a weekday or YYYY-MM-DD.",
      );
    const targetDay =
      operation === "move"
        ? requestedDay(move![2], today)
        : i.cadence === "Once"
          ? i.day
          : day;
    return reply("Review this " + operation + " before confirming.", [
      {
        ...newDraft(i.kind, targetDay),
        title: i.title,
        detail: i.detail,
        clock: i.clock,
        cadence: i.cadence,
        operation,
        targetId: i.id,
        targetVersion: i.version,
      },
    ]);
  }
  const original = localReply(message, today, summary, history);
  // Explicit commands retain the original strict money/date validation.
  // Split only when each amount has its own description, not ambiguous amount-only lists.
  const parts = text
    .split(
      /;|\n|,\s+(?=(?:buy|call|gym|add|log|spent|schedule|remind|task|event|meeting|plan)\b)|\band\s+(?=\$\d+[\d,.]*\s+[\p{L}])/iu,
    )
    .map((s) => s.trim())
    .filter(Boolean);
  if (original.rows.length && parts.length === 1)
    return {
      ...original,
      rows: original.rows.map((row) =>
        !["Expense", "Income", "Budget", "Category"].includes(row.kind) &&
        row.day === today &&
        validDate(day)
          ? { ...row, day }
          : row,
      ),
    };
  if (
    parts.length === 1 &&
    /^(?:how|what|show|which|list|do i|delete|remove|undo|edit|change|move|refund|transfer|cancel|add a category|budget|allocate|set|create category|spent|received|record|log|buy)\b/i.test(
      text,
    )
  )
    return original;
  const rows: Draft[] = [];
  const skipped: string[] = [];
  for (const part of parts) {
    let statement = part;
    if (/^\$\d/.test(statement)) statement = "add " + statement;
    let r = localReply(statement, today, summary, history);
    if (
      !r.rows.length &&
      /\bat\s+\d{1,2}(?::\d\d)?\s*(?:am|pm)?\b/i.test(statement) &&
      !/\$|\bpaid\b/i.test(statement)
    ) {
      const ambiguous =
        /\bat\s+\d{1,2}(?::\d\d)?(?![:\d])(?:\s|$)/i.test(statement) &&
        !/\b(?:am|pm)\b/i.test(statement);
      // Save no invented AM/PM; put the unambiguous title and date in an editable draft.
      const normalized = statement.replace(/^add\s+/i, "");
      if (ambiguous) {
        const title = normalized
          .replace(/\bat\s+\d{1,2}(?::\d\d)?\b/i, "")
          .replace(
            /\b(?:on\s+)?(?:today|tomorrow|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi,
            "",
          )
          .trim();
        r = reply("Choose AM or PM in the draft.", [
          {
            ...newDraft("Event", requestedDay(statement, today)),
            title,
            detail: "Time needs confirmation: " + statement,
          },
        ]);
      } else r = localReply("event " + normalized, today, summary, history);
    }
    if (
      !r.rows.length &&
      /^(?:call|email|pick up|clean|finish|submit|remember|pay)\s+/i.test(
        statement,
      )
    )
      r = localReply("task " + statement, today, summary, history);
    if (r.rows.length)
      rows.push(
        ...r.rows.map((row) =>
          !["Expense", "Income", "Budget", "Category"].includes(row.kind) &&
          /\b(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i.test(
            statement,
          ) &&
          row.day === today
            ? { ...row, day: requestedDay(statement, today) }
            : row,
        ),
      );
    else skipped.push(part);
  }
  if (rows.length > 12) return reply("Choose at most 12 entries per batch.");
  if (!rows.length) return original;
  return reply(
    "Review the proposed entries before saving." +
      (rows.some((r) => r.detail.startsWith("Time needs confirmation"))
        ? " Choose AM or PM for the ambiguous time."
        : "") +
      (skipped.length
        ? " I could not interpret: " + skipped.join("; ") + "."
        : ""),
    rows,
  );
}
