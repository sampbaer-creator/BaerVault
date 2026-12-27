"use client";
import { Modal, Portal } from "@mantine/core";
import { IconSparkles, IconMicrophone, IconX } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { blank, parseLine, type Entry, types } from "./model";

type Recognition = {
  lang: string;
  start: () => void;
  abort: () => void;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: () => void;
  onend: () => void;
};
type VoiceWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

export function Capture({
  today,
  commit,
  busy,
  error,
}: {
  today: string;
  commit: (items: Entry[]) => Promise<boolean>;
  busy: boolean;
  error: string;
}) {
  const [opened, show] = useState(false);
  const [text, set] = useState("");
  const [rows, preview] = useState<Entry[]>([]);
  const [speech, message] = useState("");
  const mic = useRef<Recognition | null>(null);
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show(true);
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => {
      document.removeEventListener("keydown", shortcut);
      mic.current?.abort();
    };
  }, []);
  function listen() {
    if (mic.current) {
      mic.current.abort();
      return;
    }
    const browser = window as VoiceWindow;
    const Recognizer =
      browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Recognizer) {
      message(
        "Voice input is unavailable here. Use keyboard dictation or type instead.",
      );
      return;
    }
    const recognition = new Recognizer();
    mic.current = recognition;
    recognition.lang = "en-US";
    recognition.onresult = (e) =>
      set((old) =>
        [old, e.results[0][0].transcript].filter(Boolean).join("\n"),
      );
    recognition.onerror = () =>
      message("Could not hear you. Try typing instead.");
    recognition.onend = () => {
      mic.current = null;
      message((s) => (s === "Listening…" ? "" : s));
    };
    try {
      recognition.start();
      message("Listening…");
    } catch {
      mic.current = null;
      message("Voice input is unavailable.");
    }
  }
  const lines = text
    .split(/[,\n]/)
    .map((v) => v.trim())
    .filter(Boolean);
  function close() {
    if (!busy) {
      mic.current?.abort();
      show(false);
      message("");
    }
  }
  return (
    <>
      <Portal>
        <button
          aria-label="Quick capture"
          className="bv-dock"
          onClick={() => show(true)}
        >
          <IconSparkles size={20} />
          <span>Quick capture</span>
          <kbd>⌘ K</kbd>
          <IconMicrophone size={17} />
        </button>
      </Portal>
      <Modal
        opened={opened}
        onClose={close}
        centered
        title={rows.length ? "Review entries" : "Quick capture"}
      >
        <form
          className="bv-edit"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!rows.length) {
              mic.current?.abort();
              preview(
                lines.map((line) => {
                  const fields = parseLine(line, today);
                  return { ...blank(fields.kind, fields.day), ...fields };
                }),
              );
              return;
            }
            if (await commit(rows)) {
              set("");
              preview([]);
              show(false);
              message("");
            }
          }}
        >
          {!rows.length ? (
            <>
              <label>
                One item per line or separated by commas
                <textarea
                  data-autofocus
                  maxLength={1000}
                  rows={5}
                  placeholder="Walk tomorrow at 7 am, buy milk, note: weekend plans"
                  value={text}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
              <p>
                Start with “buy” for a shared grocery, “habit” for a daily
                routine or “note” for a private note. Dates and am/pm times are
                recognized locally. Enter purchases separately in Budget.
              </p>
              <p>Dictation uses your browser’s speech service. {speech}</p>
              {lines.length > 12 && <p>Review up to 12 items at once.</p>}
              <div className="bv-flex">
                <button type="button" onClick={listen} className="bv-flex">
                  <IconMicrophone size={18} />
                  {speech === "Listening…" ? "Stop" : "Dictate"}
                </button>
                <button
                  className="bv-btn"
                  disabled={!lines.length || lines.length > 12}
                >
                  Review
                </button>
              </div>
            </>
          ) : (
            <>
              {rows.map((row) => {
                const patch = (change: Partial<Entry>) =>
                  preview((old) =>
                    old.map((r) => (r.id === row.id ? { ...r, ...change } : r)),
                  );
                return (
                  <fieldset className="bv-preview" key={row.id}>
                    <div className="bv-flex">
                      <select
                        aria-label="Entry type"
                        value={row.kind}
                        onChange={(e) => {
                          const k = e.target.value as Entry["kind"];
                          patch({
                            kind: k,
                            cadence: blank(k, row.day).cadence,
                          });
                        }}
                      >
                        {types.map((k) => (
                          <option key={k}>{k}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label="Remove draft"
                        onClick={() =>
                          preview(rows.filter((r) => r.id !== row.id))
                        }
                      >
                        <IconX size={18} />
                      </button>
                    </div>
                    <input
                      required
                      maxLength={160}
                      aria-label="Entry title"
                      value={row.title}
                      onChange={(e) => patch({ title: e.target.value })}
                    />
                    <div className="bv-flex">
                      <input
                        required
                        type="date"
                        aria-label="Entry date"
                        value={row.day}
                        onChange={(e) => patch({ day: e.target.value })}
                      />
                      <input
                        type="time"
                        aria-label="Entry time"
                        value={row.clock}
                        onChange={(e) => patch({ clock: e.target.value })}
                      />
                    </div>
                    <p>
                      {["Grocery", "Meal"].includes(row.kind)
                        ? "Shared with household"
                        : "Private"}{" "}
                      · {row.cadence}
                    </p>
                  </fieldset>
                );
              })}
              {error && <p role="alert">{error}</p>}
              <div className="bv-flex">
                <button type="button" onClick={() => preview([])}>
                  Back
                </button>
                <button
                  className="bv-btn"
                  disabled={
                    busy ||
                    rows.some((r) => !r.title.trim() || r.title.length > 160)
                  }
                >
                  Save {rows.length} {rows.length === 1 ? "entry" : "entries"}
                </button>
              </div>
            </>
          )}
        </form>
      </Modal>
    </>
  );
}
