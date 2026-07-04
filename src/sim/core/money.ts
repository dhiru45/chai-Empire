/** Round to paise. Apply on every cash/ledger mutation to stop float drift. */
export function money(x: number): number {
  return Math.round(x * 100) / 100
}
