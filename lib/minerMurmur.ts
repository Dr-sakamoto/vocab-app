/**
 * 炭鉱夫の独り言。メインの出題のあいだに、10分に1回ほど文字だけの石板で流す。
 *
 * 黙々と掘っている男が、その場でつい漏らした言葉にする。褒めない・励まさない・指示しない。
 * 話すのはアプリの中にあるもの（坑道・鉱石・道具・土の中の生き物・集落）だけ。
 * 押すものも待ちも無い（CLAUDE.md「炭鉱夫の独り言」）。
 */

const DAY_MS = 24 * 60 * 60_000;

/** 独り言の間隔（遊んだ時間で数える）。いつ来るか読めないよう幅を持たせる */
export const MURMUR_MIN_MS = 8 * 60_000;
export const MURMUR_MAX_MS = 12 * 60_000;
/** 10問のあいだにこれ以上かかったら席を外していたとみなし、遊んだ時間に数えない */
export const MURMUR_IDLE_MS = 5 * 60_000;
/** これ以上あいだが空いたら「一か月ぶり」 */
const RETURN_MS = 28 * DAY_MS;

export interface MurmurContext {
  now: number;
  /** 収録語全体の定着語数 */
  retained: number;
  /** ツルハシの段（0＝石） */
  pickaxe: number;
  facilities: readonly string[];
  hasDrill: boolean;
  /** 直近の回答が続けて外れているか */
  missing: boolean;
  /** 何度も外したあと、いま記述式で正解した語 */
  comeback: { word: string; wrong: number } | null;
}

interface MurmurLine {
  id: string;
  text: string;
  /** 出してよい条件（無ければいつでも） */
  when?: (context: MurmurContext) => boolean;
  /** この独り言を見た人にだけ、days 日以上あとに出す */
  after?: { id: string; days: number };
  /** 一生に1度だけ */
  once?: boolean;
}

/** いつでも出る独り言と、その後の話 */
export const MURMUR_LINES: readonly MurmurLine[] = [
  // 道具と石
  { id: "gloves", text: "手袋、また右だけ破れてる。左ばっかり余るんだよな。" },
  { id: "new-pick", text: "新しいツルハシはよく掘れる。前のやつには、ちょっと言いづらいけど。", when: (c) => c.pickaxe > 0 },
  { id: "polish", text: "銀だと思って一日磨いたのに、鉄。……まあ、きれいな鉄だ。" },
  { id: "corundum", text: "ルビーとサファイアがもとは同じ石？ いや、色が違うだろ。" },
  { id: "forest", text: "石炭って、大昔の木なんだってな。じゃあここ、森だったのか。" },
  { id: "good-sound", text: "お、いい音。中に何か入ってるかもしれん。" },
  // 坑道
  { id: "old-pick", text: "古いツルハシが埋まってる。誰だ、俺より先にここまで来たのは。" },
  { id: "water", text: "水の音がするな。今日はこっち、やめとこう。" },
  { id: "hard", text: "硬い。……いや、硬すぎないか、これ。" },
  { id: "lamp", text: "灯りを消すとどうなるんだ。……暗い。そりゃそうか。" },
  { id: "footprint", text: "知らない足あとがある。誰のだ。……俺か。" },
  { id: "humming", text: "鼻歌がこんなに響くとは。誰もいなくて助かった。" },
  { id: "egg", text: "卵みたいな石だな。違うとは思う。思うけど、一応温めとく。", once: true },
  // 生き物
  { id: "frog", text: "しっ。カエルが寝てる。", once: true },
  { id: "beetle", text: "カブトムシの幼虫か。悪い悪い、まだ寝てていいぞ。" },
  { id: "cicada", text: "セミは何年も土の中にいるんだと。かなわないよなあ。" },
  { id: "mole", text: "モグラのやつ、道具なしであれだけ掘るんだから、ずるい。" },
  // 失敗
  { id: "potato", text: "お、じゃがいも。昼飯に……いや、石だな、これ。" },
  { id: "ladder", text: "まずい、はしごが足りない。……帰るときに考えればいいか。" },
  { id: "far-village", text: "あれ、集落があんなに遠い。どこで曲がったんだ。" },
  { id: "shoelace", text: "靴ひもがほどけてる。きりのいいところで結ぼう、と思って、もう夕方。" },
  { id: "lunch", text: "弁当、どこに置いたっけ。……まさか、埋めた？" },
  { id: "pockets", text: "石を詰めすぎた。ポケットが重くて立てん。" },
  // 続けること
  { id: "goal", text: "目標？ 下。" },
  { id: "one-more", text: "あと一回で休むつもりなんだ。昼から、ずっと。" },
  { id: "bored", text: "掘るばっかりで飽きないかって？ 飽きることに飽きたのさ。" },
  { id: "three-days", text: "三日も休んだのに、穴はそのまま。埋まってるかと思って走ってきたのに。" },
  { id: "pebbles", text: "今日は石ころばっかり。石ころを掘りに来たと思えば、大当たりだ。" },
  // 集落（建てた人にだけ）
  { id: "survey", text: "記録所に俺のことが載ってるらしい。「掘っている」。……それだけ？", when: (c) => c.facilities.includes("survey") },
  { id: "drill", text: "ドリル、速いなあ。うるさいけど、速い。", when: (c) => c.hasDrill },
  // その後（元の独り言を見た人にだけ）
  { id: "frog-gone", text: "カエル、もう起きて出ていったのか。寝床だけ残ってる。", after: { id: "frog", days: 3 }, once: true },
  { id: "egg-still", text: "温めてた石なんだが。……うん、石だな。", after: { id: "egg", days: 3 }, once: true },
  // 石の話（3段。名前が決まるのは前振りのすぐ次）
  { id: "stone-found", text: "綺麗な石をひろった。名前をつけたいな……俺の大好きなものからつけるか……", once: true },
  { id: "stone-named", text: "ひろった石の名前が決まった！ お前は今日から『石』だ！", after: { id: "stone-found", days: 0 }, once: true },
  { id: "stone-broken", text: "『石』が砕けてしまった……安らかに眠れ。", after: { id: "stone-named", days: 3 }, once: true },
];

