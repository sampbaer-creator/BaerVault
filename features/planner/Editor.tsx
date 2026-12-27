"use client";
import { Modal } from "@mantine/core";
import { useState } from "react";
import { type Entry, types } from "./model";
export function Editor({
  entry,
  close,
  save,
  busy,
  error,
}: {
  entry: Entry;
  close: () => void;
  save: (e: Entry, remove?: boolean) => void;
  busy: boolean;
  error: string;
}) {
  const [item, set] = useState(entry);
  const [confirm, ask] = useState(false);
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
          if (item.title.trim()) save({ ...item, title: item.title.trim() });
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
          <p>Edits and deletion apply to the entire series.</p>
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
              {confirm ? "Confirm delete" : "Delete"}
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
