"use client";

import { reviewSourceLabel, type ReviewSource } from "@/lib/helpers/spendingReview";
import { findAdviceTarget } from "@/lib/helpers/budgetAdvice";

import { Drawer } from "@mantine/core";
import { useServerSnapshotState } from "@/lib/hooks/useServerSnapshotState";
import { useMediaQuery } from "@mantine/hooks";
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconChevronRight,
  IconEdit,
  IconPlus,
  IconReceipt,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import * as realActions from "./actions";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { SwipeActionRow } from "@/components/shared/SwipeActionRow";
import { useCurrencyFormatter } from "@/components/preferences/PreferencesProvider";

import {
  categoryActual,
  categoryRemaining,
  netSavings,
  totalIncome,
  totalPlanned,
  totalSpending,
  type BudgetCategory,
  type BudgetMonth,
  type Purchase,
} from "@/lib/demo/finance";

import styles from "./BudgetsWorkspace.module.css";
import { budgetPacePercent, isSpendingAheadOfPace } from "@/lib/helpers/budgetPace";
import { invalidateMobileShell } from "@/lib/helpers/mobileShell";
import { SHELL_QUICK_ADD_EVENT, type ShellQuickAddAction } from "@/lib/helpers/shellQuickAdd";
import { offsetMonth, withMonth } from "@/lib/helpers/monthSelection";
import { parseBudgetAmount } from "@/lib/helpers/budgetAmounts";
import { QuickAddSheet, type QuickPurchaseDraft } from "@/components/ui/QuickAddSheet";

type BudgetAccountOption = {
  id: string;
  name: string;
  institution: string;
  type: string;
};

const now = new Date();
const today = [
  now.getFullYear(),
  String(now.getMonth() + 1).padStart(2, "0"),
  String(now.getDate()).padStart(2, "0"),
].join("-");
const emptyPurchase: Pick<QuickPurchaseDraft, "amount" | "description" | "date" | "accountId"> = {
  amount: "",
  description: "",
  date: today,
  accountId: "",
};

const popularCategoryGroups = [
  { label: "Housing", color: "#168cf4", categories: ["Rent / Mortgage", "Utilities", "Internet", "Home Maintenance"] },
  { label: "Food", color: "#ff650f", categories: ["Groceries", "Restaurants", "Coffee"] },
  { label: "Transportation", color: "#c5aa12", categories: ["Gas", "Car Payment", "Insurance", "Maintenance", "Parking"] },
  { label: "Personal", color: "#bd0ee5", categories: ["Clothing", "Haircuts", "Shopping", "Personal Care"] },
  { label: "Entertainment", color: "#d20d18", categories: ["Movies", "Games", "Streaming", "Activities"] },
  { label: "Health", color: "#1c5c91", categories: ["Medical", "Dental", "Pharmacy", "Gym"] },
  { label: "Financial", color: "#3678f5", categories: ["Savings", "Investing", "Debt Payments"] },
  { label: "Travel", color: "#1c5c91", categories: ["Flights", "Hotels", "Vacation Spending"] },
  { label: "Other", color: "#7d20ef", categories: ["Gifts", "Donations", "Pets", "Education", "Childcare", "Miscellaneous", "Uncategorized"] },
] as const;

function categoryEmoji(name: string) {
  const normalized = name.toLowerCase();
  const icons: Record<string, string> = {
    "rent / mortgage": "🏡", housing: "🏠", utilities: "💡", internet: "📶", "home maintenance": "🛠️",
    groceries: "🥑", restaurants: "🍔", dining: "🍽️", coffee: "☕",
    gas: "⛽", "gas & transport": "🚙", "car payment": "🚗", insurance: "🛡️", maintenance: "🔧", parking: "🅿️",
    clothing: "👕", haircuts: "💇", shopping: "🛍️", "personal care": "🧴", "personal & home": "✨",
    movies: "🎬", games: "🎮", streaming: "📺", subscriptions: "🎵", activities: "🎳", entertainment: "🎟️",
    medical: "🩺", dental: "🦷", pharmacy: "💊", gym: "🏋️",
    savings: "🐷", investing: "📈", "debt payments": "💳",
    flights: "✈️", hotels: "🏨", "vacation spending": "🏖️",
    gifts: "🎁", donations: "🤝", pets: "🐾", education: "🎓", childcare: "🧸", miscellaneous: "🧩", uncategorized: "❓",
  };
  if (icons[normalized]) return icons[normalized];
  return "💳";
}

