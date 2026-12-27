// Only planner view changes are local. Finance query parameters (month,
// transaction/budget tabs, etc.) still require an authenticated server read.
const plannerPaths = new Set(["/dashboard", "/demo"]);
const plannerViews = new Set([
  "Today",
  "Tasks",
  "Calendar",
  "Work",
  "Focus",
  "Habits",
  "Self-care",
  "Supplements",
  "Fitness",
  "Groceries",
  "Meals",
  "Notebook",
  "Vision board",
  "Search",
]);

export function isLocalPlannerNavigation(
  currentPath: string,
  href: string,
): boolean {
  if (
    !plannerPaths.has(currentPath) ||
    !href.startsWith("/") ||
    href.startsWith("//")
  )
    return false;
  const url = new URL(href, "https://baervault.invalid");
  if (
    url.origin !== "https://baervault.invalid" ||
    url.pathname !== currentPath ||
    url.hash
  )
    return false;
  const params = [...url.searchParams.entries()];
  return (
    params.length === 0 ||
    (params.length === 1 &&
      params[0][0] === "view" &&
      plannerViews.has(params[0][1]))
  );
}
