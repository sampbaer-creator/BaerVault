import { SignUp } from "@clerk/nextjs";
import { AfterHydration } from "@/components/shared/AfterHydration";
import Link from "next/link";

import { Atmosphere } from "@/features/appearance/Atmosphere";
import styles from "../../auth.module.css";
import { Illustration } from "@/components/ui/Illustration";

export default function SignUpPage() {
  return (
    <main className={`${styles.page} bv-stage`}>
      <Atmosphere minimal />
      <Link className={styles.brand} href="/">BaerVault</Link>
      <div className={styles.authCard}>
        <p className={styles.step}>Step 1 of 2</p>
        <AfterHydration><SignUp forceRedirectUrl="/onboarding" signInUrl="/sign-in" /></AfterHydration>
      </div>
      <p className={styles.footer}>Plan your days and manage your household budget.</p>
      <aside className={styles.illustration} aria-hidden="true"><Illustration name="onboarding-household" width={420} height={280} /></aside>
    </main>
  );
}
