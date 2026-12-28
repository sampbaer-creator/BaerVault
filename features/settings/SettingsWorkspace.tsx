"use client";

import { UserProfile } from "@clerk/nextjs";
import { AfterHydration } from "@/components/shared/AfterHydration";
import { IconShieldLock } from "@tabler/icons-react";
import { PreferencesPanel } from "./PreferencesPanel";
import { InstallPwaCard } from "@/components/shared/InstallPwaCard";
import styles from "./SettingsWorkspace.module.css";

export function SettingsWorkspace() {
  return (
    <div className={styles.page}>
      <header className="workspace-heading"><div><h1>Settings</h1>
        <p>Manage display preferences, formatting, and account security.</p></div>
      </header>
      <div className={styles.layout}>
        <nav aria-label="Settings sections">
          <a href="#theme">Theme</a>
          <a href="#formatting">Formatting</a>
          <a href="#account">Account</a>
        </nav>
        <div className={styles.sections}>
          <PreferencesPanel />
          <InstallPwaCard />
          <section id="account" aria-labelledby="account-title">
            <div className={styles.sectionHeading}>
              <span>
                <IconShieldLock size={18} aria-hidden="true" />
              </span>
              <div>
                <h2 id="account-title">Account and security</h2>
                <p>Manage your profile, login methods, password, and MFA.</p>
              </div>
            </div>
            <div className={styles.clerk}>
              <AfterHydration><UserProfile routing="hash" /></AfterHydration>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
