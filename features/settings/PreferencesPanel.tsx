"use client";
import { motion, useReducedMotion } from "motion/react";
import { useId } from "react";
import { navigationSpring } from "@/lib/ui/motion";

import { IconCurrencyDollar, IconMoonStars } from "@tabler/icons-react";

import { usePreferences } from "@/components/preferences/PreferencesProvider";
import styles from "./SettingsWorkspace.module.css";

export function PreferencesPanel() {
  const { preferences, update } = usePreferences();
  return (
    <>
      <section id="theme" aria-labelledby="theme-title">
        <div className={styles.sectionHeading}>
          <span>
            <IconMoonStars size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 id="theme-title">Theme</h2>
            <p>Match your device or choose a fixed appearance.</p>
          </div>
        </div>
        <Field
          label="Display mode"
          description="Use your device setting, light mode, or dark mode."
        >
          <Segment
            value={preferences.theme}
            options={["system", "light", "dark"]}
            onChange={(theme) =>
              update({ theme: theme as typeof preferences.theme })
            }
          />
        </Field>
        <Field
          label="Atmosphere"
          description="Live lighting and particles, a still material finish, or the original appearance. Your device’s accessibility settings are always respected."
        >
          <Segment
            value={preferences.atmosphere}
            options={["live", "still", "off"]}
            onChange={(atmosphere) =>
              update({
                atmosphere: atmosphere as typeof preferences.atmosphere,
              })
            }
          />
        </Field>
      </section>
      <section id="planner-preferences">
        <div className={styles.sectionHeading}>
          <div>
            <h2>Planner</h2>
            <p>Make BaerVault fit your routine on this device.</p>
          </div>
        </div>
        <Field label="Open Day to">
          <select
            aria-label="Open Day to"
            value={preferences.defaultDay}
            onChange={(e) =>
              update({
                defaultDay: e.target.value as typeof preferences.defaultDay,
              })
            }
          >
            {["Today", "Tasks", "Calendar", "Work", "Focus"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="First day of week">
          <Segment
            value={preferences.weekStart}
            options={["monday", "sunday"]}
            onChange={(v) =>
              update({ weekStart: v as typeof preferences.weekStart })
            }
          />
        </Field>
        <Field label="Household money on Today">
          <Segment
            value={preferences.showMoneyToday ? "show" : "hide"}
            options={["show", "hide"]}
            onChange={(v) => update({ showMoneyToday: v === "show" })}
          />
        </Field>
      </section>
      <section id="formatting" aria-labelledby="formatting-title">
        <div className={styles.sectionHeading}>
          <span>
            <IconCurrencyDollar size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 id="formatting-title">Regional formatting</h2>
            <p>Choose how values are displayed.</p>
          </div>
        </div>
        <Field
          label="Display currency"
          description="Used throughout budgets, accounts, and reports."
        >
          <select
            value={preferences.currency}
            onChange={(event) => update({ currency: event.target.value })}
          >
            <option value="USD">USD — US Dollar</option>
            <option value="CAD">CAD — Canadian Dollar</option>
            <option value="EUR">EUR — Euro</option>
            <option value="GBP">GBP — British Pound</option>
          </select>
        </Field>
        <p className={styles.note}>
          This changes display formatting, not exchange rates.
        </p>
      </section>
    </>
  );
}

function Field({
  label,
  description,
  icon,
  children,
}: {
  label: string;
  description?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.field}>
      <span className={styles.fieldCopy}>
        {icon ? <i aria-hidden="true">{icon}</i> : null}
        <span>
          <strong>{label}</strong>
          {description ? <small>{description}</small> : null}
        </span>
      </span>
      {children}
    </div>
  );
}

function Segment({
  value,
  options,
  onChange,
}: {
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  const reduced = useReducedMotion();
  return (
    <div className={styles.segment}>
      {options.map((option) => (
        <button
          type="button"
          key={option}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
        >
          {value === option ? (
            <motion.i
              aria-hidden="true"
              className={styles.segmentIndicator}
              layoutId={id}
              transition={reduced ? { duration: 0 } : navigationSpring}
            />
          ) : null}
          <span>{option}</span>
        </button>
      ))}
    </div>
  );
}
