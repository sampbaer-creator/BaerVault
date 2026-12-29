"use client";
import { useEffect, useRef, useState } from "react";
import { Modal, Portal } from "@mantine/core";
import { useRouter, useSearchParams } from "next/navigation";
import {
  IconPlus,
  IconSparkles,
  IconWallet,
  IconCash,
  IconCalendar,
  IconChecklist,
  IconShoppingBag,
  IconNotebook,
  IconRepeat,
  IconToolsKitchen2,
  IconChartPie,
  IconBarbell,
  IconMicrophone,
  IconArrowUp,
  IconX,
  IconCheck,
} from "@tabler/icons-react";
import { useCurrencyFormatter } from "@/components/preferences/PreferencesProvider";
import { useOfflinePlanner } from "@/features/planner/OfflineProvider";
import {
  blank,
  types,
  dateKey,
  demoDay,
  type Kind,
} from "@/features/planner/model";
import { parseExplicitMonthSelection } from "@/lib/helpers/monthSelection";
import { assistantContext, askAssistant, confirmAssistant } from "./actions";
import { assistantV2, assistantNeedsPlanner } from "./v2";
import { getDemoItems } from "@/features/planner/demoSession";
import { saveDemoAssistant, demoSummary } from "./demo";
import {
  newDraft,
  draftSchema,
  budgetQuestionDay,
  effectiveMessage,
  cadences,
  kinds,
  type ActionKind,
  type Draft,
  type Summary,
} from "./model";

type ChatLine = { role: "user" | "assistant"; text: string };
type Speech = {
  lang: string;
  start: () => void;
  abort: () => void;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onend: () => void;
  onerror: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Speech;
  webkitSpeechRecognition?: new () => Speech;
};
const tiles = [
  ["Expense", "Expense", IconWallet],
  ["Income", "Income", IconCash],
  ["Budget", "Budget plan", IconChartPie],
  ["Category", "Category", IconChartPie],
  ["Task", "Task", IconChecklist],
  ["Event", "Event", IconCalendar],
  ["Grocery", "Grocery", IconShoppingBag],
  ["Habit", "Habit", IconRepeat],
  ["Note", "Note", IconNotebook],
  ["Meal", "Meal", IconToolsKitchen2],
  ["Workout", "Workout", IconBarbell],
] as const;
function isHousehold(kind: ActionKind) {
  return [
    "Expense",
    "Income",
    "Budget",
    "Category",
    "Meal",
    "Grocery",
  ].includes(kind);
}

const examples = [
  "Spent $42 at Costco today",
  "Buy milk and add a task to clean tomorrow",
  "Add a travel category",
  "How much is left in groceries?",
];

