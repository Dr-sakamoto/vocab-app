/**
 * 時間帯（早朝・朝・昼・夕方・晩）。坑道の地上と集落の空の色を、開いた時刻に合わせて変える。
 * 見た目だけ。学習・採掘の抽選には何も効かせない。
 *
 * 空の色そのものは app/globals.css の :root[data-time-of-day="…"] が持つ。
 * ここは「いまどの時間帯か」を決めるだけ。ダークモードに関わらず、空は時間帯で決める。
 */

export type TimeOfDay = "dawn" | "morning" | "day" | "evening" | "night";

/** 各時間帯の始まる時刻（時）。晩は日付をまたいで早朝の手前まで続く */
export const TIME_OF_DAY_STARTS: ReadonlyArray<readonly [TimeOfDay, number]> = [
  ["dawn", 4],
  ["morning", 7],
  ["day", 11],
  ["evening", 16],
  ["night", 19],
];

/** 時（0〜23。小数可）から時間帯を返す */
export function timeOfDayAtHour(hour: number): TimeOfDay {
  let current: TimeOfDay = "night";
  for (const [kind, start] of TIME_OF_DAY_STARTS) {
    if (hour >= start) current = kind;
  }
  return current;
}

/** 端末の現地時刻から時間帯を返す */
export function timeOfDayAt(date: Date): TimeOfDay {
  return timeOfDayAtHour(date.getHours() + date.getMinutes() / 60);
}

/** html 要素に載せる属性名（CSS がこれを見て空の色を差し替える） */
export const TIME_OF_DAY_ATTR = "data-time-of-day";

/**
 * 最初の描画より前に時間帯を html に載せるための、インラインの script 本文。
 * これが無いと、読み込み直後に既定の空が一瞬見えてから時間帯の空へ切り替わる。
 * 判定は timeOfDayAtHour と同じ表（TIME_OF_DAY_STARTS）から組み立てる。
 */
export const TIME_OF_DAY_INIT_SCRIPT = `(function(){try{var d=new Date(),h=d.getHours()+d.getMinutes()/60,s=${JSON.stringify(
  TIME_OF_DAY_STARTS,
)},c="night";for(var i=0;i<s.length;i++){if(h>=s[i][1])c=s[i][0];}document.documentElement.setAttribute(${JSON.stringify(
  TIME_OF_DAY_ATTR,
)},c);}catch(e){}})();`;
