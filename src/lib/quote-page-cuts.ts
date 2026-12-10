/** Find a verified whitespace band in the rendered image, never a DOM estimate. */
export function findQuotePageCut(start: number, limit: number, isBlank: (row: number) => boolean, clearance = 2): number {
  let run = 0;
  for (let row = Math.floor(limit) - 1; row > start; row--) {
    run = isBlank(row) ? run + 1 : 0;
    if (run >= clearance * 2 + 1) return row + clearance;
  }
  throw new Error("تعذر تقسيم الصفحة دون قص النص؛ قلّل حجم الصنف أو المواصفات.");
}