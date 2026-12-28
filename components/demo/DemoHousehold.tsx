import styles from "./DemoHousehold.module.css";

export function DemoHousehold() {
  return (
    <div className={styles.page}>
      <div className={styles.banner}>
        <strong>Demo mode</strong>
        <span>Mock data · no sign-in · no database writes</span>
      </div>
      <header className="workspace-heading"><div>
        <h1>Household</h1>
        <p>See how a shared Clerk household appears in BaerVault.</p></div>
      </header>
      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>Members</h2>
          <div className={styles.row}>
            <span>Sam</span>
            <strong>Organizer</strong>
          </div>
          <div className={styles.row}>
            <span>Bailey</span>
            <strong>Member</strong>
          </div>
        </section>
        <section className={styles.card}>
          <h2>Spent by member this month</h2>
          <div className={styles.row}><span>Sam</span><strong>$1,984.72</strong></div>
          <div className={styles.row}><span>Bailey</span><strong>$1,245.61</strong></div>
          <p className={styles.note}>Synthetic demo totals. Some imported transactions have no creator attribution.</p>
        </section>
        <section className={styles.card}>
          <h2>Sharing</h2>
          <p>
            Both members see the same budgets, income, accounts, and holdings
            in the authenticated application.
          </p>
          <p className={styles.note}>
            This public demo has no real members and never contacts Clerk or
            Supabase.
          </p>
        </section>
      </div>
    </div>
  );
}
