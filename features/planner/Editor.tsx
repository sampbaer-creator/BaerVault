"use client";
import { Modal } from "@mantine/core";
import { useState } from "react";
import { type Entry, type PlannerMeta, reconcileReadingChecks, types } from "./model";
export function Editor({
  entry,
  occurrence,
  close,
  save,
  busy,
  error,
}: {
  entry: Entry;
  occurrence: string;
  close: () => void;
  save: (e: Entry, remove?: boolean) => void;
  busy: boolean;
  error: string;
}) {
  const [item, set] = useState(entry);
  const [confirm, ask] = useState(false);
  const meta = item.metadata ?? {};
  const patchMeta = (patch: Partial<PlannerMeta>) =>
    set((current) => ({
      ...current,
      metadata: { ...current.metadata, ...patch },
    }));
  const simple = ["Note", "Vision", "Grocery"].includes(item.kind);
  const shared = item.kind === "Meal" || item.kind === "Grocery";
  return (
    <Modal
      opened
      onClose={close}
      centered
      title={(entry.version ? "Edit " : "New ") + item.kind.toLowerCase()}
    >
      <form
        className="bv-edit"
        onSubmit={(e) => {
          e.preventDefault();
          if (item.title.trim())
            save(reconcileReadingChecks({ ...item, title: item.title.trim() }));
        }}
      >
        {!entry.version && (
          <label>
            Type
            <select
              value={item.kind}
              onChange={(e) =>
                set({
                  ...item,
                  kind: e.target.value as Entry["kind"],
                  cadence: ["Habit", "Care", "Supplement"].includes(
                    e.target.value,
                  )
                    ? "Daily"
                    : "Once",
                  clock: "",
                })
              }
            >
              {types.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        )}
        <p>{shared ? "Shared with your household" : "Private to you"}</p>
        <label>
          Title
          <input
            data-autofocus
            required
            maxLength={160}
            value={item.title}
            onChange={(e) => set({ ...item, title: e.target.value })}
          />
        </label>
        {!simple && (
          <>
            <div className="bv-flex">
              <label>
                Date
                <input
                  type="date"
                  required
                  value={item.day}
                  onChange={(e) => set({ ...item, day: e.target.value })}
                />
              </label>
              <label>
                Time
                <input
                  type="time"
                  value={item.clock}
                  onChange={(e) => set({ ...item, clock: e.target.value })}
                />
              </label>
            </div>
            {item.clock && (
              <label className="bv-inline-check">
                <input
                  type="checkbox"
                  checked={!!meta.reminder}
                  onChange={(e) => patchMeta({ reminder: e.target.checked })}
                />{" "}
                Remind me while the planner is open
              </label>
            )}
            <label>
              Repeat
              <select
                value={item.cadence}
                onChange={(e) =>
                  set({ ...item, cadence: e.target.value as Entry["cadence"] })
                }
              >
                {["Once", "Daily", "Weekdays", "Weekly"].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {["Task", "Work"].includes(item.kind) && (
          <label>
            Priority
            <select
              value={meta.priority ?? "Normal"}
              onChange={(e) =>
                patchMeta({
                  priority: e.target.value as PlannerMeta["priority"],
                })
              }
            >
              <option>Low</option>
              <option>Normal</option>
              <option>High</option>
            </select>
          </label>
        )}
        {item.kind === "Event" && (
          <label>
            End time
            <input
              type="time"
              value={meta.endTime ?? ""}
              onChange={(e) => patchMeta({ endTime: e.target.value })}
            />
          </label>
        )}
        {!simple && item.cadence !== "Once" && (
          <label>
            Repeat until (optional)
            <input
              type="date"
              min={item.day}
              value={meta.repeatUntil ?? ""}
              onChange={(e) =>
                patchMeta({ repeatUntil: e.target.value || undefined })
              }
            />
          </label>
        )}
        {["Habit", "Care", "Supplement", "Workout"].includes(item.kind) && (
          <label>
            {item.kind === "Workout"
              ? "Session goal"
              : item.kind === "Supplement"
                ? "Quantity / schedule"
                : "Target / routine"}
            <input
              maxLength={80}
              value={meta.target ?? ""}
              onChange={(e) => patchMeta({ target: e.target.value })}
              placeholder={
                item.kind === "Workout"
                  ? "30 minutes, 3 sets"
                  : "Optional target"
              }
            />
          </label>
        )}
        {["Habit", "Care", "Workout"].includes(item.kind) && (
          <div className="bv-checklist">
            <label className="bv-inline-check">
              <input
                type="checkbox"
                checked={!!meta.measure}
                onChange={(e) =>
                  patchMeta({
                    measure: e.target.checked
                      ? { goal: 1, unit: "count" }
                      : undefined,
                  })
                }
              />{" "}
              Track a numeric goal
            </label>
            {meta.measure && (
              <div className="bv-flex">
                <label>
                  Daily goal
                  <input
                    type="number"
                    min="0.01"
                    max="100000"
                    step="0.01"
                    required
                    value={meta.measure.goal || ""}
                    onChange={(e) =>
                      patchMeta({
                        measure: {
                          ...meta.measure!,
                          goal: Number(e.target.value),
                        },
                      })
                    }
                  />
                </label>
                <label>
                  Unit
                  <input
                    required
                    maxLength={30}
                    value={meta.measure.unit}
                    onChange={(e) =>
                      patchMeta({
                        measure: { ...meta.measure!, unit: e.target.value },
                      })
                    }
                    placeholder="minutes, pages, reps"
                  />
                </label>
              </div>
            )}
          </div>
        )}
        {["Grocery", "Meal"].includes(item.kind) && (
          <label>
            {item.kind === "Meal" ? "Servings" : "Quantity / unit"}
            <input
              value={meta.quantity ?? ""}
              maxLength={80}
              onChange={(e) => patchMeta({ quantity: e.target.value })}
            />
          </label>
        )}
        {item.kind === "Meal" && (
          <label>
            Meal slot
            <select
              value={meta.mealSlot ?? "Dinner"}
              onChange={(e) =>
                patchMeta({
                  mealSlot: e.target.value as PlannerMeta["mealSlot"],
                })
              }
            >
              {["Breakfast", "Lunch", "Dinner", "Snack"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        {["Note", "Vision"].includes(item.kind) && (
          <>
            <label>
              Label
              <input
                maxLength={80}
                value={meta.label ?? ""}
                onChange={(e) => patchMeta({ label: e.target.value })}
              />
            </label>
            <label>
              Card color
              <select
                value={meta.tone ?? "paper"}
                onChange={(e) =>
                  patchMeta({ tone: e.target.value as PlannerMeta["tone"] })
                }
              >
                {["paper", "sun", "forest", "slate"].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="bv-inline-check">
              <input
                type="checkbox"
                checked={!!meta.pinned}
                onChange={(e) => patchMeta({ pinned: e.target.checked })}
              />{" "}
              Pin to top
            </label>
          </>
        )}
        {["Task", "Work", "Note", "Care", "Workout"].includes(item.kind) && (
          <div className="bv-checklist">
            <strong>Checklist</strong>
            {(meta.checklist ?? []).map((step, n) => (
              <div className="bv-flex" key={n}>
                <input
                  type="checkbox"
                  aria-label={"Complete step " + (n + 1)}
                  checked={step.done}
                  onChange={(e) =>
                    patchMeta({
                      checklist: meta.checklist!.map((x, i) =>
                        i === n ? { ...x, done: e.target.checked } : x,
                      ),
                    })
                  }
                />
                <input
                  aria-label={"Step " + (n + 1)}
                  value={step.title}
                  maxLength={160}
                  onChange={(e) =>
                    patchMeta({
                      checklist: meta.checklist!.map((x, i) =>
                        i === n ? { ...x, title: e.target.value } : x,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  onClick={() =>
                    patchMeta({
                      checklist: meta.checklist!.filter((_, i) => i !== n),
                    })
                  }
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              className="bv-add"
              disabled={(meta.checklist?.length ?? 0) >= 40}
              onClick={() =>
                patchMeta({
                  checklist: [
                    ...(meta.checklist ?? []),
                    { title: "", done: false },
                  ],
                })
              }
            >
              + Step
            </button>
          </div>
        )}
        <label>
          {item.kind === "Meal"
            ? "Ingredients, separated by commas"
            : item.kind === "Note"
              ? "Note"
              : "Details"}
          <textarea
            maxLength={8000}
            rows={item.kind === "Note" ? 8 : 3}
            value={item.detail}
            onChange={(e) => set({ ...item, detail: e.target.value })}
          />
        </label>
        {entry.version > 0 && entry.cadence !== "Once" && (
          <div>
            <p>
              Edits apply to the entire series. Skip only the selected date if
              needed.
            </p>
            <button
              type="button"
              className="bv-add"
              disabled={busy}
              onClick={() =>
                save({
                  ...entry,
                  metadata: {
                    ...entry.metadata,
                    skips: [
                      ...new Set([
                        ...(entry.metadata?.skips ?? []),
                        occurrence,
                      ]),
                    ],
                  },
                })
              }
            >
              Skip {occurrence}
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="bv-flex">
          {entry.version > 0 && (
            <button
              type="button"
              disabled={busy}
              className="bv-delete"
              onClick={() => (confirm ? save(entry, true) : ask(true))}
            >
              {confirm ? "Confirm archive" : "Archive"}
            </button>
          )}
          <button
            type="submit"
            className="bv-btn"
            disabled={busy || !item.title.trim()}
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
