import assert from "node:assert/strict";
import test from "node:test";
import { createDashboardViewModel, daysLeftInMonth, spendingStatus } from "../../features/dashboard/dashboardViewModel";

test("days left includes today and handles month boundaries", () => {
  assert.equal(daysLeftInMonth(2026, 2, new Date(2026, 1, 27)), 2);
  assert.equal(daysLeftInMonth(2026, 2, new Date(2026, 2, 1)), 0);
  assert.equal(daysLeftInMonth(2026, 3, new Date(2026, 1, 27)), 31);
});

test("budget status changes at ten percent remaining and above plan", () => {
  assert.equal(spendingStatus(100, 89), "on-track");
  assert.equal(spendingStatus(100, 90), "close");
  assert.equal(spendingStatus(100, 101), "over");
});

test("home view model derives the amount left from planned spending", () => {
  const budget = { month: "February 2026", incomeEntries: [], categories: [{ id: "food", name: "Food", plannedAmount: 200, purchases: [{ id: "one", amount: 45, description: "Groceries", date: "2026-02-27" }] }] };
  const model = createDashboardViewModel(budget, [], [], [], [], { year: 2026, month: 2, today: new Date(2026, 1, 27) });
  assert.equal(model.daily?.length, 28);
  assert.equal(model.daily?.[26], 45);
  assert.equal(model.daily?.reduce((sum, value) => sum + value, 0), model.spending);
  assert.equal(model.categories[0].id, "food");
  assert.equal(model.leftToSpend, 155);
  assert.equal(model.daysLeft, 2);
  assert.equal(model.budgetStatus, "on-track");
});


test("daily spending includes repeat purchases and leap day, excluding income", () => {
  const budget = {
    month: "February 2028",
    incomeEntries: [{id:"pay", source:"Pay", amount:500, date:"2028-02-01", owner:"Sam"}],
    categories: [{id:"food", name:"Food", plannedAmount:25, purchases:[
      {id:"a", amount:14, description:"Food", date:"2028-02-29"},
      {id:"b", amount:12, description:"Cafe", date:"2028-02-29"}
    ]}]
  };
  const model = createDashboardViewModel(budget, [], [], [], [], {year:2028, month:2});
  assert.equal(model.daily?.length, 29);
  assert.equal(model.daily?.[0], 0);
  assert.equal(model.daily?.[28], 26);
  assert.equal(model.leftToSpend, -1);
  assert.equal(model.budgetStatus, "over");
});
