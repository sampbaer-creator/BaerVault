/** Match the server's amount limit and reject ambiguous/invalid decimal input. */
export function parseBudgetAmount(raw: string, allowZero = true): number | null {
  const text = raw.trim();
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) && amount <= 999999999999 && (allowZero ? amount >= 0 : amount > 0) ? amount : null;
}
