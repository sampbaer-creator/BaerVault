"use client";
import { useState } from "react";
import Link from "next/link";
import { IconArrowRight, IconCheck } from "@tabler/icons-react";
import { Stones } from "./Stones";
import { areas, plannerHref } from "./Frame";
import styles from "@/app/page.module.css";

export function DaySample() {
  const [tasks, set] = useState([true, true, false, false]);
  const count = tasks.filter(Boolean).length;
  return (
    <div className={styles.sample} aria-label="Interactive sample day">
      <Stones active={tasks} />
      <div className={styles.lines}>
        {["Morning walk", "Budget review", "Groceries", "Dinner out"].map(
          (t, i) => (
            <button
              key={t}
              aria-pressed={tasks[i]}
              onClick={() => set(tasks.map((v, j) => (i === j ? !v : v)))}
            >
              <i>{tasks[i] && <IconCheck size={16} />}</i>
              <span>
                {t}
                <small>{["Health", "Budget", "Home", "Calendar"][i]}</small>
              </span>
            </button>
          ),
        )}
      </div>
      <span className="sr-only" aria-live="polite">
        {count} of 4 complete
      </span>
    </div>
  );
}
const samples = [
  [
    "From morning to evening",
    "Give appointments and tasks a place on your calendar. Start a timer when you need a little room to focus.",
    "Morning walk",
    "07:30",
    "Project review",
    "09:00",
    "Focus session",
    "25 min",
  ],
  [
    "A rhythm you can keep",
    "Set up recurring habits, plan workouts and see which routines you finished each day.",
    "Water",
    "Done",
    "Evening run",
    "17:30",
    "Read",
    "20 min",
  ],
  [
    "Dinner starts with a list",
    "Add ingredients from a meal to the household list. Record the receipt when you get home.",
    "Lemon pasta",
    "Dinner",
    "Oat milk",
    "Picked up",
    "Sourdough",
    "To buy",
  ],
  [
    "See what’s left",
    "Plan by category, review purchases, track your investments and set savings goals together.",
    "Groceries",
    "$600",
    "Dining",
    "$250",
    "Transport",
    "$300",
  ],
  [
    "A place for your ideas",
    "Write a private note, save a vision card or find a weekend plan with search.",
    "Weekend plans",
    "Note",
    "A week in the Alps",
    "Vision",
    "Books to read",
    "Note",
  ],
];
export function Explore() {
  const [index, choose] = useState(0);
  const [heading, desc, ...pairs] = samples[index];
  const current = areas[index];
  return (
    <>
      <div className={styles.selector}>
        {areas.map(({ label, icon: Icon }, i) => (
          <button
            key={label}
            aria-pressed={i === index}
            onClick={() => choose(i)}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
      </div>
      <div className={styles.example}>
        <div>
          <h3>{heading}</h3>
          <p>{desc}</p>
          <Link
            href={
              index === 3 ? "/demo/money" : plannerHref(true, current.views[0])
            }
          >
            Explore {current.label} <IconArrowRight size={16} />
          </Link>
        </div>
        <div className="bv-card">
          {[0, 2, 4].map((n) => (
            <div key={n}>
              <span>{pairs[n]}</span>
              <strong>{pairs[n + 1]}</strong>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export function CaptureSample() {
  const [stage, setStage] = useState(0);
  return (
    <section className={styles.captureSample}>
      <div>
        <h2>
          One sentence.
          <br />
          Two things planned.
        </h2>
        <p>
          Use a single line to plan your day and update the household list.
          Check who can see each item before you save.
        </p>
      </div>
      <div className="bv-card" aria-live="polite">
        <small>Quick capture · Example</small>
        <p>Walk tomorrow at 7 am, buy oat milk</p>
        {stage > 0 && (
          <>
            <div>
              <strong>Walk</strong>
              <small>Tomorrow at 7 am · Private</small>
            </div>
            <div>
              <strong>Oat milk</strong>
              <small>Groceries · Household</small>
            </div>
          </>
        )}
        {stage === 2 && (
          <p>
            <IconCheck size={17} /> Added to this example only.
          </p>
        )}
        <button className="bv-btn" onClick={() => setStage((stage + 1) % 3)}>
          {["Review example", "Confirm both", "Try again"][stage]}
        </button>
      </div>
    </section>
  );
}
