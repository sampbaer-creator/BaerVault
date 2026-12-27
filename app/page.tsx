import Link from "next/link";
import { IconArrowRight } from "@tabler/icons-react";
import { BaerVaultLogo } from "@/components/brand/BaerVaultLogo";
import { TrackedLink } from "@/components/shared/TrackedLink";
import { ThemeToggle } from "@/features/planner/Frame";
import { DaySample, Explore, CaptureSample } from "@/features/planner/Preview";
import styles from "./page.module.css";
import { Atmosphere } from "@/features/appearance/Atmosphere";

export default function Welcome() {
  return (
    <main className={"bv-site " + styles.site}>
      <Atmosphere minimal />
      <header className="bv-top">
        <Link href="/">
          <BaerVaultLogo />
        </Link>
        <nav>
          <a href="#product">Planner</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">Questions</a>
        </nav>
        <div className="bv-tools">
          <ThemeToggle />
          <Link href="/sign-in">Sign in</Link>
          <Link className="bv-btn" href="/sign-up">
            Get started
          </Link>
        </div>
      </header>
      <section className={styles.hero}>
        <div>
          <h1>
            Plan your day.
            <br />
            <span>Share the little things.</span>
          </h1>
          <p>
            Your calendar, routines and notes, alongside the groceries, goals
            and budget you share at home.
          </p>
          <div className="bv-flex">
            <TrackedLink
              className="bv-btn"
              href="/demo"
              event="cta_click"
              eventProps={{ placement: "hero", label: "explore_demo" }}
            >
              Try the planner <IconArrowRight size={18} />
            </TrackedLink>
            <TrackedLink
              href="/sign-up"
              event="cta_click"
              eventProps={{ placement: "hero", label: "create_account" }}
            >
              Create account
            </TrackedLink>
          </div>
          <small>Free during early access. No card required.</small>
        </div>
        <DaySample />
      </section>
      <section id="product" className={styles.product}>
        <h2>Make room for the whole day.</h2>
        <Explore />
      </section>
      <CaptureSample />
      <section id="pricing" className={styles.price}>
        <div>
          <h2>Free during early access.</h2>
          <p>
            One household, all five sections. Start with a shopping list or set
            your first monthly budget.
          </p>
        </div>
        <Link className="bv-btn" href="/sign-up">
          Get started <IconArrowRight size={18} />
        </Link>
      </section>
      <section id="faq" className={styles.faq}>
        <h2>Before you start</h2>
        {[
          [
            "Can I try it without signing in?",
            "Yes. The demo uses sample records that reset when you reload. You can try planning a meal, checking off tasks and entering a purchase.",
          ],
          [
            "What can my household see?",
            "Household members share meals, groceries, budgets, accounts and financial goals. Your schedule, routines, notebook and vision cards are private to you.",
          ],
          [
            "Do I need to connect a bank?",
            "No. You can enter purchases manually. If you choose to connect accounts, BaerVault uses Plaid.",
          ],
          [
            "Does checking off groceries change my budget?",
            "Only saved purchases change spending. When you finish shopping, choose Record purchase and confirm the amount in Budget.",
          ],
          [
            "How is access managed?",
            "Clerk handles sign-in and household membership. Database policies restrict shared records to your household and personal planner items to their owner.",
          ],
        ].map(([q, a], i) => (
          <details key={q} id={i === 4 ? "security" : undefined}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <footer className="bv-top">
        <BaerVaultLogo />
        <Link href="/demo">Explore the demo →</Link>
      </footer>
    </main>
  );
}