type BudgetAdvice = import("@/lib/helpers/budgetAdvice").BudgetAdvice;
type BudgetAdviceResult = { ok: true; data: BudgetAdvice } | { ok: false; error: string };
type BudgetActions=Pick<typeof realActions,"addCategoryAction"|"deleteBudgetCategoryAction"|"deleteBudgetEntryAction"|"saveBudgetEntryAction"|"updateBudgetCategoryAction"> & {
  getBudgetAdviceAction?: (input: { year: number; month: number; monthsBack?: number; source?: ReviewSource }) => Promise<BudgetAdviceResult>;
};
export function BudgetsWorkspace({ initialBudget, accounts = [], actions=realActions, showAdviceBanner = false, members = [] }: { initialBudget: BudgetMonth & { year: number; monthNumber: number }; accounts?: BudgetAccountOption[]; actions?:BudgetActions; showAdviceBanner?: boolean; members?: Array<{ userId: string; name: string; imageUrl: string }> }) {
  const currency=useCurrencyFormatter();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const accountsPath = pathname.startsWith("/demo") ? "/demo/accounts" : "/accounts";
  const isMobile = useMediaQuery("(max-width: 47.999rem)");
  const [categories, setCategories] = useServerSnapshotState<BudgetCategory[]>(initialBudget.categories);
  const memberMap = useMemo(() => new Map(members.map((member) => [member.userId, member])), [members]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get("category"));
  const [undoId, setUndoId] = useState<string | null>(null);
  const defaultDate = () => {
    const local = new Date().toLocaleDateString("sv-SE");
    const prefix = initialBudget.year + "-" + String(initialBudget.monthNumber).padStart(2, "0");
    if (pathname.startsWith("/demo") && prefix === "2026-08") return "2026-08-20";
    return local.startsWith(prefix) ? local : prefix + "-01";
  };
  const [quickDraft, setQuickDraft] = useState<QuickPurchaseDraft>({ ...emptyPurchase, date: defaultDate(), categoryId: searchParams.get("from")==="groceries" ? categories.find(c=>/grocer/i.test(c.name))?.id ?? "" : "" });
  const quickOpen = searchParams.get("add") === "purchase";
  const categoryOpen = searchParams.get("add") === "category";
  const [editingPurchaseId, setEditingPurchaseId] = useState<string | null>(null);
  const [showPurchaseForm, setShowPurchaseForm] = useState(false);
  const linkedCategory = categories.find(c => c.id === selectedId);
  const [plannedDraft, setPlannedDraft] = useState(linkedCategory?.plannedAmount.toString() ?? "");
  const [editingPlanned, setEditingPlanned] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState({ name: "", plannedAmount: "" });
  const [categoryNameDraft, setCategoryNameDraft] = useState(linkedCategory?.name ?? "");
  const [pendingDelete, setPendingDelete] = useState<{ kind: "entry" | "category"; id: string; label: string } | null>(null);
  const [reviewSource, setReviewSource] = useState<ReviewSource>("ledger");
  const [historyMonths, setHistoryMonths] = useState(6);
  const [advice, setAdvice] = useState<BudgetAdvice | null>(null);
  const [adviceLoading, setAdviceLoading] = useState(false);
  const [adviceError, setAdviceError] = useState("");
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [applyingAdvice, setApplyingAdvice] = useState<string | null>(null);

  useEffect(() => {
    const openCategory = (event: Event) => {
      if ((event as CustomEvent<ShellQuickAddAction>).detail === "category") {
        setAddingCategory(true);
      }
    };
    window.addEventListener(SHELL_QUICK_ADD_EVENT, openCategory);
    return () => window.removeEventListener(SHELL_QUICK_ADD_EVENT, openCategory);
  }, []);


  const month = useMemo(() => ({ ...initialBudget, categories }), [categories, initialBudget]);
  const selected = categories.find((category) => category.id === selectedId) ?? null;
  const income = totalIncome(month);
  const planned = totalPlanned(month);
  const spending = totalSpending(month);
  const remaining = planned - spending;
  const used = planned > 0 ? Math.round(spending / planned * 100) : 0;
  const spendingBreakdown = [...categories].map(category => ({ id: category.id, name: category.name, actual: categoryActual(category) })).filter(category => category.actual > 0).sort((a, b) => b.actual - a.actual);
  const topSpending = spendingBreakdown.slice(0, 5);
  const otherSpending = spendingBreakdown.slice(5).reduce((sum, category) => sum + category.actual, 0);
  const savings = netSavings(month);
  const recentCategories = useMemo(() => [...categories].sort((a, b) => {
    const latest = (category: BudgetCategory) => category.purchases.reduce((date, purchase) => purchase.date > date ? purchase.date : date, "");
    return latest(b).localeCompare(latest(a)) || a.name.localeCompare(b.name);
  }), [categories]);

  function openMonth(offset: number) {
    const target = offsetMonth({ year: initialBudget.year, month: initialBudget.monthNumber }, offset);
    if (target.year >= 2000 && target.year <= 2200) router.push(withMonth(pathname, target));
  }

  function openCategory(category: BudgetCategory) {
    setError("");
    setSelectedId(category.id);
    setPlannedDraft(category.plannedAmount.toString());
    setCategoryNameDraft(category.name);
    setEditingPlanned(false);
    setShowPurchaseForm(false);
    setEditingPurchaseId(null);
    setQuickDraft({ ...emptyPurchase, date: defaultDate(), categoryId: category.id });
  }

  function refreshLedger() {
    if (pathname.startsWith("/demo")) return;
    router.refresh();
    invalidateMobileShell();
  }

  function closeQuickAdd() {
    const query = new URLSearchParams(searchParams.toString());
    query.delete("add");
    query.delete("from");
    window.history.replaceState(null, "", pathname + (query.size ? "?" + query : ""));
  }

  function closeCategoryForm() {
    setAddingCategory(false);
    setError("");
    if (categoryOpen) closeQuickAdd();
  }

  function closeCategory() {
    setSelectedId(null);
    setError("");
    if (searchParams.has("category")) {
      const query = new URLSearchParams(searchParams.toString());
      query.delete("category");
      window.history.replaceState(null, "", pathname + (query.size ? "?" + query : ""));
    }
  }

  async function savePurchase(category: BudgetCategory, draft: Pick<QuickPurchaseDraft, "amount" | "description" | "date" | "accountId">, editingId: string | null, quick = false) {
    if (saving) return;
    const amount = parseBudgetAmount(draft.amount, false);
    if (amount === null) { setError("Enter a valid purchase amount."); return; }
    const description = draft.description.trim() || category.name;
    const previous = categories;
    const temporaryId = editingId ?? "pending-new-entry";
    const accountId = draft.accountId || null;
    const accountName = accounts.find((account) => account.id === accountId)?.name ?? null;
    setCategories((current) => current.map((item) => item.id === category.id ? {
      ...item,
      purchases: editingId
        ? item.purchases.map((purchase) => purchase.id === editingId ? { ...purchase, amount, description, date: draft.date, accountId, accountName } : purchase)
        : [{ id: temporaryId, amount, description, date: draft.date, accountId, accountName }, ...item.purchases],
    } : item));
    setSaving(true); setError("");
    const result = await actions.saveBudgetEntryAction({ id: editingId ?? undefined, categoryId: category.id, description, amount, date: draft.date, accountId }).catch(() => ({ ok: false as const, error: "Could not save. Check your connection and try again." }));
    setSaving(false);
    if (!result.ok) { setCategories(previous); setError(result.error); return; }
    if (!editingId) setUndoId(result.data.id);
    if (!editingId) setCategories((current) => current.map((item) => item.id === category.id ? { ...item, purchases: item.purchases.map((purchase) => purchase.id === temporaryId ? { ...purchase, id: result.data.id } : purchase) } : item));
    if (quick) { setQuickDraft({ ...emptyPurchase, date: defaultDate(), categoryId: "" }); closeQuickAdd(); }
    setEditingPurchaseId(null);
    setShowPurchaseForm(false);
    refreshLedger();
  }

  async function undoPurchase(id: string) {
    if (saving) return;
    setSaving(true);
    const result = await actions.deleteBudgetEntryAction(id).catch(() => ({ok:false as const, error:"Unable to undo. Try again."}));
    setSaving(false);
    if (!result.ok) { setError(result.error); return; }
    setCategories(current => current.map(category => ({...category, purchases:category.purchases.filter(item => item.id !== id)})));
    setUndoId(null);
    refreshLedger();
  }

  async function submitQuickPurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const category = categories.find((item) => item.id === quickDraft.categoryId);
    if (category) await savePurchase(category, quickDraft, editingPurchaseId, true);
  }

  function editPurchase(purchase: Purchase) {
    setQuickDraft({ amount: purchase.amount.toString(), description: purchase.description, date: purchase.date, accountId: purchase.accountId ?? "", categoryId: selectedId ?? "" });
    setEditingPurchaseId(purchase.id);
    setShowPurchaseForm(true);
  }

  async function savePlanned() {
    if (saving || !selected) return;
    const value = parseBudgetAmount(plannedDraft);
    const name = categoryNameDraft.trim();
    if (value === null || !name || name.length > 80) {
      setError("Enter a category name and a valid planned amount.");
      return;
    }
    setSaving(true);
    setError("");
    const result = await actions.updateBudgetCategoryAction(selected.id, name, value)
      .catch(() => ({ ok: false as const, error: "Could not save the category. Try again." }));
    setSaving(false);
    if (!result.ok) { setError(result.error); return; }
    setCategories(current => current.map(category => category.id === selected.id ? { ...category, name, plannedAmount: value } : category));
    setEditingPlanned(false);
    refreshLedger();
  }

  async function confirmDelete() {
    if (!pendingDelete || saving) return;
    setSaving(true); setError("");
    const result = await (pendingDelete.kind === "entry" ? actions.deleteBudgetEntryAction(pendingDelete.id) : actions.deleteBudgetCategoryAction(pendingDelete.id)).catch(() => ({ ok: false as const, error: "Could not delete. Try again." }));
    setSaving(false);
    if (!result.ok) { setError(result.error); return; }
    if (pendingDelete.kind === "entry") setCategories((current) => current.map((category) => ({ ...category, purchases: category.purchases.filter((purchase) => purchase.id !== pendingDelete.id) })));
    else { setCategories((current) => current.filter((category) => category.id !== pendingDelete.id)); setSelectedId(null); }
    setPendingDelete(null); refreshLedger();
  }

  async function addCategory(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const plannedAmount = parseBudgetAmount(categoryDraft.plannedAmount || "0");
    const name = categoryDraft.name.trim();
    if (!name || name.length > 80 || plannedAmount === null) { setError("Enter a category name and a valid planned amount."); return; }
    setSaving(true); setError("");
    const result = await actions.addCategoryAction({ year: initialBudget.year, month: initialBudget.monthNumber, name, plannedAmount }).catch(() => ({ ok: false as const, error: "Could not add the category. Try again." }));
    setSaving(false);
    if (!result.ok) { setError(result.error); return; }
    setCategories((current) => [...current.filter((category) => category.id !== result.data.id), result.data]);
    setCategoryDraft({ name: "", plannedAmount: "" });
    closeCategoryForm();
    refreshLedger();
  }

  async function requestAdvice() {
    if (!actions.getBudgetAdviceAction || adviceLoading) return;
    setAdviceLoading(true);
    setAdviceError("");
    setAdvice(null);
    const result = await actions.getBudgetAdviceAction({ year: initialBudget.year, month: initialBudget.monthNumber, monthsBack: historyMonths, source: reviewSource }).catch(() => ({ ok: false as const, error: "Could not prepare the review. Try again." }));
    setAdviceLoading(false);
    if (!result.ok) {
      setAdviceError(result.error);
      return;
    }
    setAdvice(result.data);
  }

  async function applyAdvice(suggestion: BudgetAdvice["suggestions"][number]) {
    if (applyingAdvice) return;
    const name = suggestion.categoryName;
    const amount = Math.round(suggestion.suggestedAmount * 100) / 100;
    let existing;
    try { existing = findAdviceTarget(categories, suggestion); } catch {
      setAdviceError("Category identity changed or is ambiguous. Request a new review.");
      return;
    }
    const key = existing?.id ?? name.toLocaleLowerCase();
    setApplyingAdvice(key);
    setAdviceError("");

    if (existing) {
      const result = await actions.updateBudgetCategoryAction(existing.id, existing.name, amount).catch(() => ({ ok: false as const, error: "Could not apply the suggestion. Try again." }));
      if (!result.ok) {
        setAdviceError(result.error);
      } else {
        setCategories((current) => current.map((category) => category.id === existing.id ? { ...category, plannedAmount: amount } : category));
        refreshLedger();
      }
    } else {
      const result = await actions.addCategoryAction({ year: initialBudget.year, month: initialBudget.monthNumber, name, plannedAmount: amount }).catch(() => ({ ok: false as const, error: "Could not apply the suggestion. Try again." }));
      if (!result.ok) {
        setAdviceError(result.error);
      } else {
        setCategories((current) => [...current.filter((category) => category.id !== result.data.id), result.data]);
        refreshLedger();
      }
    }
    setApplyingAdvice(null);
  }

  function renderCategory(category: BudgetCategory) {
    const actual = categoryActual(category);
    const variance = categoryRemaining(category);
    const percent = category.plannedAmount ? Math.min((actual / category.plannedAmount) * 100, 100) : 0;
    const pacePercent = budgetPacePercent(initialBudget.year, initialBudget.monthNumber);
    const aheadOfPace = isSpendingAheadOfPace(actual, category.plannedAmount, pacePercent);
    return <SwipeActionRow key={category.id} onEdit={() => openCategory(category)} onDelete={() => setPendingDelete({kind:"category",id:category.id,label:category.name})}>
      <button className={styles.categoryRow} type="button" onClick={() => openCategory(category)} aria-haspopup="dialog" aria-expanded={selectedId === category.id}>
        <span className={styles.categoryName}><i aria-hidden="true">{categoryEmoji(category.name)}</i><span><strong>{category.name}</strong><small>{category.purchases.length} {category.purchases.length === 1 ? "purchase" : "purchases"}</small></span></span>
        <span className={styles.categoryProgress}>
          <span className={styles.progressTrack} aria-hidden="true" data-over={variance < 0}><b style={{ width: `${category.plannedAmount > 0 ? percent : actual > 0 ? 100 : 0}%` }} />{pacePercent !== null && category.plannedAmount > 0 && <span className={styles.paceMarker} style={{ left: `${pacePercent}%` }} />}</span>
          <span className={styles.progressStatus} data-over={variance < 0}>{variance < 0 ? `${currency.format(Math.abs(variance))} over` : `${currency.format(variance)} remaining`}{aheadOfPace && <small className={styles.paceWarning}>Ahead of usual pace</small>}</span>
        </span>
        <span className={styles.categoryAmount}><small>Spent</small><strong>{currency.format(actual)}</strong></span>
        <span className={styles.categoryAmount}><small>Planned</small><strong>{currency.format(category.plannedAmount)}</strong></span>
        <IconChevronRight className={styles.rowChevron} size={18} aria-hidden="true" />
      </button>
    </SwipeActionRow>;
  }

  return (
    <div className={styles.budget}>
      <header className={`${styles.intro} workspace-heading`}>
        <div><h1>Budget</h1><p>Plan your spending and see what is left this month.</p></div>
        <nav className={styles.monthBar} aria-label="Budget month navigation">
          <button type="button" aria-label="Previous month" disabled={initialBudget.year === 2000 && initialBudget.monthNumber === 1} onClick={() => openMonth(-1)}><IconArrowLeft size={18} aria-hidden="true" /></button>
          <strong>{initialBudget.month}</strong>
          <button type="button" aria-label="Next month" disabled={initialBudget.year === 2200 && initialBudget.monthNumber === 12} onClick={() => openMonth(1)}><IconArrowRight size={18} aria-hidden="true" /></button>
        </nav>
      </header>
      <section className={styles.summary} aria-labelledby="budget-summary-title">
        <div className={styles.summaryLead}>
          <span id="budget-summary-title">Budget remaining</span>
          <strong className={remaining < 0 ? styles.over : ""}>{currency.format(remaining)}</strong>
          <small>{remaining < 0 ? "Over your planned budget" : planned > 0 ? `${used}% of plan spent` : "No spending limit set"}</small>
          <div className={styles.summaryTrack} aria-hidden="true" data-over={remaining < 0}><b style={{ width: `${planned > 0 ? Math.min(used, 100) : spending > 0 ? 100 : 0}%` }} /></div>
        </div>
        <dl className={styles.summaryRail}>
          <div><dt>Planned</dt><dd>{currency.format(planned)}</dd></div>
          <div><dt>Spent</dt><dd>{currency.format(spending)}</dd></div>
          <div><dt>Income</dt><dd>{currency.format(income)}</dd></div>
          <div><dt>Income less spending</dt><dd className={savings < 0 ? styles.over : ""}>{currency.format(savings)}</dd></div>
        </dl>
      </section>

      {error && <p className={styles.formError} role="alert">{error}</p>}

      {actions.getBudgetAdviceAction && reviewSource === "ledger" && showAdviceBanner && !bannerDismissed && !advice && <aside className={styles.adviceBanner} role="status">
        <div><strong>Need a starting point?</strong><span>Use your recent spending history to draft this month&apos;s plan.</span></div>
        <div className={styles.adviceBannerActions}><button className={styles.primaryButton} type="button" onClick={requestAdvice} disabled={adviceLoading}>{adviceLoading ? "Preparing…" : "Review spending"}</button><button className={styles.dismissButton} type="button" onClick={() => setBannerDismissed(true)} aria-label="Dismiss spending forecast"><IconX size={16} /></button></div>
      </aside>}

      {actions.getBudgetAdviceAction && adviceError && <p className={styles.formError} role="alert">{adviceError}</p>}

      {actions.getBudgetAdviceAction && advice && <section className={styles.advicePanel} aria-labelledby="budget-advice-title">
        <div className={styles.adviceHeading}><div><span className={styles.adviceEyebrow}>{advice.review?.source === "bank" ? "Bank spending forecast" : "Spending forecast"}</span><h2 id="budget-advice-title">A practical starting point for {initialBudget.month}</h2></div><span className={styles.confidence}>Confidence: {advice.confidence}</span></div>
        {advice.review && <p>{advice.review.source === "bank" ? "Bank history review (estimated)" : "Ledger review"}: {advice.review.start} to {advice.review.end} (exclusive). {advice.review.monthsRecorded} of {advice.review.monthsRequested} months recorded; {advice.review.transactionCount} {advice.review.source === "bank" ? "posted outflows with estimated total" : "purchases totaling"} {currency.format(advice.review.total)}. Missing months are not treated as zero spending.</p>}
        {advice.insights && advice.insights.length > 0 && <div><h3>Spending insights</h3><ul>{advice.insights.map((insight, index) => <li key={index}>{insight}</li>)}</ul></div>}
        <p className={styles.adviceTip}>{advice.overallTip}</p>
        {advice.suggestions.length > 0 ? <div className={styles.adviceSuggestions}>{advice.suggestions.map((suggestion) => {
          const existing = categories.find((category) => category.name === suggestion.categoryName);
          const key = existing?.id ?? suggestion.categoryName.trim().toLocaleLowerCase();
          return <div className={styles.adviceSuggestion} key={key}><div><strong>{suggestion.categoryName}</strong>{suggestion.isNewCategory && <span>Proposed new category: approval required</span>}<span>{suggestion.rationale}</span></div><div className={styles.adviceSuggestionAction}><strong>{currency.format(suggestion.suggestedAmount)}</strong><button type="button" onClick={() => applyAdvice(suggestion)} disabled={Boolean(applyingAdvice)}>{applyingAdvice === key ? "Applying…" : "Apply"}</button></div></div>;
        })}</div> : <p className={styles.adviceEmpty}>No category changes were suggested from the available history.</p>}
        <p className={styles.adviceDisclaimer}>Statistical estimates can be inaccurate. Review each amount before applying; each Apply saves only the planned budget for that category.</p>
      </section>}

      <div className={styles.referenceGrid}>
        <section className={styles.sheet} aria-labelledby="categories-title">
          <div className={styles.sheetHeading}><div><h2 id="categories-title">Spending plan</h2><p>Open a category to edit its limit or see purchases.</p></div><button type="button" className={styles.secondaryButton} onClick={() => { setError(""); setAddingCategory(true); }}><IconPlus size={18} aria-hidden="true" />Add category</button></div>
          <div className={styles.rows}>
            {!categories.length && <div className={styles.emptyState}>No budget categories yet. Add your first category to start planning this month.</div>}
            {categories.map(renderCategory)}
          </div>
        </section>

        <aside className={styles.allocationPanel} aria-labelledby="spending-breakdown-title">
          <h2 id="spending-breakdown-title">Where it goes</h2>
          <p>Spending by category</p>
          {spending > 0 ? <ul className={styles.allocationLegend}>{[...topSpending, ...(otherSpending > 0 ? [{id: "other-spending", name: "Other categories", actual: otherSpending}] : [])].map(category => <li key={category.id}><div><span>{category.name}</span><strong>{currency.format(category.actual)}</strong></div><span className={styles.breakdownTrack} aria-hidden="true"><b style={{ width: `${category.actual / spending * 100}%` }} /></span></li>)}</ul> : <p className={styles.emptyState}>No spending recorded this month.</p>}
        </aside>
      </div>

      {actions.getBudgetAdviceAction && <details className={styles.advicePanel} aria-label="Monthly spending review"><summary>Monthly review & forecasts</summary>
        <div className={styles.reviewControls}><label htmlFor="review-source">Source </label>
        <select id="review-source" value={reviewSource} disabled={adviceLoading} onChange={(event) => { setReviewSource(event.target.value as ReviewSource); setAdvice(null); setAdviceError(""); }}>
          <option value="ledger">{reviewSourceLabel("ledger")}</option>
          <option value="bank">{reviewSourceLabel("bank")}</option>
        </select>
        <label htmlFor="review-history">Review history </label>
        <select id="review-history" value={historyMonths} disabled={adviceLoading} onChange={(event) => { setHistoryMonths(Number(event.target.value)); setAdvice(null); setAdviceError(""); }}>
          {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} prior {index === 0 ? "month" : "months"}</option>)}
        </select>
        </div>
        <p className={styles.adviceDisclaimer}>Only when you click Review spending, this source is analyzed on the server using statistical estimates, no data sent to OpenAI or any other model provider. Bank estimates exclude identified transfers and card payments; provider classification may be incomplete. This review does not mark transactions reviewed or modify budgets. Each proposed category requires individual approval with Apply.</p>
        <button type="button" className={styles.primaryButton} onClick={requestAdvice} disabled={adviceLoading}>{adviceLoading ? "Preparing review..." : "Review spending"}</button>
      </details>}
      {undoId && <div className="vault-toast" role="status">Purchase saved <button disabled={saving} onClick={() => undoPurchase(undoId)}>Undo</button><button aria-label="Dismiss" onClick={() => setUndoId(null)}>×</button></div>}
      <QuickAddSheet opened={quickOpen || showPurchaseForm} onClose={() => { setError(""); setShowPurchaseForm(false); setEditingPurchaseId(null); setQuickDraft({ ...emptyPurchase, date: defaultDate(), categoryId: "" }); closeQuickAdd(); }} onSubmit={submitQuickPurchase} draft={quickDraft} onChange={setQuickDraft} categories={recentCategories.map(({ id, name }) => ({ id, label: name }))} accounts={accounts.map(({ id, name }) => ({ id, label: name }))} secondary={[
        { label: "Add income", href: withMonth(`${pathname.startsWith("/demo") ? "/demo" : ""}/transactions?add=income`, {year: initialBudget.year, month: initialBudget.monthNumber}) },
        { label: "Transfer", href: `${accountsPath}?add=account-transfer` },
        { label: "Add account", href: `${accountsPath}?add=account` },
        { label: "Add goal", href: `${accountsPath}?tab=goals&add=goal` },
        { label: "Add category", href: withMonth(`${pathname}?add=category`, {year: initialBudget.year, month: initialBudget.monthNumber}) },
      ]} busy={saving} error={error} editing={Boolean(editingPurchaseId)} />

      <Drawer opened={Boolean(selected)} onClose={saving ? () => {} : closeCategory} position={isMobile ? "bottom" : "right"} size={isMobile ? "88%" : 440} radius={isMobile ? "18px 18px 0 0" : 0} title={selected?.name} closeButtonProps={{ "aria-label": "Close category" }} classNames={{ content: styles.drawer, header: styles.drawerHeader, body: styles.drawerBody, title: styles.drawerTitle }}>
        {selected && <div className={styles.categoryDetail}>
          {error && <p className={styles.formError} role="alert">{error}</p>}
          <label className={styles.categoryForm}>Category name<input required maxLength={80} value={categoryNameDraft} onChange={(event)=>setCategoryNameDraft(event.target.value)} /></label>
          <button type="button" className={styles.primaryButton} disabled={saving} onClick={() => void savePlanned()}>Save category changes</button>
          <div className={styles.detailTotals}>
            <div><span>Budget</span>{editingPlanned ? <div className={styles.inlineEdit}><span>{currency.formatToParts(0).find(part => part.type === "currency")?.value}</span><input aria-label="Planned budget amount" inputMode="decimal" value={plannedDraft} onChange={(e) => setPlannedDraft(e.target.value)} autoFocus /><button type="button" onClick={savePlanned} disabled={saving} aria-label="Save planned amount"><IconCheck size={17} /></button></div> : <button type="button" onClick={() => setEditingPlanned(true)}>{currency.format(selected.plannedAmount)}<IconEdit size={14} /></button>}</div>
            <div><span>Actual</span><strong>{currency.format(categoryActual(selected))}</strong></div>
            <div><span>Remaining</span><strong className={categoryRemaining(selected) < 0 ? styles.over : ""}>{currency.format(categoryRemaining(selected))}</strong></div>
          </div>

          <div className={styles.purchaseHeading}><div><IconReceipt size={17} /><h3>Purchases</h3></div><button type="button" onClick={() => { setShowPurchaseForm(true); setEditingPurchaseId(null); setQuickDraft({ ...emptyPurchase, date: defaultDate(), categoryId: selected.id }); }}><IconPlus size={15} />Add purchase</button></div>
          <div className={styles.purchaseList}>
            {selected.purchases.map((purchase) => { const creator = purchase.createdByClerkUserId ? memberMap.get(purchase.createdByClerkUserId) : undefined; return <div className={styles.purchase} key={purchase.id}><div><strong>{purchase.description}</strong><span>{new Date(`${purchase.date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · {purchase.accountName ?? "Account not assigned"}{creator ? ` · ${creator.name}` : ""}</span></div>{creator && <span className={styles.purchaseAvatar} aria-label={`Added by ${creator.name}`}>{creator.imageUrl ? <Image src={creator.imageUrl} alt="" width={30} height={30} unoptimized /> : creator.name.slice(0,1)}</span>}<strong>{currency.format(purchase.amount)}</strong><div className={styles.purchaseActions}><button type="button" onClick={() => editPurchase(purchase)} aria-label={`Edit ${purchase.description}`}><IconEdit size={16} /></button><button type="button" onClick={() => setPendingDelete({kind:"entry",id:purchase.id,label:purchase.description})} aria-label={`Delete ${purchase.description}`}><IconTrash size={16} /></button></div></div>; })}
          </div>
          <button className={`${styles.copyButton} btn btn-ghost`} type="button" onClick={()=>setPendingDelete({kind:"category",id:selected.id,label:selected.name})}><IconTrash size={15}/>Delete category</button>
        </div>}
      </Drawer>

      <Drawer opened={addingCategory || categoryOpen} onClose={saving ? () => {} : closeCategoryForm} position={isMobile ? "bottom" : "right"} size={isMobile ? "auto" : 400} radius={isMobile ? "18px 18px 0 0" : 0} title="Add category" closeButtonProps={{ "aria-label": "Close add category" }} classNames={{ content: styles.drawer, header: styles.drawerHeader, body: styles.drawerBody, title: styles.drawerTitle }}>
        <form className={styles.categoryForm} onSubmit={addCategory}>
          {error && <p className={styles.formError} role="alert">{error}</p>}
          <label>Category name<input required maxLength={80} placeholder="e.g. Subscriptions" value={categoryDraft.name} onChange={(e) => setCategoryDraft({ ...categoryDraft, name: e.target.value })} autoFocus /></label>
          <div className={styles.categorySuggestions}>
            {popularCategoryGroups.flatMap((group) => group.categories).map((category) => (
              <button type="button" key={category} className={styles.categoryChip} aria-pressed={categoryDraft.name === category} onClick={() => setCategoryDraft({ ...categoryDraft, name: category })}>
                <i aria-hidden="true">{categoryEmoji(category)}</i>{category}
              </button>
            ))}
          </div>
          <label>Planned amount<div className={styles.simpleAmount}><span>{currency.formatToParts(0).find(part => part.type === "currency")?.value}</span><input inputMode="decimal" placeholder="0.00" value={categoryDraft.plannedAmount} onChange={(e) => setCategoryDraft({ ...categoryDraft, plannedAmount: e.target.value })} /></div></label>
          <button className={styles.primaryButton} type="submit" disabled={saving}>{saving ? "Saving…" : "Add category"}</button>
        </form>
      </Drawer>
      <ConfirmDialog opened={Boolean(pendingDelete)} title={`Delete ${pendingDelete?.label ?? "record"}?`} description={pendingDelete?.kind==="category"?"This permanently deletes the category and every spending entry inside it.":"This permanently deletes this spending entry."} confirmLabel={pendingDelete?.kind==="category"?"Delete category":"Delete entry"} busy={saving} error={error} onCancel={()=>{setPendingDelete(null);setError("");}} onConfirm={confirmDelete}/>
    </div>
  );
}
