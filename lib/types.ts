export type PartOfSpeech =
  | "noun"
  | "verb"
  | "adjective"
  | "adverb"
  | "phrase"
  | "phrasal verb"
  | "adverbial phrase"
  | "verb phrase"
  | string;

export interface VocabItem {
  id: string;
  target: string;
  partOfSpeech: PartOfSpeech;
  answers: string[];
  /**
   * 句動詞の意味を一つに固定する、頻出の目的語（`take in` に対する `nutrients` など）。
   * 出題時に `take in [nutrients]` の形で添えるだけで、IDにも判定にも影響しない。
   * 持たない語のほうが多いので任意。データは lib/vocab/collocations.ts。
   */
  collocation?: string;
  /**
   * 句動詞以外の多義語の意味を固定する短い連語（lib/vocab/contextPhrases.ts）。
   * 表示・読み上げ・AI判定では collocation が無いときにこちらを使う
   */
  context?: string;
}

export interface WordStat {
  correct: number;
  wrong: number;
  /**
   * 直近に解答した時刻（epoch ミリ秒）。分散学習の「次にいつ出すか」を決める。
   * 未解答の語、およびこの機能より前に保存されたデータは持たない（undefined）。
   */
  lastAnswered?: number;
  /**
   * 直近で連続して正解した回数。誤答すると 0 に戻る。
   * 復習間隔の段（lib/reviewSchedule.ts の REVIEW_INTERVAL_DAYS）を指す。
   */
  correctStreak?: number;
}

export interface SessionAnswer {
  id: string;
  correct: boolean;
  previousCorrect: number;
  previousWrong: number;
  /** 4択で答えたか。4択の正解は定着として数えない（CLAUDE.md「4択モード」） */
  choice?: boolean;
}

export type GameView = "start" | "study" | "result" | "dashboard";

export interface EvaluationBreakdownItem {
  label: string;
  points: number;
  max: number | null;
  detail: string;
}

/** 解放済みプールの規模に応じた獲得ポイント倍率 */
export interface PoolTier {
  minPool: number;
  multiplier: number;
  label: string;
  /** ダークテーマ用 */
  color: string;
  /** ライトテーマ用（lib/poolTier.ts 参照） */
  lightColor: string;
}

export interface PlayEvaluation {
  grade: string;
  title: string;
  message: string;
  xp: number;
  tier: PoolTier;
  fzm: number;
  breakdown: EvaluationBreakdownItem[];
}

/**
 * 1回答ぶんの採点結果。小テスト形式では回答直後にこれを裏で確定させ、
 * 画面には出さずに10問ぶん貯めてから一気に見せる。
 */
export interface GradeOutcome {
  /**
   * `exact`（完全一致）/ `alternative`（同義語テーブル）/ `ai_approved`（AI承認）
   * / `choice`（4択で正解）/ `wrong`（不正解）/ `blank`（未回答）
   */
  status: string;
  /** status から導いた正誤。表示・集計はこちらを見る */
  correct: boolean;
  /** 不正解のときに見せる、覚えるべき訳語 */
  normalizedAnswers: string[];
  /** 品詞が食い違っているときの指摘 */
  posViolation: string | null;
  /** AIが不正解と判断したときの短い理由 */
  aiFeedback: string | null;
  /** AIが実際に判定を返したときだけ入る（レート制限・未設定・失敗時は無し） */
  aiScore?: number;
}

/** 小テスト1問ぶんの状態 */
export interface QuizEntry {
  /** VOCAB_ITEMS 上の添字。統計の更新先 */
  poolIndex: number;
  item: VocabItem;
  input: string;
  /** 回答を確定して採点に回したか。正誤はここでは分からない */
  committed: boolean;
  /** 採点が返ってきていれば入る。未確定・採点中は null */
  outcome: GradeOutcome | null;
  /** 単語を見せず読み上げだけで出す設問か（lib/audioQuestion.ts）。採点が返ったら単語を見せる */
  audioOnly?: boolean;
  /** 苦手な語か（定着 Lv.1〜2）。出した瞬間に決めて固定する。採掘の配当が上がる */
  weak?: boolean;
  /** 出した瞬間の定着レベル（0＝まだ答えていない新しい語〜5。lib/retention.ts）。石板のゲージに使う */
  level?: 0 | 1 | 2 | 3 | 4 | 5;
  /** 前に間違えた語か（「取り返せ」）。出した瞬間に決めて固定する。正解すれば前に逃したものを取り返せる */
  revenge?: boolean;
  /** 「取り返せ」の札に添える、前に逃したもの（「金鉱石 7,200」など）。出した瞬間に固定する */
  revengeLabel?: string;
  /** 回答欄に初めてカーソルが入った時刻（epoch ミリ秒）。想起時間の起点 */
  shownAt?: number;
  /**
   * 想起時間：shownAt から最初の1文字を打つまで（ミリ秒）。打ち直しても
   * 最初の値のまま。正解でも長ければ間隔を伸ばさない（lib/reviewSchedule.ts）
   */
  recallMs?: number;
  /** 4択の選択肢（lib/choiceQuestion.ts）。出した瞬間に作って固定する */
  choices?: string[];
  /**
   * 4択で答えたか。確定した瞬間の回答の形で決まる。4択の正解は定着として数えず
   * （lib/quizSet.ts）、採掘の報酬も控えめにする（標本は出さない）
   */
  byChoice?: boolean;
  /**
   * 小テストの区切りに挟むフレーバーテキストの石板（lib/miniTest.ts）。設問ではないので、
   * 答える欄を持たず、最初から確定済み（committed）・採点なし（outcome は null）で置く。
   * 集計・統計・採掘・連続正解には数えない（isQuestionEntry）
   */
  flavor?: { title: string; note: string; murmur?: { id: string; count?: number } };
  /**
   * 小テストのループで出し直した設問か。同じループの中で答えを見たばかりの語なので、
   * 正解も誤答も統計（定着）には数えない。最初に出したときの回答だけを数える
   */
  retry?: boolean;
  /** 小テストで出した設問なら、そのループの通し番号（lib/miniTest.ts の round） */
  miniRound?: number;
}
