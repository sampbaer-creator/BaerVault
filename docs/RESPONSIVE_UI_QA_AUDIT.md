# BaerVault responsive UI and QA audit

Baseline: `cd654225e3356f354e294361238a494537cbeddd` (main). Scope: shared application shell, Budget, Cash flow, Money, Accounts, Goals, Investments, Transactions, Overview, Recurring, Household and Settings. No new screenshots were attached; the visual review uses the baseline source and rendered local demo after changes. Line references below identify the baseline or the replacement in this branch. These are code-level findings, not a certification of every authenticated flow.

## Visual findings, ranked by impact

| Rank | Finding | Baseline location | Implemented correction |
|---|---|---|---|
| 1 | Mobile and desktop Budget use different summaries and category rows, with different values, ordering and visibility. | `features/budgets/BudgetsWorkspace.tsx:341–406` | Single shared summary and row markup at lines 364–436; responsive grid in `BudgetsWorkspace.module.css:13–54, 117–140`. |
| 2 | Budget's stacked overrides hide progress at the narrowest breakpoint, clip numbers and change alignment repeatedly. | `features/budgets/BudgetsWorkspace.module.css:1091–1106, 1125–1128` | Replace with fluid minmax columns, wrap-safe currency values, consistent padding and a mobile stack, preserving progress. |
| 3 | Mobile account, goal and transaction actions are hidden, fixed over navigation or inconsistent with desktop. | `features/accounts/AccountsWorkspace.module.css:638, 669, 711`; `features/goals/GoalsWorkspace.module.css:300–303, 317`; `features/transactions/TransactionsWorkspace.module.css:79–91` | Inline 44px actions: respective CSS at 726–732, 334–347, 109–117; visible headings and action groups in TSX. |
| 4 | Investment title and controls disappear at mobile sizes; hardcoded blue/navy shades and pale range text clash with the theme. | `features/investments/InvestmentsWorkspace.module.css:1676` | Restore the shared heading and theme range controls at 1678–1685; preserve investment actions. |
| 5 | Mixed accent colors, translucent shadows, inconsistent radius and inconsistent selected navigation states. | `app/styles/planner.css:124–128, 186–189, 698–700`; repeated workspace module overrides | Shared light/dark semantic tokens, coherent primary and selected controls, surface and focus styles in `app/styles/workspace.css:1–85`, plus common section tabs. |
| 6 | Spending breakdown showed a total-used ring and a nonrepresentative category subset. | `features/budgets/BudgetsWorkspace.tsx:406–421` | Share-of-spending bars for five largest categories and aggregated remainder at 433–436. |
| 7 | Page titles missing or demoted; Money uses an amount as H1. | `features/planner/Money.tsx:214`; account, goal, investment and transaction headings | Shared title hierarchy, normal page H1 and consistent action placement. Money's value remains visually prominent but is not the page heading. |
| 8 | Purchase sheet and swipe row colors and touch targets diverge from app theme. | `components/ui/QuickAddSheet.module.css`, `components/shared/SwipeActionRow.module.css` | Theme-aware contrast, focus, safe-area spacing and button styling. |

## Technical findings and exact fixes

