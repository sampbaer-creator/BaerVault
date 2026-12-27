"use client";
import { updateDemo } from "@/components/demo/demoLedger";

import { Drawer } from "@mantine/core";
import { useServerSnapshotState } from "@/lib/hooks/useServerSnapshotState";
import { useMediaQuery } from "@mantine/hooks";
import { IconArrowUp, IconBolt, IconCar, IconCheck, IconEdit, IconHome, IconPlus, IconReceipt, IconRepeat, IconSearch, IconShoppingCart, IconTag, IconToolsKitchen2, IconTrash, IconWallet, type Icon } from "@tabler/icons-react";
import { FormEvent, Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { deleteIncomeAction, saveIncomeAction } from "./actions";
import { deleteBudgetEntryAction, saveBudgetEntryAction } from "@/features/budgets/actions";
import { useCurrencyFormatter } from "@/components/preferences/PreferencesProvider";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { SwipeActionRow } from "@/components/shared/SwipeActionRow";
import { type BudgetMonth } from "@/lib/demo/finance";
import styles from "./TransactionsWorkspace.module.css";
import { invalidateMobileShell } from "@/lib/helpers/mobileShell";
import { SHELL_QUICK_ADD_EVENT, type ShellQuickAddAction } from "@/lib/helpers/shellQuickAdd";
import { type MonthSelection, withMonth } from "@/lib/helpers/monthSelection";
import { markAllTransactionsReviewedAction, markTransactionReviewedAction, recategorizeTransactionAction } from "./reviewActions";
import { type ReviewQueueItem, countUnreviewedTransactions, sortReviewQueue } from "@/lib/helpers/reviewQueue";
import { displayMerchantName, displayOwnerName, displayShortDate } from "@/lib/helpers/display";

type Filter = "all" | "income" | "expenses";
const EMPTY_REVIEW_TRANSACTIONS: ReviewQueueItem[] = [];
const freshDraft = (month = "") => {
  const today = new Date().toISOString().slice(0, 10);
  return { source: "", amount: "", date: month && !today.startsWith(month) ? month + "-01" : today, owner: "Household" };
};
const dateHeading = (date: string) => displayShortDate(date);

function CategoryIcon({ category, incoming }: { category: string; incoming: boolean }) {
  const name = category.toLowerCase();
  let IconComponent: Icon = incoming ? IconWallet : IconTag;
  if (!incoming) {
    if (/housing|rent|mortgage/.test(name)) IconComponent = IconHome;
    else if (/grocer|shopping/.test(name)) IconComponent = IconShoppingCart;
    else if (/dining|restaurant|food/.test(name)) IconComponent = IconToolsKitchen2;
    else if (/gas|transport|auto/.test(name)) IconComponent = IconCar;
    else if (/utilit|electric/.test(name)) IconComponent = IconBolt;
    else if (/subscription|recurring/.test(name)) IconComponent = IconRepeat;
    else IconComponent = IconReceipt;
  }
  return <span className={`${styles.categoryIcon} ${incoming ? styles.incomeIcon : ""}`} aria-hidden="true"><IconComponent size={19} stroke={1.8} /></span>;
}

function CreatorAvatar({ member, small = false }: { member: { name: string; imageUrl: string }; small?: boolean }) {
  const initial = member.name.trim().slice(0, 1).toUpperCase() || "?";
  return <span
    className={styles.creatorAvatar}
    aria-hidden="true"
    style={{
      width: small ? 20 : 28,
      height: small ? 20 : 28,
      backgroundImage: member.imageUrl ? `url(${JSON.stringify(member.imageUrl)})` : undefined,
      backgroundSize: "cover",
      backgroundPosition: "center",
    }}
  >{initial}</span>;
}

export function TransactionsWorkspace({ initialMonth, selectedMonth, reviewTransactions = EMPTY_REVIEW_TRANSACTIONS, period, members = [] }: { initialMonth: BudgetMonth; selectedMonth?: MonthSelection; reviewTransactions?: ReviewQueueItem[]; period?: MonthSelection; members?: Array<{ userId: string; name: string; imageUrl: string }> }) {
  const money = useCurrencyFormatter();
  const mobile = useMediaQuery("(max-width: 47.999rem)");
  const pathname = usePathname();
  const router = useRouter();
  const addAction = useSearchParams().get("add");
  const baseBudgetPath = pathname.startsWith("/demo") ? "/demo/budget" : "/budget";
  const demoKey = period ? period.year + "-" + period.month : "2026-8";
  const monthPrefix = period ? period.year + "-" + String(period.month).padStart(2,"0") : "";
  const budgetPath = selectedMonth ? withMonth(baseBudgetPath, selectedMonth) : baseBudgetPath;
  const [incomeEntries, setIncomeEntries] = useServerSnapshotState(initialMonth.incomeEntries);
  const serverExpenses = useMemo(() => initialMonth.categories.flatMap((category) => category.purchases.map((purchase) => ({ ...purchase, categoryId: category.id, category: category.name }))), [initialMonth.categories]);
  const [expenseEntries, setExpenseEntries] = useServerSnapshotState(serverExpenses);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState(() => freshDraft(monthPrefix));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{id:string;name:string;incoming:boolean} | null>(null);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expenseDraft, setExpenseDraft] = useState({ id:"", categoryId:"", description:"", amount:"", date:"", accountId:null as string | null });
  const sortedReviewTransactions = useMemo(() => sortReviewQueue(reviewTransactions), [reviewTransactions]);
  const [reviewItems, setReviewItems] = useServerSnapshotState<ReviewQueueItem[]>(sortedReviewTransactions);
  const [reviewCategory, setReviewCategory] = useState<Record<string, string>>({});
  const [recategorizingId, setRecategorizingId] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const income = incomeEntries.reduce((sum, entry) => sum + entry.amount, 0);
  const spending = expenseEntries.reduce((sum, entry) => sum + entry.amount, 0);
  const accountSpending = useMemo(() => {
    const totals = new Map<string, number>();
    for (const purchase of expenseEntries) {
      const account = purchase.accountName ?? "Account not assigned";
      totals.set(account, (totals.get(account) ?? 0) + purchase.amount);
    }
    return [...totals.entries()]
      .map(([account, amount]) => ({ account, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }, [expenseEntries]);
  const largestAccountSpend = accountSpending[0]?.amount ?? 0;
  const memberMap = useMemo(() => new Map(members.map((member) => [member.userId, member])), [members]);
  const items = useMemo(() => [...incomeEntries.map((entry) => ({ id: entry.id, name: displayMerchantName(entry.source), category: "Income", account: displayOwnerName(entry.owner), date: entry.date, amount: entry.amount, incoming: true as const, creator: null as { name: string; imageUrl: string } | null })), ...expenseEntries.map((purchase) => ({ ...purchase, name: displayMerchantName(purchase.description), account: purchase.accountName ?? "Account not assigned", incoming: false as const, creator: purchase.createdByClerkUserId ? memberMap.get(purchase.createdByClerkUserId) ?? null : null }))].filter((item) => filter === "all" || (filter === "income" ? item.incoming : !item.incoming)).sort((a, b) => b.date.localeCompare(a.date)), [filter, incomeEntries, expenseEntries, memberMap]);
  const visibleItems = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return normalized ? items.filter((item) => `${item.name} ${item.category} ${item.account}`.toLowerCase().includes(normalized)) : items;
  }, [items, query]);
  const mobileGroups = useMemo(() => {
    const groups = new Map<string, typeof visibleItems>();
    visibleItems.forEach((item) => groups.set(item.date, [...(groups.get(item.date) ?? []), item]));
    return [...groups.entries()];
  }, [visibleItems]);

  function exportLedger() {
    const cell=(value:string|number)=>'"'+String(value).replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""')+'"';
    const rows=[["Date","Type","Description","Category","Amount"],...incomeEntries.map(i=>[i.date,"Income",i.source,"Income",i.amount]),...expenseEntries.map(i=>[i.date,"Expense",i.description,i.category,i.amount])];
    const url=URL.createObjectURL(new Blob([rows.map(row=>row.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="baervault-transactions-"+(monthPrefix||"month")+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function launch(id?: string) {
    const entry = incomeEntries.find((item) => item.id === id);
    setEditingId(entry?.id ?? null);
    setDraft(entry ? { source: entry.source, amount: String(entry.amount), date: entry.date, owner: entry.owner } : freshDraft(monthPrefix));
    setError(""); setOpen(true);
  }
  async function save(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(""); setSuccessMessage("");
    if (pathname.startsWith("/demo")) {
      const entry = { id: editingId ?? crypto.randomUUID(), source: draft.source.trim(), amount: Number(draft.amount), date: draft.date, owner: draft.owner };
      updateDemo(data => ({...data, incomeEntries:[entry, ...data.incomeEntries.filter(i=>i.id !== entry.id)]}), demoKey);
      setIncomeEntries((current) => [entry, ...current.filter((item) => item.id !== entry.id)]);
      setSaving(false); setOpen(false); return;
    }
    try {
    const result = await saveIncomeAction({ id: editingId ?? undefined, description: draft.source, amount: Number(draft.amount), date: draft.date, ownerLabel: draft.owner });
    setSaving(false);
    if (!result.ok) { setError(result.error); return; }
    setIncomeEntries((current) => [result.data, ...current.filter((entry) => entry.id !== result.data.id)]);
    setOpen(false);
    setSuccessMessage(editingId ? "Income updated." : "Income added.");
    invalidateMobileShell();
    } catch { setError("Could not save income. Please try again."); } finally { setSaving(false); }
  }
  function editExpense(id: string) {
    const entry = expenseEntries.find((item) => item.id === id);
    if (!entry) return;
    setExpenseDraft({ id:entry.id, categoryId:entry.categoryId, description:entry.description, amount:String(entry.amount), date:entry.date, accountId:entry.accountId ?? null });
    setError(""); setSuccessMessage(""); setExpenseOpen(true);
  }
  useEffect(() => {
    if (addAction === "income") queueMicrotask(() => {
      setEditingId(null);
      setDraft(freshDraft(monthPrefix));
      setError("");
      setOpen(true);
    });
  }, [addAction, monthPrefix]);
  useEffect(() => {
    const openIncome = (event: Event) => {
      if ((event as CustomEvent<ShellQuickAddAction>).detail !== "income") return;
      setEditingId(null);
      setDraft(freshDraft(monthPrefix));
      setError("");
      setOpen(true);
    };
    window.addEventListener(SHELL_QUICK_ADD_EVENT, openIncome);
    return () => window.removeEventListener(SHELL_QUICK_ADD_EVENT, openIncome);
  }, [monthPrefix]);
  useEffect(() => {
    if (!filterOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFilterOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [filterOpen]);
  async function saveExpense(event: FormEvent) {
    event.preventDefault();
    const amount = Number(expenseDraft.amount);
    setSaving(true); setError(""); setSuccessMessage("");
    if (!pathname.startsWith("/demo")) {
      const result = await saveBudgetEntryAction({ id:expenseDraft.id, categoryId:expenseDraft.categoryId, description:expenseDraft.description, amount, date:expenseDraft.date, accountId:expenseDraft.accountId });
      if (!result.ok) { setSaving(false); setError(result.error); return; }
    }
    if (pathname.startsWith("/demo")) updateDemo(data => ({...data, categories:data.categories.map(c=>({...c, purchases:c.purchases.map(p=>p.id===expenseDraft.id ? {...p, description:expenseDraft.description.trim(), amount, date:expenseDraft.date} : p)}))}), demoKey);
    setExpenseEntries((current) => current.map((entry) => entry.id === expenseDraft.id ? {...entry,description:expenseDraft.description.trim(),amount,date:expenseDraft.date} : entry));
    setSaving(false); setExpenseOpen(false);
    setSuccessMessage("Expense updated.");
    if (!pathname.startsWith("/demo")) invalidateMobileShell();
  }
  async function markReviewed(id: string) {
    setReviewBusy(true); setError("");
    if (!pathname.startsWith("/demo")) {
      const result = await markTransactionReviewedAction(id);
      if (!result.ok) { setError(result.error); setReviewBusy(false); return; }
      invalidateMobileShell();
      router.refresh();
    }
    setReviewItems((current) => current.filter((item) => item.id !== id));
    setReviewBusy(false);
  }
  async function markAllReviewed() {
    setReviewBusy(true); setError("");
    if (!pathname.startsWith("/demo") && period) {
      const result = await markAllTransactionsReviewedAction(period.year, period.month);
      if (!result.ok) { setError(result.error); setReviewBusy(false); return; }
      invalidateMobileShell();
      router.refresh();
    }
    setReviewItems([]); setReviewBusy(false);
  }
  async function recategorize(id: string) {
    const categoryId = reviewCategory[id];
    if (!categoryId) return;
    setReviewBusy(true); setError("");
    if (!pathname.startsWith("/demo")) {
      const result = await recategorizeTransactionAction(id, categoryId);
      if (!result.ok) { setError(result.error); setReviewBusy(false); return; }
      invalidateMobileShell();
      router.refresh();
    }
    setReviewItems((current) => current.filter((item) => item.id !== id));
    setRecategorizingId(null); setReviewBusy(false);
  }
  async function remove() {
    if (!pendingDelete) return;
    if (!pathname.startsWith("/demo")) {
      const result = pendingDelete.incoming ? await deleteIncomeAction(pendingDelete.id) : await deleteBudgetEntryAction(pendingDelete.id);
      if (!result.ok) { setError(result.error); setPendingDelete(null); return; }
    }
    if (pathname.startsWith("/demo")) updateDemo(data => ({...data, incomeEntries:data.incomeEntries.filter(i=>i.id!==pendingDelete.id), categories:data.categories.map(c=>({...c,purchases:c.purchases.filter(p=>p.id!==pendingDelete.id)}))}), demoKey);
    if (pendingDelete.incoming) setIncomeEntries((current) => current.filter((entry) => entry.id !== pendingDelete.id));
    else setExpenseEntries((current) => current.filter((entry) => entry.id !== pendingDelete.id));
    setPendingDelete(null);
    setSuccessMessage("Transaction deleted.");
    if (!pathname.startsWith("/demo")) invalidateMobileShell();
  }

  return <div className={styles.page}>
    <button className="bv-add" type="button" onClick={exportLedger}>Export month CSV</button>
    {error && !open && !expenseOpen ? <p className={styles.error} role="alert">{error}</p> : null}
    {successMessage && !open && !expenseOpen ? <p className={styles.success} role="status" aria-live="polite">{successMessage}</p> : null}
    {reviewItems.length > 0 && <details className={styles.reviewPanel} aria-labelledby="review-queue-title"><summary>Imported transactions ({reviewItems.length})</summary>
      <header className={styles.reviewHeading}><div><span>New bank transactions</span><h2 id="review-queue-title">To review ({countUnreviewedTransactions(reviewItems)})</h2></div><button type="button" onClick={() => void markAllReviewed()} disabled={reviewBusy}>Mark all reviewed</button></header>
      <div className={styles.reviewList}>{reviewItems.map((item) => <SwipeActionRow key={item.id} editLabel="Change category" deleteLabel="Mark reviewed" onEdit={() => setRecategorizingId(item.id)} onDelete={() => void markReviewed(item.id)}><article className={styles.reviewRow}>
        <span className={styles.categoryIcon} aria-hidden="true"><IconReceipt size={19} /></span>
        <div className={styles.reviewCopy}><strong>{item.description}</strong><span>{item.transactionDate} · {item.providerCategory ?? "Uncategorized"}</span></div>
        <b>{money.format(item.amount)}</b>
        <div className={styles.reviewActions}>{recategorizingId === item.id ? <><select aria-label={`Category for ${item.description}`} value={reviewCategory[item.id] ?? ""} onChange={(event) => setReviewCategory((current) => ({ ...current, [item.id]: event.target.value }))}><option value="">Choose category</option>{initialMonth.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select><button type="button" onClick={() => void recategorize(item.id)} disabled={reviewBusy || !reviewCategory[item.id]}>Save</button></> : <button type="button" onClick={() => setRecategorizingId(item.id)}>Change category</button>}<button type="button" onClick={() => void markReviewed(item.id)} disabled={reviewBusy} aria-label={`Mark ${item.description} reviewed`}><IconCheck size={17} aria-hidden="true" /> Reviewed</button></div>
      </article></SwipeActionRow>)}</div>
    </details>}
    {!visibleItems.length ? <p className={styles.emptyChart} role="status">{query ? "No transactions match your search." : "No transactions yet. Add income or a budget expense to get started."}</p> : null}
    <div className={styles.mobileSearch}><IconSearch size={23} aria-hidden="true"/><input value={query} onChange={(event)=>setQuery(event.target.value)} placeholder="Search" aria-label="Search transactions"/><button type="button" aria-label={`Filter transactions: ${filter}`} aria-expanded={filterOpen} aria-controls="transaction-filter-menu" onClick={()=>setFilterOpen((open)=>!open)}><Image src="/transaction-filter.png" alt="" width={22} height={22}/></button>{filterOpen&&<div className={styles.mobileFilterMenu} id="transaction-filter-menu" role="menu">{(["all","income","expenses"] as Filter[]).map((value)=><button type="button" role="menuitemradio" aria-checked={filter===value} key={value} onClick={()=>{setFilter(value);setFilterOpen(false)}}><span>{value==="all"?"All transactions":value==="income"?"Income":"Expenses"}</span>{filter===value&&<IconCheck size={17} aria-hidden="true"/>}</button>)}</div>}</div>
    <header className={styles.intro}><div><span>Household activity</span><h2>Every dollar, in one ledger.</h2><p>Income entered here also updates your Budget and Dashboard totals.</p></div><button className="btn btn-primary" onClick={() => launch()}><IconPlus size={16}/>Add income</button></header>
    <div className={styles.summary}><Summary label="Money in" value={`+${money.format(income)}`} positive/><Summary label="Money out" value={`−${money.format(spending)}`} negative/><Summary label="Net" value={money.format(income-spending)}/></div>
    <section className={`${styles.accountChart} chart-summary card`} aria-labelledby="account-spending-title">
      <div className={styles.chartHeading}>
        <div><span>Spending by account</span><h3 id="account-spending-title">Where this month&apos;s money came from</h3></div>
        <strong>{money.format(spending)}</strong>
      </div>
      {accountSpending.length ? <div className={styles.accountBars}>
        {accountSpending.map((item) => <div className={styles.accountBarRow} key={item.account}>
          <span>{item.account}</span>
          <div className={styles.accountTrack} aria-hidden="true"><i data-animate-progress style={{ width: `${largestAccountSpend ? (item.amount / largestAccountSpend) * 100 : 0}%` }} /></div>
          <strong>{money.format(item.amount)}</strong>
        </div>)}
      </div> : <p className={styles.emptyChart}>Add a budget purchase to see account spending here.</p>}
    </section>
    <div className={styles.mobileActions} aria-label="Transaction tools"><Link href={budgetPath}><IconArrowUp size={17}/>Open budget</Link></div>
      <section className={`${styles.panel} table-wrapper card`}><div className={styles.tabs}>{(["all","income","expenses"] as Filter[]).map((value) => <button type="button" className={filter === value ? styles.active : ""} key={value} onClick={() => setFilter(value)} aria-pressed={filter === value}>{value[0].toUpperCase()+value.slice(1)}</button>)}<span>{visibleItems.length} transactions</span></div><table><thead><tr><th>Merchant</th><th>Category</th><th>Account</th><th>Date</th><th>Amount</th><th/></tr></thead><tbody>{mobileGroups.map(([date, group]) => <Fragment key={date}><tr className={styles.desktopDateHeader}><th colSpan={6} scope="rowgroup">{dateHeading(date)}</th></tr>{group.map((item) => <tr key={item.id}><td><div className={styles.merchant}><CategoryIcon category={item.category} incoming={item.incoming}/><span><strong>{item.name}</strong><small>{item.account}</small></span>{item.creator && <span title={`Added by ${item.creator.name}`}><CreatorAvatar member={item.creator}/></span>}</div></td><td><span className={styles.chip}>{item.category}</span></td><td className={styles.muted}>{item.account}</td><td className={styles.muted}>{item.date}</td><td className={item.incoming?styles.positive:styles.negative}><strong>{item.incoming?"+":"−"}{money.format(item.amount)}</strong></td><td>{<div className={styles.actions}><button aria-label={`Edit ${item.name}`} onClick={() => item.incoming?launch(item.id):editExpense(item.id)}><IconEdit size={15}/></button><button aria-label={`Delete ${item.name}`} onClick={() => setPendingDelete({id:item.id,name:item.name,incoming:item.incoming})}><IconTrash size={15}/></button></div>}</td></tr>)}</Fragment>)}</tbody></table>
      <div className={styles.mobileLedger}>{mobileGroups.map(([date,group])=><section className={styles.mobileDateGroup} key={date}><h3>{dateHeading(date)}</h3>{group.map((item)=><SwipeActionRow key={item.id} onEdit={()=>item.incoming?launch(item.id):editExpense(item.id)} onDelete={()=>setPendingDelete({id:item.id,name:item.name,incoming:item.incoming})}><button type="button" className={styles.mobileTransaction} onClick={()=>item.incoming?launch(item.id):editExpense(item.id)}><CategoryIcon category={item.category} incoming={item.incoming}/><strong>{item.name}</strong><span className={styles.mobileMeta}>{item.creator && <CreatorAvatar member={item.creator} small />}{item.category} · {item.account}{item.creator ? ` · ${item.creator.name}` : ""}</span><b className={item.incoming?styles.positive:undefined}>{item.incoming?"+":"−"}{money.format(item.amount)}</b></button></SwipeActionRow>)}</section>)}</div>
    </section>
    <Drawer opened={open} onClose={() => setOpen(false)} position={mobile?"bottom":"right"} size={mobile?"auto":430} title={editingId?"Edit income":"Add income"} classNames={{content:styles.drawer,header:styles.drawerHeader,body:styles.drawerBody,title:styles.drawerTitle}}><form className={styles.form} onSubmit={save}>{error&&<p className={styles.error} role="alert" aria-live="assertive">{error}</p>}<label>Amount<div className={styles.moneyInput}><span>$</span><input type="number" min="0.01" step="0.01" required autoFocus value={draft.amount} onChange={(event) => setDraft({...draft,amount:event.target.value})} placeholder="0.00"/></div></label><label>Income source<input required maxLength={160} value={draft.source} onChange={(event) => setDraft({...draft,source:event.target.value})} placeholder="Payroll"/></label><div className={styles.formRow}><label>Date<input type="date" required value={draft.date} onChange={(event) => setDraft({...draft,date:event.target.value})}/></label><label>Owner<select value={draft.owner} onChange={(event) => setDraft({...draft,owner:event.target.value})}><option>Household</option><option>User</option><option>Spouse</option><option>Joint</option></select></label></div><button className={`${styles.submit} btn btn-primary`} disabled={saving}>{saving?"Saving…":editingId?"Save changes":"Add income"}</button></form></Drawer>
    <Drawer opened={expenseOpen} onClose={()=>setExpenseOpen(false)} position={mobile?"bottom":"right"} size={mobile?"auto":430} title="Edit expense" classNames={{content:styles.drawer,header:styles.drawerHeader,body:styles.drawerBody,title:styles.drawerTitle}}><form className={styles.form} onSubmit={saveExpense}>{error&&<p className={styles.error} role="alert" aria-live="assertive">{error}</p>}<label>Amount<div className={styles.moneyInput}><span>$</span><input type="number" min="0.01" step="0.01" required autoFocus value={expenseDraft.amount} onChange={(event)=>setExpenseDraft({...expenseDraft,amount:event.target.value})}/></div></label><label>Description<input required maxLength={160} value={expenseDraft.description} onChange={(event)=>setExpenseDraft({...expenseDraft,description:event.target.value})}/></label><label>Date<input type="date" required value={expenseDraft.date} onChange={(event)=>setExpenseDraft({...expenseDraft,date:event.target.value})}/></label><button className={`${styles.submit} btn btn-primary`} disabled={saving}>{saving?"Saving…":"Save expense"}</button></form></Drawer>
    <ConfirmDialog opened={Boolean(pendingDelete)} title={`Delete ${pendingDelete?.name ?? "this transaction"}?`} description={pendingDelete?.incoming?"This updates income totals everywhere in BaerVault.":"This permanently removes the expense from its budget category."} confirmLabel={pendingDelete?.incoming?"Delete income":"Delete expense"} onCancel={() => setPendingDelete(null)} onConfirm={() => { void remove(); }}/>
  </div>;
}
function Summary({label,value,positive,negative}:{label:string;value:string;positive?:boolean;negative?:boolean}) { return <div><span>{label}</span><strong className={positive?styles.positive:negative?styles.negative:""}>{value}</strong></div>; }