export interface MurmurState {
  /** 最後の独り言から遊んだ時間 */
  playedMs: number;
  /** 最後に遊んだ時刻（0＝まだ） */
  lastPlayedAt: number;
  /** 独り言ごとの、最後に見た時刻 */
  said: Record<string, number>;
  /** 口にした定着語数の節目（100語ごと） */
  countSaid: number;
  /** 一か月ぶりに戻ってきて、まだ声をかけていない */
  returned: boolean;
}

export interface Murmur {
  id: string;
  text: string;
  /** 定着語数の節目の話なら、その語数 */
  count?: number;
}

const num = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;

export function normalizeMurmur(raw: unknown): MurmurState {
  const value = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const said: Record<string, number> = {};
  if (value.said && typeof value.said === "object") {
    for (const [id, at] of Object.entries(value.said)) if (num(at)) said[id] = num(at);
  }
  return {
    playedMs: num(value.playedMs),
    lastPlayedAt: num(value.lastPlayedAt),
    said,
    countSaid: num(value.countSaid),
    returned: value.returned === true,
  };
}

/** 10問を継ぎ足すたびに、遊んだ時間を進める（席を外していた時間は数えない） */
export function tickMurmur(state: MurmurState, now: number): MurmurState {
  const gap = state.lastPlayedAt > 0 ? Math.max(0, now - state.lastPlayedAt) : 0;
  return {
    ...state,
    playedMs: state.playedMs + (gap < MURMUR_IDLE_MS ? gap : 0),
    lastPlayedAt: now,
    returned: state.returned || gap >= RETURN_MS,
  };
}

const KANJI = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];

/** その語・語数・外れ方に触れる独り言。前に言ってから間が空いているものだけ */
function recordMurmurs(state: MurmurState, c: MurmurContext): Murmur[] {
  const rested = (id: string, days: number) => c.now - (state.said[id] ?? 0) >= days * DAY_MS;
  const found: Murmur[] = [];
  const count = Math.floor(c.retained / 100) * 100;
  // 節目を越えたばかりのときだけ（前から多く覚えている人に、昔の節目を言わない）
  if (count > state.countSaid && c.retained - count < 20) {
    found.push({ id: "count", text: `${count}語。いや、数えてないぞ。……数えてたけど。`, count });
  }
  if (c.missing && rested("missing", 1)) {
    found.push({ id: "missing", text: "外れが続くなあ。安心しろ、こっちも土しか出てない。" });
  }
  if (c.comeback && rested("comeback", 2)) {
    const { word, wrong } = c.comeback;
    found.push({ id: "comeback", text: `「${word}」か。${KANJI[wrong] ?? wrong}回も外したのに、今日は割るんだもんな。` });
  }
  return found;
}

/**
 * いま言う独り言を選ぶ。まだその時でなければ null。
 * random は 0 以上 1 未満（テストで固定できるように渡す）
 */
export function pickMurmur(
  state: MurmurState,
  context: MurmurContext,
  random: () => number = Math.random,
): Murmur | null {
  const { now } = context;
  if (state.returned) {
    return { id: "returned", text: "一か月ぶりじゃないか。だいぶ先に行かせてもらったぞ。" };
  }
  const ready = (line: MurmurLine) => {
    if (line.when && !line.when(context)) return false;
    if (line.once && state.said[line.id]) return false;
    if (!line.after) return true;
    const base = state.said[line.after.id];
    return base !== undefined && now - base >= line.after.days * DAY_MS;
  };
  const naming = MURMUR_LINES.find((line) => line.id === "stone-named" && ready(line));
  // 名前の前振りを忘れないうちに。その日のうちに終わったら、次に始めたときすぐ言う
  const carried = naming && now - state.said["stone-found"] >= DAY_MS / 4;
  const wait = MURMUR_MIN_MS + random() * (MURMUR_MAX_MS - MURMUR_MIN_MS);
  if (!carried && state.playedMs < wait) return null;
  if (naming) return naming;

  const [record] = recordMurmurs(state, context);
  if (record) return record;
  const neighbor = state.said["neighbor"] ?? 0;
  const pool: MurmurLine[] = MURMUR_LINES.filter(ready);
  if (now - neighbor >= 3 * DAY_MS) {
    pool.push({ id: "neighbor", text: "お、隣から音がする。今日も来たか。" });
  }
  // その後の話 → まだ聞いていないもの → 聞いてからいちばん経ったもの、の順
  const follow = pool.filter((line) => line.after);
  const unheard = pool.filter((line) => !state.said[line.id]);
  const oldest = [...pool]
    .sort((a, b) => (state.said[a.id] ?? 0) - (state.said[b.id] ?? 0))
    .slice(0, 5);
  const from = follow.length > 0 ? follow : unheard.length > 0 ? unheard : oldest;
  return from[Math.floor(random() * from.length)] ?? null;
}

/** 独り言の石板が画面に出た（ここで初めて「見た」とする） */
export function sayMurmur(state: MurmurState, murmur: Pick<Murmur, "id" | "count">, now: number): MurmurState {
  return {
    ...state,
    playedMs: 0,
    said: { ...state.said, [murmur.id]: now },
    countSaid: Math.max(state.countSaid, murmur.count ?? 0),
    returned: false,
  };
}
