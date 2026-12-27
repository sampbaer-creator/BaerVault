"use client";
import {
  IconPlayerPlayFilled,
  IconPlayerPauseFilled,
  IconRotateClockwise,
} from "@tabler/icons-react";
import { useEffect, useState, useId } from "react";

// The sun descends over the ridges as a focus session elapses.
export function Horizon({ progress = 0 }: { progress?: number }) {
  const id = useId().replaceAll(":", "");
  return (
    <svg
      className="bv-horizon"
      viewBox="0 0 500 220"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id + "sky"} x2="0" y2="1">
          <stop stopColor="#efe7d9" />
          <stop offset=".64" stopColor="#ffcd9d" />
          <stop offset="1" stopColor="#ed9d72" />
        </linearGradient>
        <radialGradient id={id + "halo"}>
          <stop stopColor="#ffefb9" />
          <stop offset="1" stopColor="#ffe6ae" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + "veil"}>
          <stop stopColor="#faf0de" />
          <stop offset=".36" stopColor="#fff2da" stopOpacity=".85" />
          <stop offset=".72" stopColor="#ffedcf" stopOpacity="0" />
        </linearGradient>
        <path
          id={id + "tree"}
          d="M0 0l-4 13 2-1-5 11 3-1-6 13h20L4 22l3 1-5-11 2 1Z"
        />
      </defs>
      <rect width="500" height="220" fill={"url(#" + id + "sky)"} />
      <g transform={"translate(0 " + progress * 76 + ")"}>
        <circle cx="363" cy="84" r="105" fill={"url(#" + id + "halo)"} />
        <circle cx="363" cy="84" r="35" fill="#fffce0" />
      </g>
      <path
        d="M0 141L104 111 167 124 257 81 304 105 335 123 378 99 400 109 482 60 500 73V220H0Z"
        fill="#dc9b78"
        opacity=".6"
      />
      <path
        d="M0 160Q76 92 173 129T340 135L423 103 500 87V220H0"
        fill="#c17f60"
      />
      <path d="M0 151 Q78 101 172 137T350 142T500 127V220H0" fill="#a77052" />
      <path d="M0 130Q109 123 173 155T343 156L500 126V220H0" fill="#777858" />
      <path d="M0 206Q132 144 228 179T400 165L500 153V220H0" fill="#545c45" />
      <path d="M194 220 Q265 170 336 183T500 148V220Z" fill="#35493d" />
      {[...Array(43)].map((_, i) => (
        <use
          href={"#" + id + "tree"}
          key={i}
          fill="#35493d"
          transform={
            "translate(" +
            (245 + i * 6.5) +
            " " +
            (184 - i * i * 0.025) +
            ") scale(" +
            (0.45 + (i % 7) * 0.09 + i * i * 0.0005) +
            ") translate(0 -31)"
          }
        />
      ))}
      <g fill="none" stroke="#856244" strokeWidth="1.6" strokeLinecap="round">
        <path d="M272 48q6 0 10 5 3-6 9-7M294 36q5 0 7 3 2-4 7-5M308 52q4 0 6 3 2-4 6-4" />
      </g>
      <rect width="500" height="220" fill={"url(#" + id + "veil)"} />
    </svg>
  );
}
type TimerMode = "Focus" | "Short break" | "Long break";
type Timer = { length: number; left: number; end: number; mode?: TimerMode };
type Session = { end: number; length: number; mode: TimerMode };
const initial: Timer = { length: 1500, left: 1500, end: 0, mode: "Focus" };
const modes: Record<TimerMode, number> = {
  Focus: 1500,
  "Short break": 300,
  "Long break": 900,
};
export function Focus({ storage }: { storage: string }) {
  const [timer, setTimer] = useState<Timer>(initial);
  const [seconds, setSeconds] = useState(1500);
  const [history, setHistory] = useState<Session[]>([]);
  const mode = timer.mode ?? "Focus";
  useEffect(() => {
    function load() {
      try {
        const saved: Timer =
          JSON.parse(sessionStorage.getItem(storage) ?? "null") ?? initial;
        setTimer(saved);
        const raw = JSON.parse(
          sessionStorage.getItem(storage + ":history") ?? "[]",
        );
        if (Array.isArray(raw))
          setHistory(
            raw
              .filter(
                (r: Session) =>
                  Number.isFinite(r.end) &&
                  Number.isFinite(r.length) &&
                  Object.keys(modes).includes(r.mode),
              )
              .slice(0, 20),
          );
        setSeconds(
          saved.end
            ? Math.max(0, Math.ceil((saved.end - Date.now()) / 1000))
            : saved.left,
        );
      } catch {}
    }
    const handle = setTimeout(load, 0);
    return () => clearTimeout(handle);
  }, [storage]);
  useEffect(() => {
    if (!timer.end) return;
    const handle = setInterval(() => {
      const left = Math.max(0, Math.ceil((timer.end - Date.now()) / 1000));
      setSeconds(left);
      if (!left) clearInterval(handle);
    }, 250);
    return () => clearInterval(handle);
  }, [timer.end]);
  useEffect(() => {
    if (seconds !== 0 || !timer.end) return;
    const handle = setTimeout(() => {
      setHistory((old) => {
        if (old.some((s) => s.end === timer.end)) return old;
        const next = [
          { end: timer.end, length: timer.length, mode },
          ...old,
        ].slice(0, 20);
        try {
          sessionStorage.setItem(storage + ":history", JSON.stringify(next));
        } catch {}
        return next;
      });
    }, 0);
    return () => clearTimeout(handle);
  }, [timer.end, timer.length, seconds, mode, storage]);
  function update(
    left: number,
    playing = false,
    length = timer.length,
    newMode = mode,
    now = 0,
  ) {
    const next = {
      left,
      length,
      end: playing ? now + left * 1000 : 0,
      mode: newMode,
    };
    setTimer(next);
    setSeconds(left);
    try {
      sessionStorage.setItem(storage, JSON.stringify(next));
    } catch {}
  }
  const running = timer.end > 0 && seconds > 0;
  return (
    <section className="bv-focus">
      <Horizon progress={1 - seconds / timer.length} />
      <div>
        <div className="bv-focus-modes">
          {Object.keys(modes).map((m) => (
            <button
              key={m}
              disabled={running}
              aria-pressed={mode === m}
              onClick={() =>
                update(
                  modes[m as TimerMode],
                  false,
                  modes[m as TimerMode],
                  m as TimerMode,
                )
              }
            >
              {m}
            </button>
          ))}
        </div>
        <label>
          {seconds ? "Focus timer" : "Session complete"}{" "}
          <select
            value={timer.length}
            disabled={running}
            onChange={(e) => update(+e.target.value, false, +e.target.value)}
            aria-label="Focus duration"
          >
            {[1, 5, 10, 15, 25, 45, 60].map((n) => (
              <option key={n} value={60 * n}>
                {n}m
              </option>
            ))}
          </select>
        </label>
        <div role="timer">
          {String(Math.floor(seconds / 60)).padStart(2, "0")}:
          {String(seconds % 60).padStart(2, "0")}
        </div>
        <div className="bv-flex">
          <button
            className="bv-btn"
            onClick={() =>
              update(
                seconds || timer.length,
                !running,
                timer.length,
                mode,
                Date.now(),
              )
            }
          >
            {running ? (
              <IconPlayerPauseFilled size={14} />
            ) : (
              <IconPlayerPlayFilled size={14} />
            )}
            {running
              ? "Pause"
              : seconds === timer.length
                ? "Start focus"
                : seconds
                  ? "Resume"
                  : "Start again"}
          </button>
          <button
            className="bv-icon"
            aria-label="Reset timer"
            onClick={() => update(timer.length)}
          >
            <IconRotateClockwise size={19} />
          </button>
        </div>
        <details className="bv-focus-history">
          <summary>
            {history.filter((s) => s.mode === "Focus").length} focus sessions in
            this tab
          </summary>
          {history.length ? (
            <ul>
              {history.slice(0, 8).map((s) => (
                <li key={s.end}>
                  {s.mode} · {Math.round(s.length / 60)} min ·{" "}
                  {new Date(s.end).toLocaleTimeString([], {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </li>
              ))}
            </ul>
          ) : (
            <p>Completed sessions will appear here.</p>
          )}
        </details>
      </div>
    </section>
  );
}
