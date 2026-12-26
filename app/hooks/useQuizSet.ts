import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { normalizeAnswer } from "@/lib/answerNormalization";
import { gradeAnswer } from "@/lib/gradeAnswer";
import { isCorrectChoice } from "@/lib/choiceQuestion";
import { canAdvanceWindow, isQuestionEntry, isSettled } from "@/lib/quizSet";
import { QuizEntry, VocabItem } from "@/lib/types";

interface UseQuizSetProps {
  approvedAnswers?: Record<string, string[]>;
  rejectedAnswers?: Record<string, string[]>;
  /** AIが正解と認めた回答を記憶するコールバック。次回は往復を省ける */
  onAiApproved?: (wordId: string, normalizedAnswer: string) => void;
  /** AIが不正解と判定した回答を記憶するコールバック */
  onAiRejected?: (wordId: string, normalizedAnswer: string) => void;
}

export interface PickedQuestion {
  poolIndex: number;
  item: VocabItem;
  /** 単語を見せず読み上げだけで出すか */
  audioOnly?: boolean;
  /** 苦手な語か（採掘の配当が上がり、「苦手」のバッジを出す） */
  weak?: boolean;
  /** 出した瞬間の定着レベル（0＝新しい語〜5）。石板のゲージとNEWの札に使う */
  level?: 0 | 1 | 2 | 3 | 4 | 5;
  /** 前に間違えた語か（「取り返せ」。正解すれば前に逃したものを取り返せる） */
  revenge?: boolean;
  /** 札に添える、前に逃したもの */
  revengeLabel?: string;
  /** 4択の選択肢。4択で答えるときに使う */
  choices?: string[];
  /** 小テストのループで出し直した設問か（統計に数えない） */
  retry?: boolean;
  /** 小テストで出した設問なら、そのループの通し番号 */
  miniRound?: number;
}

/** 文字だけの石板（小テストの区切り・炭鉱夫の独り言）。答える欄を持たない */
export interface FlavorSlab {
  flavor: NonNullable<QuizEntry["flavor"]>;
}

let flavorSerial = 0;

/** フレーバーテキストの石板を答案の1行にする。最初から確定済み・採点なしで置く */
function flavorEntry({ flavor }: FlavorSlab): QuizEntry {
  flavorSerial += 1;
  return {
    poolIndex: -1,
    item: { id: `flavor:${flavorSerial}`, target: "", partOfSpeech: "", answers: [] },
    input: "",
    committed: true,
    outcome: null,
    flavor,
  };
}

function toEntry({
  poolIndex,
  item,
  audioOnly,
  weak,
  level,
  revenge,
  revengeLabel,
  choices,
  retry,
  miniRound,
}: PickedQuestion): QuizEntry {
  return {
    poolIndex,
    item,
    input: "",
    committed: false,
    outcome: null,
    ...(audioOnly ? { audioOnly: true } : {}),
    ...(weak ? { weak: true } : {}),
    ...(level !== undefined ? { level } : {}),
    ...(revenge ? { revenge: true } : {}),
    ...(revengeLabel ? { revengeLabel } : {}),
    ...(choices ? { choices } : {}),
    ...(retry ? { retry: true } : {}),
    ...(miniRound !== undefined ? { miniRound } : {}),
  };
}

function toRow(row: PickedQuestion | FlavorSlab): QuizEntry {
  return "flavor" in row ? flavorEntry(row) : toEntry(row);
}

/**
 * 10問の小テストを1セットとして扱うセッション状態。
 *
 * 1問ずつ「回答 → 採点待ち → 正誤 → 次へ」と進む代わりに、確定した回答から
 * 順に裏で採点する。採点の往復は次の設問を打つ時間と並走するので、
 * 待ち時間がコアループから消える。正誤は設問ごとに採点が返り次第見せる
 * （随時採点）。ただし前の設問の答え合わせを見ないまま次の設問が出ることは
 * ない——窓を進めてよいかは `canAdvance`（lib/quizSet.ts の
 * `canAdvanceWindow`）が判定する。
 */
