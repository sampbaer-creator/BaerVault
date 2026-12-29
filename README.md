<div align="center">
  <img src="app/icon.png" alt="BaerVault app icon" width="96" />

  # BaerVault

  **A daily planner with a shared household budget.**

  [![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/) [![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/) [![TypeScript](https://img.shields.io/badge/TypeScript-Ready-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/) [![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/) [![Vercel](https://img.shields.io/badge/Deploys_on-Vercel-000000?style=flat-square&logo=vercel&logoColor=white)](https://vercel.com/)
</div>

## Using the planner

Open `/demo` to explore an August 2026 example. Reload to reset the in-memory planner and ledger. The signed-in app opens at `/dashboard`.

- Day combines a weekly date picker, schedule, calendar, task list, work and a focus timer. The timer uses a deadline saved in session storage for the current tab.
- Health tracks daily, weekday, weekly and one-off routines. Completion is stored by date.
- Home shares groceries and meals with the active household. Tap an ingredient to add it to the shopping list. Use Record purchase to review the amount and category before saving it to the ledger.
- Budget opens Money at `/money`. Switch between a month and weeks within that month. Projected balance subtracts dated expenses and estimated upcoming payments from dated income. The plan remaining figure always covers the whole month.
- Notes includes a private notebook and vision board. Search covers the planner. The global plus button opens Quick Add. The assistant (Ctrl or Command + K) prepares editable multi-entry drafts. Optional dictation uses the browser speech service.

Apply `supabase/migrations/20261227021622_planner_items.sql` after the earlier migrations when setting up a new database. Clerk tokens must include the active organization and subject. The planner table uses row-level security. Only meals and groceries are shared, and entries cannot change their owner, household or type after creation. Conflicting edits require reloading. Changing a plan never automatically creates a purchase.

### Reviewing daily activity

- Select a date in Health’s 30-day grid to review that day. The streak counts consecutive scheduled days with every routine complete in the displayed window. It ignores unscheduled dates and gives you the rest of today to finish.
- Open Money and choose Projection for the running net of the selected period, Daily for income and spending, or Categories for itemized purchases. Earlier unpaid bills reduce the starting projection. Category bars always compare the entire month against the plan. Expand Daily figures for exact values without using chart tooltips.
- Open a meal’s Ingredients section to add groceries. After marking an item picked up online, use Undo pickup to put it back on the list. A pickup alone never creates an expense.
- Quick Add identifies private and household entries. Review totals count new income and expenses separately and exclude monthly plans and updates to existing entries.

## Assistant and quick add

Every signed-in and demo workspace page has Quick Add and the assistant. Expenses and income enter the existing household ledger, category plans set the total for their selected month, and planner entries use their existing privacy rules. Confirming a batch is atomic and retries with the same batch ID are idempotent. The demo uses local example data and resets on reload.

The assistant uses local command parsing and the actual household ledger. No external AI provider or API key is required. Purchases, new categories, monthly category plans, income and planner entries can be previewed and confirmed; category creation never resets an existing plan. Unrecognized or ambiguous wording may require a follow-up or Quick Add.

Apply `supabase/migrations/20261227024828_assistant.sql` after the planner migration. It adds scoped receipts, a bounded AI request quota, a read-only ledger aggregate, and an authenticated atomic write function.

**Live demo:** [Open BaerVault](https://www.baervault.company/demo)

## Features

- **Overview:** monthly budget status, recent activity, upcoming payments, goals, and net worth.
- **Transactions:** household ledger, bank transaction review, and recurring payments.
- **Budget:** category plans, historical transaction review, private statistical spending forecasts, purchase entry, and cash flow.
- **Accounts:** connected accounts, investments, and savings goals.
- **Household:** member access, invitations, and spending by member.

## How it fits together

```mermaid
flowchart LR
    UI[Next.js app] --> AUTH[Clerk auth and Organizations]
    UI --> DATA[Supabase data layer]
    DATA --> DB[(PostgreSQL with RLS)]
    UI --> PLAID[Plaid bank sync]
    UI --> MARKET[Twelve Data market data]
```

The public demo uses synthetic data. Authenticated household records are scoped through Clerk Organizations and Supabase row-level security.

## Tech stack

| Area | Tools |
| --- | --- |
| App | Next.js 16, React 19, TypeScript |
| UI | Mantine, CSS Modules, Tabler Icons, Recharts |
| Identity | Clerk and Organizations |
| Data | Supabase PostgreSQL, row-level security |
| Finance integrations | Plaid, Twelve Data |
| Tests | Node test runner, PGlite |

## Weft monthly review workflow

The Weft graph and Python forecast scripts are versioned **in this repository**, at [workflows/weft/monthly-review](workflows/weft/monthly-review/README.md). The live website uses the equivalent in-app statistical forecast. Weft requires a separate authenticated hosted runner before the website can execute its graph; see [the integration plan](docs/weft-orchestration-plan.md).

## Quick start

```bash
git clone https://github.com/sampbaer-creator/BaerVault.git
cd BaerVault
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. Configure the required service credentials in `.env.local`; the public demo is available at `/demo` without sign-in. See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for environment setup, migrations, and test commands.

## License

MIT License. See [LICENSE](LICENSE).

## Atmosphere

Settings → Theme → Atmosphere offers Live, Still, and Off. The full-bleed hero is a CSS-tinted landscape that every area relights. Live adds one resolution-capped WebGL pass of moving light and particles over it; Still uses a pre-rendered texture of the same material. Off removes the hero and ambient light. Reduced motion falls back to Still, and high-contrast or reduced-transparency settings switch glass to solid surfaces. The canvas never receives input and pauses when out of view or the tab is hidden. No new API, database, external model, or personal-data access.

## Design system

`app/styles/system.css` loads last and holds the rules every screen follows: visual hierarchy, an 8-point grid (with 4px and 12px half steps), one type scale, the full-bleed hero, three glass tiers, and ambient light. Use its `--type-*`, `--glass-*` and `--shadow-*` tokens in feature styles. `tests/unit/design-system.test.ts` fails when a font size or spacing value leaves the scale.

Clerk’s sign-in, profile and household screens share the same system: colours, type and wording come from `lib/clerkAppearance.ts`, and layout from `app/styles/clerk.css`.