| Priority | Finding and original file/line | Implementation |
|---|---|---|
| P1 | `features/budgets/BudgetsWorkspace.tsx:248,269`: invalid/nonfinite planned amounts and inconsistent rename/update handling. | `lib/helpers/budgetAmounts.ts:2` validates decimal grammar, precision and bounds; `BudgetsWorkspace.tsx:264–306` validates names, guards duplicate submits, commits state only after success and surfaces errors. Regression tests in `tests/unit/budget-amounts.test.ts`. |
| P1 | `features/cash-flow/CashFlowWorkspace.tsx:22–47`: hardcoded USD and running-balance chart groups all income before grouped spending, drops entries after ten. | `lib/helpers/cashFlow.ts:4` aggregates all entries by date in integer cents, then sorts in chronology; `CashFlowWorkspace.tsx:27–44` uses currency preference and dated activity, keeps all category data. `tests/unit/cash-flow.test.ts` checks precision, ordering and more than ten entries. |
| P1 | `features/budgets/BudgetsWorkspace.tsx:248–282`: failure handling and pending state gaps for mutation forms. | Catch rejected promises, keep modal open, report errors, guard pending work; `BudgetsWorkspace.tsx:264–350`; `components/shared/ConfirmDialog.tsx:4` prevents dismissal during delete and displays failure. |
| P2 | Budget deep links could leave stale category/add flags and lose selected month on secondary add actions. | `BudgetsWorkspace.tsx:191–212, 455–461` removes only relevant URL parameters and preserves month. |
| P2 | `features/planner/Frame.tsx:108` shows Day as selected on Settings. | `Frame.tsx:108, 133, 157–183` suppress unrelated section selection and tabs for Settings. |
| P2 | `components/ui/ProfileMenu.tsx:10–19` native popover lacks external/keyboard dismissal. | Lines 13–19 add outside-pointer dismissal and Escape with focus return. |
| P2 | `features/budgets/BudgetsWorkspace.tsx:341,438–440` progress range could exceed maximum; unlabeled drawer closure. | Progress percentages visually bounded, explicit text includes overspend; named close buttons at 463,482 and `components/ui/QuickAddSheet.tsx:29`; category buttons expose dialog semantics at 364. |
| P3 | Duplicate layout DOM and large conflicting Budget CSS increase style work and maintenance risk. | One Budget display tree and one CSS module; shared tokens and no new production dependencies. Shared card no longer applies per-card backdrop filtering, while reduced-motion preferences are respected. Actual performance gains not benchmarked. |

## Verification and remaining work

- The desktop and mobile Budget captures used the same demo ledger values. The desktop, tablet and 390 px captures had no document or main-region horizontal overflow and no recorded page errors.
- Desktop public demo route smoke inspection covered Today, Money, Cash flow, Transactions, Accounts, Overview, Household, Settings. No horizontal overflow or unlabeled textless buttons in the inspected main regions.
- The full authenticated financial write paths, external integrations, Safari/VoiceOver, every planner route, full rendered contrast coverage and production Core Web Vitals remain unverified. A complete accessibility, browser and performance certification requires these.
- Some legacy Accounts, Goals, Investments and Transactions styling still uses overlapping media queries and alternate markup. The shared heading/actions and colors were unified, but deeper consolidation should be handled with dedicated regression coverage instead of a blanket rewrite.
- No changes to the database schema, bank integration, account permissions, or deployment configuration.

### Follow-up browser verification

- Passed mobile demo workflow: add category, rename category, add purchase, advance month and switch to Cash flow.
- All eight listed demo routes fit document width at 390 px. Cash flow had a 4 px main-region overflow in the first run; corrected the viewport-fixed width in `features/cash-flow/CashFlowWorkspace.module.css:18–23` and verified the document and main regions fit at 320 and 390 px. Accounts' Goals and Investments tabs also fit those two widths.
- Demo Goals previously had no H1, used hardcoded totals that did not change when adding goals, and displayed different metrics on phones. Updated `components/demo/DemoGoals.tsx:33–39` and `DemoGoals.module.css:76–83` with shared heading, computed totals and same metrics at all widths.
- A first browser attempt crashed and a second used an origin that blocked dev resources. The localhost-origin interaction retry passed.
- Static checks: ESLint, TypeScript and all 71 unit/database tests passed after the final demo-goals adjustment.

- Palette-level contrast calculations (opaque token pairs, not an exhaustive rendered audit): light/dark strong text on surfaces 13.56:1 / 12.39:1; muted text 5.59:1 / 7.56:1; primary button 9.23:1 / 10.27:1; overspend text 7.52:1 / 7.14:1. These pairs exceed 4.5:1.

- Production build: `npm run build` completed successfully.
