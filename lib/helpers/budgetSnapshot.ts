/**
 * Existing months are read-only, with the income and category queries issued
 * in parallel. Only an actually missing month invokes the existing carry-forward
 * RPC, preserving its transaction and authorization semantics.
 */
export async function readBudgetSnapshot<B, I>(
  readMonth: () => Promise<B | null>,
  readIncome: () => Promise<I>,
  initializeMonth: () => Promise<boolean>,
): Promise<{ month: B; income: I; isNewlyCreated: boolean }> {
  const [existingMonth, income] = await Promise.all([
    readMonth(),
    readIncome(),
  ]);
  let month = existingMonth;
  let isNewlyCreated = false;
  if (month === null) {
    isNewlyCreated = await initializeMonth();
    month = await readMonth();
  }
  if (month === null) throw new Error("Could not resolve this budget month.");
  return { month, income, isNewlyCreated };
}
