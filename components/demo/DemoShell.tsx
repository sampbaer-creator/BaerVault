"use client";
import { MoreMenu } from "@/components/layout/MoreMenu";

import {

  IconChevronDown,
  IconPlus,
  IconX,
} from "@tabler/icons-react";
import { BaerVaultLogo } from "@/components/brand/BaerVaultLogo";
import Link from "next/link";
import { PurchaseLink } from "@/components/ui/PurchaseLink";
import { motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";

import styles from "./DemoShell.module.css";
import { useMobilePageSwipe } from "@/components/layout/useMobilePageSwipe";
import { pageTitles, primaryNavigation } from "@/components/layout/navigation";
import { ProfileMenu } from "@/components/ui/ProfileMenu";

const mobileLinks = primaryNavigation.map((item) => ({
  ...item,
  href: item.href === "/dashboard" ? "/demo" : `/demo${item.href}`,
}));
const bottomLinks = mobileLinks.filter(({ href }) => href !== "/demo/household");

const accountGroups = [
  { label: "Credit cards", accounts: [["BaerVault Card", "$552"], ["Everyday Visa", "$0"]] },
  { label: "Cash", accounts: [["Household checking", "$8,420"], ["Emergency savings", "$12,600"]] },
  { label: "Investments", accounts: [["Joint brokerage", "$17,817"], ["Retirement", "$21,603"]] },
] as const;

export function DemoShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();
  const mainRef = useRef<HTMLElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);
  const previousPathname = useRef(pathname);
  const [mobileScrolled, setMobileScrolled] = useState(false);
  const swipe = useMobilePageSwipe(pathname, true);

  useEffect(() => {
    if (previousPathname.current !== pathname) {
      mainRef.current?.focus();
      previousPathname.current = pathname;
    }
  }, [pathname]);

  useEffect(() => {
    const update = () => setMobileScrolled(window.scrollY > 10);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  useEffect(() => {
    const nav = mobileNavRef.current;
    const active = nav?.querySelector<HTMLElement>("[aria-current='page']");
    if (nav && active) {
      const center = () => { nav.scrollLeft = active.offsetLeft - nav.clientWidth / 2 + active.clientWidth / 2; };
      requestAnimationFrame(center);
      const timer = window.setTimeout(center, 120);
      return () => window.clearTimeout(timer);
    }
  }, [pathname]);

  return (
    <div className={`${styles.shell} ${mobileScrolled ? styles.mobileScrolled : ""}`}>
      <a className={styles.skipLink} href="#demo-main-content">
        Skip to main content
      </a>
      <div className={styles.demoModeBar}><strong>Demo</strong><Link href="/" aria-label="Exit demo"><IconX size={24}/></Link></div>
      <aside className={styles.sidebar}>
        <div
          className={`${styles.sidebarGlass} liquid-gl-pane`}
          aria-hidden="true"
        />
        <Link className={styles.brand} href="/">
          <BaerVaultLogo />
        </Link>
        <div className={styles.demoBadge}>Interactive demo</div>
        <nav>
          {mobileLinks.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={pathname === href ? styles.active : undefined}
            >
              <Icon size={18} aria-hidden="true" />
              {label}

            </Link>
          ))}
        </nav>
        <div className={styles.accountRail} role="region" aria-label="Demo accounts">
          {accountGroups.map((group) => (
            <section key={group.label}>
              <h2><IconChevronDown size={12} aria-hidden="true" />{group.label}</h2>
              {group.accounts.map(([name, balance]) => (
                <Link href="/demo/accounts" key={name}>
                  <i aria-hidden="true" />
                  <span>{name}</span>
                  <strong>{balance}</strong>
                </Link>
              ))}
            </section>
          ))}
        </div>
        <div className={styles.sidebarFooter}>
          <strong>Demo Household</strong>
          <small>Sample data · resets on reload</small>
          <Link href="/sign-up">Create your household</Link>
        </div>
      </aside>
      <div className={styles.content}>
        <header>
          <span className={styles.mobileMark}><ProfileMenu demo /></span>
          <div className={styles.headerCopy}>
            <div className={styles.phoneBrand}><BaerVaultLogo /></div>
            <strong className={styles.desktopTitle}>{pageTitles[pathname.slice(5)] ?? "Home"}</strong>
            <small>Explore BaerVault without signing in</small>
          </div>
          <span className={styles.desktopHeaderActions}><PurchaseLink className={styles.createAccount} href="/demo/budget?add=purchase"><IconPlus size={16} aria-hidden="true" /> Add purchase</PurchaseLink><Link className={styles.createAccount} href="/sign-up">Create account</Link><ProfileMenu demo /></span>
        </header>
        <main id="demo-main-content" ref={mainRef} tabIndex={-1} onPointerDown={swipe.onPointerDown} onPointerMove={swipe.onPointerMove} onPointerUp={swipe.onPointerUp} onPointerCancel={swipe.onPointerCancel}>
          {children}
        </main>
      </div>
      <nav ref={mobileNavRef} className={styles.mobileNav} aria-label="Demo mobile navigation">
        {bottomLinks.map(({ href, label, icon: Icon }, index) => index === 3 ? <MoreMenu key={href} demo active={pathname === href || pathname === "/demo/settings" || pathname === "/demo/household"}/> : <Fragment key={href}>
          {index === 2 && <PurchaseLink className={styles.mobileAdd} href="/demo/budget?add=purchase" aria-label="Add purchase"><IconPlus size={24} aria-hidden="true" /></PurchaseLink>}
          <Link
            href={href}
            prefetch={pathname === href ? false : undefined}
            className={pathname === href ? styles.active : undefined}
            aria-current={pathname === href ? "page" : undefined}
          >
            {pathname === href && (
              <motion.span
                aria-hidden="true"
                className={styles.mobileActiveIndicator}
                layoutId="demo-mobile-active-tab"
                transition={reduceMotion ? { duration: 0 } : { type: "spring", duration: 0.5, bounce: 0.2 }}
              />
            )}
            <Icon size={19} aria-hidden="true" />
            <small>{label}</small>

          </Link>
        </Fragment>)}
      </nav>
    </div>
  );
}