export function Composer({
  workspace,
  demo,
}: {
  workspace: string;
  demo: boolean;
}) {
  const formatMoney = useCurrencyFormatter().format;
  const offline = useOfflinePlanner();
  const router = useRouter(),
    params = useSearchParams();
  const [panel, setPanel] = useState<"quick" | "chat" | null>(null);
  const lastPanel = useRef<"quick" | "chat">("quick");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [rows, setRows] = useState<Draft[]>([]);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [message, setMessage] = useState("");
  const [shareBudget, setShareBudget] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [saved, setSaved] = useState("");
  const [voice, setVoice] = useState("");
  const [today, setToday] = useState(demo ? demoDay : "");
  const batch = useRef("");
  const inFlight = useRef(false);
  const mic = useRef<Speech | null>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const selected = parseExplicitMonthSelection(
    params.get("year"),
    params.get("month"),
  );
  const selectedPrefix = selected
    ? selected.year + "-" + String(selected.month).padStart(2, "0")
    : null;
  const defaultDay =
    selectedPrefix && !today.startsWith(selectedPrefix)
      ? selectedPrefix + "-01"
      : today;
  useEffect(() => {
    const update = () => setToday(demo ? demoDay : dateKey(new Date()));
    const timer = setTimeout(update, 0),
      interval = setInterval(update, 30000);
    const shortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPanel(rows.length ? lastPanel.current : "chat");
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener("keydown", shortcut);
      mic.current?.abort();
    };
  }, [demo, rows.length]);
  useEffect(() => {
    if (!panel || !today || !offline.online) return;
    let alive = true;
    // Summary read stays within BaerVault.
    const load = async () => {
      const date = panel === "chat" ? today : defaultDay;
      const s = demo
        ? demoSummary(date)
        : await assistantContext(workspace, date);
      if (alive) setSummary(s);
    };
    void load();
    return () => {
      alive = false;
    };
  }, [panel, today, defaultDay, workspace, demo, saved, offline.online]);
  useEffect(() => {
    transcript.current?.scrollTo({
      top: transcript.current.scrollHeight,
      behavior: "smooth",
    });
  }, [chat, busy]);
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(""), 4500);
    return () => clearTimeout(t);
  }, [saved]);
  function startDraft(kind: ActionKind) {
    lastPanel.current = "quick";
    if (locked || busy) return;
    setRows([newDraft(kind, defaultDay || today)]);
    batch.current = crypto.randomUUID();
    setFeedback("");
  }
  function open(next: "quick" | "chat") {
    if (inFlight.current) return;
    const target = rows.length ? lastPanel.current : next;
    lastPanel.current = target;
    setPanel(target);
    setFeedback("");
  }
  function close() {
    if (inFlight.current) return;
    mic.current?.abort();
    setPanel(null);
  }
  function discard() {
    if (locked || busy) return;
    setRows([]);
    setFeedback("");
    batch.current = "";
  }
  function patch(index: number, changes: Partial<Draft>) {
    setRows((old) =>
      old.map((r, i) => (i === index ? { ...r, ...changes } : r)),
    );
  }
  function listen() {
    if (mic.current) {
      mic.current.abort();
      return;
    }
    const speech = window as SpeechWindow,
      Recognition = speech.SpeechRecognition || speech.webkitSpeechRecognition;
    if (!Recognition) {
      setVoice("Use your keyboard’s dictation feature on this device.");
      return;
    }
    const r = new Recognition();
    mic.current = r;
    r.lang = "en-US";
    r.onresult = (e) =>
      setMessage((old) =>
        [old, e.results[0][0].transcript].filter(Boolean).join(" "),
      );
    r.onend = () => {
      mic.current = null;
      setVoice((s) => (s === "Listening…" ? "" : s));
    };
    r.onerror = () => setVoice("Could not hear you. Try again or type.");
    try {
      r.start();
      setVoice("Listening…");
    } catch {
      mic.current = null;
      setVoice("Microphone unavailable.");
    }
  }
  async function send(raw: string) {
    const clean = raw.trim();
    if (!clean || !today || rows.length || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFeedback("");
    setMessage("");
    mic.current?.abort();
    const history = chat
      .slice(-6)
      .map((x) => ({ ...x, text: x.text.slice(0, 3000) }));
    setChat(
      (c) => [...c, { role: "user", text: clean }].slice(-30) as ChatLine[],
    );
    try {
      const result =
        !navigator.onLine && !demo
          ? {
              ok: true as const,
              source: "local" as const,
              reply: assistantNeedsPlanner(clean)
                ? {
                    message:
                      "Reconnect to read or change existing planner entries.",
                    rows: [],
                  }
                : assistantV2(clean, today, null, history),
            }
          : demo
            ? {
                ok: true as const,
                source: "local" as const,
                reply: assistantV2(
                  clean,
                  today,
                  shareBudget
                    ? demoSummary(
                        budgetQuestionDay(
                          effectiveMessage(clean, history),
                          today,
                        ),
                      )
                    : null,
                  history,
                  getDemoItems(),
                ),
              }
            : await askAssistant(workspace, {
                message: clean,
                day: today,
                history,
                shareBudget,
              });
      if (!result.ok) {
        setFeedback(result.error);
        setMessage(clean);
        return;
      }
      setChat(
        (c) =>
          [...c, { role: "assistant", text: result.reply.message }].slice(
            -30,
          ) as ChatLine[],
      );
      if (result.reply.rows.length) {
        lastPanel.current = "chat";
        setEditingIndex(null);
        setRows(result.reply.rows);
        batch.current = crypto.randomUUID();
      }
    } catch {
      setFeedback("Could not get a reply. Try again.");
      setMessage(clean);
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }
  async function commit() {
    if (inFlight.current || !rows.length) return;
    const canonical = rows.map((r) =>
      ["Budget", "Category"].includes(r.kind) ? { ...r, title: r.category } : r,
    );
    const clean = canonical.map((r) => draftSchema.safeParse(r));
    const issue = clean.find((r) => !r.success);
    if (issue && !issue.success) {
      setEditingIndex(clean.findIndex((r) => !r.success));
      setFeedback(issue.error.issues[0]?.message || "Review all fields.");
      return;
    }
    const valid = canonical.map((r) => draftSchema.parse(r));
    if (
      !navigator.onLine ||
      (offline.queue.length &&
        valid.some((r) => types.some((t) => t === r.kind)))
    ) {
      if (valid.some((r) => r.operation || !types.some((t) => t === r.kind))) {
        setFeedback(
          "Reconnect and sync planner changes before saving changes to existing entries or finances.",
        );
        return;
      }
      if (
        !offline.enqueue(
          valid.map((r) => ({
            entry: {
              ...blank(r.kind as Kind, r.day),
              title: r.title,
              detail: r.detail,
              clock: r.clock,
              cadence: r.cadence,
            },
            remove: false,
          })),
        )
      ) {
        setFeedback("Offline queue is full. Reconnect to sync.");
        return;
      }
      setRows([]);
      setLocked(false);
      batch.current = "";
      setSaved(
        "Queued " +
          valid.length +
          " planner " +
          (valid.length === 1 ? "entry" : "entries") +
          " · not synced",
      );
      if (panel === "chat")
        setChat(
          (c) =>
            [
              ...c,
              {
                role: "assistant",
                text: "Queued for sync. Keep this tab open.",
              },
            ].slice(-30) as ChatLine[],
        );
      else setPanel(null);
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setLocked(true);
    setFeedback("");
    try {
      const result = demo
        ? { ok: saveDemoAssistant(batch.current, valid) }
        : await confirmAssistant(workspace, {
            batch: batch.current,
            rows: valid,
          });
      if (!result.ok) {
        setFeedback(
          "Save could not be confirmed. Retry this same batch safely. Check existing entries before discarding.",
        );
        return;
      }
      const notice =
        valid.length === 1
          ? "Saved " + valid[0].title
          : "Saved " + valid.length + " entries";
      setRows([]);
      batch.current = "";
      setLocked(false);
      setSaved(notice);
      window.dispatchEvent(new Event("baervault:assistant-saved"));
      if (!demo) router.refresh();
      if (panel === "chat")
        setChat(
          (c) =>
            [
              ...c,
              { role: "assistant", text: notice + " in BaerVault." },
            ].slice(-30) as ChatLine[],
        );
      else setPanel(null);
    } catch {
      setFeedback("Could not confirm the save. Retry the same batch safely.");
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }
  const canUse = Boolean(today);
  const view = params.get("view");
  const suggestions =
    view === "Groceries" || view === "Meals"
      ? [
          "Buy milk",
          "How much is left in groceries?",
          "Spent $42 at Costco today",
        ]
      : view === "Tasks" || view === "Today"
        ? ["Add a task to clean tomorrow", ...examples.slice(0, 2)]
        : examples;
  const sharedCount = rows.filter((r) => isHousehold(r.kind)).length;
  const amountFor = (kind: "Income" | "Expense") =>
    rows.reduce(
      (sum, r) =>
        sum +
        (r.kind === kind && !r.operation ? Math.round(r.amount * 100) : 0),
      0,
    ) / 100;
  return (
    <>
      <Portal>
        <div className="bv-global-actions">
          {saved && (
            <div className="bv-global-toast" role="status">
              <IconCheck size={18} />
              {saved}
            </div>
          )}
          <button
            className="bv-ai-button"
            aria-label="AI assistant"
            onClick={() => open("chat")}
          >
            <IconSparkles size={21} />
            <span>Ask BaerVault</span>
            <kbd>⌘ K</kbd>
          </button>
          <button
            className="bv-global-plus"
            aria-label="Quick add"
            onClick={() => open("quick")}
          >
            <IconPlus size={22} />
            <span>Add</span>
          </button>
        </div>
      </Portal>
      <Modal
        opened={panel !== null}
        onClose={close}
        closeOnClickOutside={!busy}
        closeOnEscape={!busy}
        withCloseButton={!busy}
        closeButtonProps={{ "aria-label": "Close" }}
        centered
        size={panel === "chat" ? "lg" : "md"}
        title={panel === "chat" ? "BaerVault Assistant" : "Quick add"}
        classNames={{ body: "bv-composer-body" }}
      >
        {panel === "quick" && !rows.length && (
          <>
            <p className="bv-caption">
              Choose an entry to review before saving.
            </p>
            <div className="bv-quick-grid bv-reveal">
              {tiles.map(([kind, label, Icon]) => (
                <button
                  key={kind}
                  disabled={!canUse}
                  onClick={() => startDraft(kind)}
                >
                  <Icon size={24} />
                  <span>{label}</span>
                  <small>{isHousehold(kind) ? "Household" : "Private"}</small>
                </button>
              ))}
              <button onClick={() => setPanel("chat")}>
                <IconSparkles size={24} />
                <span>Ask AI</span>
              </button>
              {(["Care", "Supplement", "Work", "Vision"] as const).map(
                (kind) => (
                  <button key={kind} onClick={() => startDraft(kind)}>
                    <IconPlus size={24} />
                    <span>{kind}</span>
                    <small>Private</small>
                  </button>
                ),
              )}
            </div>
          </>
        )}
        {panel === "chat" && (
          <>
            <div className="bv-chat-hint">
              {demo
                ? "Interactive demo · sample data and local parsing"
                : "Private assistant · no API key needed"}
            </div>
            <div
              className="bv-chat"
              ref={transcript}
              role="log"
              aria-live="polite"
            >
              {!chat.length ? (
                <div className="bv-chat-welcome">
                  <IconSparkles size={28} />
                  <h2>What can I help with?</h2>
                  <p>Log spending, plan your day, or ask about your budget.</p>
                  <div>
                    {suggestions.map((s) => (
                      <button
                        key={s}
                        disabled={!canUse || busy || rows.length > 0}
                        onClick={() => void send(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                chat.map((line, i) => (
                  <div key={i} className="bv-chat-line" data-role={line.role}>
                    {line.text}
                  </div>
                ))
              )}
              {busy && !locked && (
                <div className="bv-chat-line" role="status">
                  <span className="bv-thinking" aria-hidden="true" /> Preparing
                  your reply…
                </div>
              )}
            </div>
          </>
        )}
        {rows.length > 0 && (
          <form
            className="bv-edit bv-assistant-review"
            onSubmit={(e) => {
              e.preventDefault();
              void commit();
            }}
          >
            <div className="bv-section">
              <h2>
                {panel === "chat" ? "Review proposed entries" : "Add entry"}
              </h2>
              <span>
                {rows.length} {rows.length === 1 ? "entry" : "entries"}
              </span>
            </div>
            <div className="bv-impact" aria-live="polite">
              <span>
                {sharedCount} shared · {rows.length - sharedCount} private
              </span>
              {amountFor("Expense") > 0 && (
                <strong>
                  New expenses {formatMoney(amountFor("Expense"))}
                </strong>
              )}
              {amountFor("Income") > 0 && (
                <strong>New income {formatMoney(amountFor("Income"))}</strong>
              )}
            </div>
            <fieldset disabled={busy || locked} className="bv-assistant-fields">
              {rows.map((r, i) => {
                const finance = [
                    "Expense",
                    "Income",
                    "Budget",
                    "Category",
                  ].includes(r.kind),
                  category = ["Expense", "Budget", "Category"].includes(r.kind);
                if (panel === "chat" && editingIndex !== i)
                  return (
                    <div key={i} className="bv-draft-summary">
                      <button
                        type="button"
                        className="bv-draft-summary-button"
                        onClick={() => {
                          if (!r.operation) setEditingIndex(i);
                        }}
                        aria-label={"Edit entry " + (i + 1)}
                      >
                        <div>
                          <strong>
                            {r.kind === "Budget"
                              ? r.category || "Choose category"
                              : r.title || "Untitled entry"}
                          </strong>
                          <small>
                            {r.operation ? r.operation.toUpperCase() : r.kind} ·{" "}
                            {r.day}
                            {r.category ? " · " + r.category : ""}
                          </small>
                          <small>
                            {isHousehold(r.kind)
                              ? "Shared household"
                              : "Private"}
                            {r.clock ? " · " + r.clock : ""}
                          </small>
                        </div>
                        <div>
                          {finance && r.kind !== "Category" && (
                            <strong>{formatMoney(r.amount)}</strong>
                          )}
                          <small>
                            {r.operation ? "Existing entry" : "Edit"}
                          </small>
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label={"Remove entry " + (i + 1)}
                        onClick={() => {
                          setRows((old) => old.filter((_, idx) => idx !== i));
                          setEditingIndex(null);
                        }}
                      >
                        <IconX size={17} />
                      </button>
                    </div>
                  );
                return (
                  <div className="bv-draft" key={i}>
                    {panel === "chat" && (
                      <button
                        type="button"
                        className="bv-reset-chat"
                        onClick={() => setEditingIndex(null)}
                      >
                        Done editing
                      </button>
                    )}
                    <div className="bv-flex">
                      <label>
                        Type
                        <select
                          value={r.kind}
                          onChange={(e) =>
                            patch(i, { kind: e.target.value as ActionKind })
                          }
                        >
                          {kinds.map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                        </select>
                      </label>
                      {panel === "chat" && (
                        <button
                          type="button"
                          aria-label={"Remove entry " + (i + 1)}
                          onClick={() =>
                            setRows((old) => old.filter((_, idx) => idx !== i))
                          }
                        >
                          <IconX size={18} />
                        </button>
                      )}
                    </div>
                    {!["Budget", "Category"].includes(r.kind) && (
                      <label>
                        {r.kind === "Expense"
                          ? "Description"
                          : r.kind === "Income"
                            ? "Income source"
                            : "Title"}
                        <input
                          required
                          maxLength={160}
                          value={r.title}
                          onChange={(e) => patch(i, { title: e.target.value })}
                        />
                      </label>
                    )}
                    <div className="bv-flex">
                      <label>
                        {r.kind === "Budget"
                          ? "Month (date within month)"
                          : "Date"}
                        <input
                          required
                          type="date"
                          value={r.day}
                          min="2000-01-01"
                          max="2200-12-31"
                          onChange={(e) => patch(i, { day: e.target.value })}
                        />
                      </label>
                      {r.kind === "Category" ? null : finance ? (
                        <label>
                          {r.kind === "Budget"
                            ? "New monthly plan ($)"
                            : "Amount ($)"}
                          <input
                            required
                            type="number"
                            inputMode="decimal"
                            min={r.kind === "Budget" ? 0 : 0.01}
                            max={999999999}
                            step=".01"
                            value={r.amount || (r.kind === "Budget" ? 0 : "")}
                            onChange={(e) =>
                              patch(i, { amount: Number(e.target.value) })
                            }
                          />
                        </label>
                      ) : (
                        <label>
                          Time
                          <input
                            type="time"
                            value={r.clock}
                            onChange={(e) =>
                              patch(i, { clock: e.target.value })
                            }
                          />
                        </label>
                      )}
                    </div>
                    {category && (
                      <>
                        <label>
                          Category
                          <input
                            list="bv-assistant-categories"
                            required
                            maxLength={80}
                            value={r.category}
                            onChange={(e) =>
                              patch(i, {
                                category: e.target.value,
                                ...(["Budget", "Category"].includes(r.kind)
                                  ? { title: e.target.value }
                                  : {}),
                              })
                            }
                          />
                        </label>
                        <p>
                          {r.kind === "Budget"
                            ? "Sets the total planned amount for the selected month. Creates the category if needed."
                            : r.kind === "Category"
                              ? "Creates a category with $0 planned without changing an existing category’s plan."
                              : "Records a manual expense. A missing category is created with $0 planned."}
                        </p>
                      </>
                    )}
                    {finance && (
                      <p>
                        Shared household ledger ·{" "}
                        {r.kind === "Expense" ? "No account transfer" : "USD"}
                      </p>
                    )}
                    {!finance && (
                      <>
                        <label>
                          Repeat
                          <select
                            value={r.cadence}
                            onChange={(e) =>
                              patch(i, {
                                cadence: e.target.value as Draft["cadence"],
                              })
                            }
                          >
                            {cadences.map((c) => (
                              <option key={c}>{c}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          {r.kind === "Meal"
                            ? "Ingredients (comma-separated)"
                            : "Details"}
                          <textarea
                            rows={2}
                            maxLength={8000}
                            value={r.detail}
                            onChange={(e) =>
                              patch(i, { detail: e.target.value })
                            }
                          />
                        </label>
                        <p>
                          {r.kind === "Meal" || r.kind === "Grocery"
                            ? "Shared with household"
                            : "Private to you"}
                        </p>
                      </>
                    )}
                  </div>
                );
              })}
              <datalist id="bv-assistant-categories">
                {summary?.categories.map((c, i) => (
                  <option key={i} value={c.name}>
                    {formatMoney(c.remaining)} left
                  </option>
                ))}
              </datalist>
            </fieldset>
            {feedback && <p role="alert">{feedback}</p>}
            <div className="bv-flex">
              <button type="button" disabled={busy || locked} onClick={discard}>
                Discard
              </button>
              <button className="bv-btn" disabled={busy} type="submit">
                {busy
                  ? "Saving…"
                  : locked
                    ? "Retry same save"
                    : panel === "chat"
                      ? "Confirm & save " + rows.length
                      : "Save entry"}
              </button>
            </div>
            {locked && !busy && (
              <button
                type="button"
                onClick={() => {
                  setLocked(false);
                  setRows([]);
                  setFeedback("");
                  batch.current = "";
                }}
              >
                Dismiss after checking ledger
              </button>
            )}
          </form>
        )}
        {panel === "chat" && !rows.length && (
          <form
            className="bv-chat-input"
            onSubmit={(e) => {
              e.preventDefault();
              void send(message);
            }}
          >
            {feedback && <p role="alert">{feedback}</p>}
            <label className="bv-chat-consent">
              <input
                type="checkbox"
                checked={shareBudget}
                onChange={(e) => setShareBudget(e.target.checked)}
              />{" "}
              Answer using budget totals
            </label>
            <p className="bv-caption">
              {demo
                ? "Demo stays in this browser."
                : "Commands and budget totals stay within BaerVault. Optional voice dictation uses your browser’s speech service."}
            </p>
            <div
              className="bv-chat-compose"
              data-listening={voice === "Listening…"}
            >
              <textarea
                aria-label="Message BaerVault"
                placeholder="Ask or add something…"
                maxLength={1600}
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
              <button
                type="button"
                className="bv-icon"
                aria-pressed={voice === "Listening…"}
                aria-label={
                  voice === "Listening…" ? "Stop dictation" : "Dictate message"
                }
                onClick={listen}
              >
                <IconMicrophone size={19} />
              </button>
              <button
                className="bv-btn"
                disabled={!message.trim() || busy || !canUse}
                aria-label="Send message"
              >
                <IconArrowUp size={20} />
              </button>
            </div>
            {voice && (
              <p className="bv-caption" role="status">
                {voice} · Browser speech service
              </p>
            )}
            {chat.length > 0 && (
              <button
                type="button"
                className="bv-reset-chat"
                disabled={busy}
                onClick={() => {
                  setChat([]);
                  setFeedback("");
                }}
              >
                New chat
              </button>
            )}
          </form>
        )}
      </Modal>
    </>
  );
}