export function useQuizSet({
  approvedAnswers = {},
  rejectedAnswers = {},
  onAiApproved,
  onAiRejected,
}: UseQuizSetProps) {
  const [entries, setEntries] = useState<QuizEntry[]>([]);
  /** セットを組み直すたびに増える。初期フォーカスなどの起点に使う */
  const [setId, setSetId] = useState<number>(0);

  // 非同期の採点結果が返ってきた時点の最新状態を同期的に読むための鏡。
  // 採点はユーザーの入力と並走するので、setState の反映を待てない。
  const entriesRef = useRef<QuizEntry[]>([]);
  /** 設問ごとの採点リクエスト番号。打ち直されたら古い結果を捨てる */
  const requestIdsRef = useRef<number[]>([]);

  // 採点は入力と並走するので、commit を作り直さずに最新の記憶キャッシュと
  // コールバックへ届くようにしておく。
  const latest = useRef({ approvedAnswers, rejectedAnswers, onAiApproved, onAiRejected });
  useEffect(() => {
    latest.current = { approvedAnswers, rejectedAnswers, onAiApproved, onAiRejected };
  }, [approvedAnswers, rejectedAnswers, onAiApproved, onAiRejected]);

  const apply = useCallback((updater: (prev: QuizEntry[]) => QuizEntry[]) => {
    const next = updater(entriesRef.current);
    if (next === entriesRef.current) return;
    entriesRef.current = next;
    setEntries(next);
  }, []);

  /** 新しい10問でセットを組み直す */
  const startSet = useCallback((picked: (PickedQuestion | FlavorSlab)[]) => {
    // 飛んでいる採点が新しいセットの設問に紛れ込まないよう番号を進める
    requestIdsRef.current = picked.map((_, slot) => (requestIdsRef.current[slot] ?? 0) + 1);
    const next = picked.map(toRow);
    entriesRef.current = next;
    setEntries(next);
    setSetId((id) => id + 1);
  }, []);

  /**
   * いまの答案の後ろに次の10問を継ぎ足す（区切り無しで出題を流し続ける）。
   * 既存の設問・飛んでいる採点には触れない。
   */
  const appendSet = useCallback((picked: (PickedQuestion | FlavorSlab)[]) => {
    if (picked.length === 0) return;
    const added = picked.map(toRow);
    apply((prev) => [...prev, ...added]);
  }, [apply]);

  /**
   * from 番目から後ろの、まだ確定していない設問を取り除く（出題の流れを切り替えたとき、
   * 先に継ぎ足してあった分を入れ替えるため）。確定済みの設問が混じっていれば何もしない。
   * 取り除いたら true
   */
  const truncate = useCallback((from: number) => {
    const prev = entriesRef.current;
    if (from >= prev.length) return false;
    if (prev.slice(from).some((entry) => entry.committed && isQuestionEntry(entry))) return false;
    for (let slot = from; slot < prev.length; slot += 1) {
      requestIdsRef.current[slot] = (requestIdsRef.current[slot] ?? 0) + 1;
    }
    apply((current) => current.slice(0, from));
    return true;
  }, [apply]);

  /** 同じ操作の中で継ぎ足した直後でも、最新の設問数を読む */
  const size = useCallback(() => entriesRef.current.length, []);

  /**
   * 回答欄に初めてカーソルが入った時刻を記録する（想起時間の起点）。
   * 戻って開き直しても最初の時刻のまま。描画には影響しないので鏡だけ書き換え、
   * 再描画は起こさない（次の setState で一緒に反映される）。
   */
  const markShown = useCallback((slot: number) => {
    const entry = entriesRef.current[slot];
    if (!entry || entry.shownAt !== undefined) return;
    const next = [...entriesRef.current];
    next[slot] = { ...entry, shownAt: Date.now() };
    entriesRef.current = next;
  }, []);

  const setInput = useCallback((slot: number, value: string) => {
    const entry = entriesRef.current[slot];
    if (!entry || entry.input === value) return;
    // 打ち直したら、その設問について飛んでいる採点の結果は捨てる
    requestIdsRef.current[slot] = (requestIdsRef.current[slot] ?? 0) + 1;
    // 最初の1文字を打った時点で想起時間を確定する
    const recallMs =
      entry.recallMs === undefined && entry.shownAt !== undefined && value.length > 0
        ? Date.now() - entry.shownAt
        : entry.recallMs;
    apply((prev) => {
      const next = [...prev];
      next[slot] = { ...prev[slot], input: value, committed: false, outcome: null, recallMs };
      return next;
    });
  }, [apply]);

  /**
   * 回答を確定し、採点を裏で走らせる。呼び出し側は結果を待たない。
   * 確定済みの設問を確定し直すことはない（同じ回答を二度採点しない）。
   */
  const commit = useCallback((slot: number) => {
    const entry = entriesRef.current[slot];
    if (!entry || entry.committed) return;

    const requestId = (requestIdsRef.current[slot] ?? 0) + 1;
    requestIdsRef.current[slot] = requestId;

    apply((prev) => {
      const next = [...prev];
      next[slot] = { ...prev[slot], committed: true, outcome: null };
      return next;
    });

    const { approvedAnswers: approved, rejectedAnswers: rejected } = latest.current;
    void gradeAnswer({
      item: entry.item,
      answerText: entry.input,
      approvedAnswers: approved,
      rejectedAnswers: rejected,
    }).then((outcome) => {
      // 打ち直された／セットが組み直された設問の結果は捨てる
      if (requestIdsRef.current[slot] !== requestId) return;

      const user = normalizeAnswer(entry.input);
      if (user && outcome.status === "ai_approved") {
        latest.current.onAiApproved?.(entry.item.id, user);
      }
      // aiScore が付いているのはAIが実際に判定を返したときだけ
      // （レート制限・未設定・タイムアウト時は付かない）
      if (user && outcome.status === "wrong" && typeof outcome.aiScore === "number") {
        latest.current.onAiRejected?.(entry.item.id, user);
      }

      apply((prev) => {
        const current = prev[slot];
        if (!current?.committed) return prev;
        const next = [...prev];
        next[slot] = { ...current, outcome };
        return next;
      });
    });
  }, [apply]);

  /**
   * 4択で選んだ訳語を確定する。答え合わせは手元で済むので、採点はその場で返る
   * （AI判定の往復は無い）。確定済みの設問は選び直せない。
   */
  const commitChoice = useCallback((slot: number, chosen: string) => {
    const entry = entriesRef.current[slot];
    if (!entry || entry.committed) return;
    // 飛んでいる記述式の採点があれば捨てる
    requestIdsRef.current[slot] = (requestIdsRef.current[slot] ?? 0) + 1;
    const correct = isCorrectChoice(entry.item, chosen);
    const recallMs =
      entry.recallMs ?? (entry.shownAt !== undefined ? Date.now() - entry.shownAt : undefined);
    apply((prev) => {
      const next = [...prev];
      next[slot] = {
        ...prev[slot],
        input: chosen,
        committed: true,
        byChoice: true,
        recallMs,
        outcome: {
          status: correct ? "choice" : "wrong",
          correct,
          normalizedAnswers: entry.item.answers,
          posViolation: null,
          aiFeedback: null,
        },
      };
      return next;
    });
  }, [apply]);

  /**
   * commit 直後にも使えるよう、state ではなく鏡から窓を進めてよいかを読む。
   * ユーザー操作の中（Enter・確定ボタン）で同期的に判定してこそ、進んだ先の
   * 入力欄へ同じ操作の中でフォーカスでき、スマホのキーボードが閉じない。
   */
  const canAdvance = useCallback(
    (windowStart: number) => canAdvanceWindow(entriesRef.current, windowStart),
    [],
  );

  // 小テストの区切りに挟むフレーバーテキストの石板は設問ではないので数えない
  const answeredCount = useMemo(
    () => entries.filter((e) => e.committed && isQuestionEntry(e)).length,
    [entries],
  );
  const allCommitted = entries.length > 0 && entries.every((e) => e.committed);
  const allGraded = allCommitted && entries.every(isSettled);

  return {
    entries,
    setId,
    startSet,
    appendSet,
    truncate,
    size,
    markShown,
    setInput,
    commit,
    commitChoice,
    canAdvance,
    answeredCount,
    allCommitted,
    allGraded,
  };
}
