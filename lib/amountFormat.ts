/**
 * 資源の数の表記。1振りで最大 9,999 まで出て、在庫や費用は桁が増えるので、桁を読み違えないように整える。
 *
 * - formatAmount：3桁区切り（9,999）。石板の「+532」など、1つの数をそのまま見せる所
 * - formatCompact：短い表記（9,999 / 12.3k / 123k / 1.2M / 3.4B）。集落の在庫・費用・
 *   坑道の断面など、狭い所に大きな数を並べる所。切り捨てなので、足りていないのに
 *   費用と同じ表記に見える（繰り上がって見える）ことは無い
 */

export function formatAmount(n: number): string {
  return Math.floor(n).toLocaleString("en-US");
}

const UNITS: [number, string][] = [
  [1e12, "T"],
  [1e9, "B"],
  [1e6, "M"],
  [1e3, "k"],
];

/** 小さい桁を切り捨てる（小数1桁。100 以上は整数） */
function trunc(v: number): string {
  if (v >= 100) return String(Math.floor(v));
  return String(Math.floor(v * 10) / 10);
}

export function formatCompact(n: number): string {
  const value = Math.floor(n);
  if (Math.abs(value) < 10_000) return value.toLocaleString("en-US");
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  for (const [unit, suffix] of UNITS) {
    if (abs >= unit) return `${sign}${trunc(abs / unit)}${suffix}`;
  }
  return value.toLocaleString("en-US");
}
