"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter, usePathname } from "next/navigation";
import { flushSync } from "react-dom";
import { normalizeMurmur, pickMurmur, sayMurmur, tickMurmur } from "@/lib/minerMurmur";
import { FlavorSlab, PickedQuestion, useQuizSet } from "../hooks/useQuizSet";
import { useVocabPool } from "../hooks/useVocabPool";
import { useClickSound } from "../hooks/useClickSound";
import { getSoundVolume, setSoundVolume } from "@/lib/clickSound";
import {
  isPronunciationEnabled,
  setPronunciationEnabled,
  getPronunciationVolume,
  setPronunciationVolume,
  speakEnglishWord,
  canSpeak,
} from "@/lib/speech";
import { isAudioOnlyEnabled, pickAudioOnlySlots } from "@/lib/audioQuestion";
import { useVisualViewportVars } from "../hooks/useVisualViewport";
import { buildChoices } from "@/lib/choiceQuestion";
import {
  AnswerStyle,
  DEFAULT_ANSWER_STYLE,
  loadAnswerStyle,
  saveAnswerStyle,
} from "@/lib/answerStyle";
import { useCloudSync } from "../hooks/useCloudSync";

import { evaluatePlay } from "@/lib/playEvaluation";
import {
  ChunkBound,
  applySetToStats,
  isQuestionEntry,
  isSettled,
  resolveResultContinue,
  trimChunkBounds,
  windowSlots,
  summarizeSet,
  QUIZ_WINDOW_SIZE,
} from "@/lib/quizSet";
import {
  MINI_SET_SIZE,
  MiniTestState,
  StudyMode,
  advanceRound,
  dropUnknownWords,
  isRoundClear,
  missedWords,
  nextBatch,
  normalizeMiniTestState,
  pickCheckWords,
  recordAnswer,
  startFlavor,
  startLearnSet,
} from "@/lib/miniTest";
import { pickReaskIndices } from "@/lib/reask";
import { composeSet } from "@/lib/setComposer";
import { evaluateUnlockGate } from "@/lib/unlockGate";
import { PoolMap, buildPoolMap } from "@/lib/poolMap";
import {
  LapState,
  createLapState,
  isLapLocked,
  normalizeLapState,
  pickLapSet,
} from "@/lib/lapOrder";
import { getPoolTier } from "@/lib/poolTier";
import { DIFFICULTY_ORDERED_INDICES, VOCAB_ITEMS, getConfusable } from "@/lib/vocab";

/** 語ごとの難易度の順位（小さいほどやさしい）。新しい語を取り込む順番に使う */
const DIFFICULTY_RANK = new Map<number, number>(
  DIFFICULTY_ORDERED_INDICES.map((index, rank) => [index, rank]),
);
/** 語の安定ID → VOCAB_ITEMS の添字。小テストの状態は ID で保存している */
const ID_TO_INDEX = new Map<string, number>(VOCAB_ITEMS.map((item, index) => [item.id, index]));

function isAttemptedStat(stat: WordStat | undefined): boolean {
  return (stat?.correct ?? 0) + (stat?.wrong ?? 0) > 0;
}
import { getPromptPhrase } from "@/lib/vocab/phrase";
import {
  buildStatsMapFromStoredProgress,
  hydrateStats,
  migrateApprovedAnswers,
  migrateRejectedAnswers,
} from "@/lib/wordProgress";
import {
  countRetained,
  countRetentionGain,
  countRetentionLevels,
  getRetentionLevel,
  isRetentionMoment,
  newerStat,
  statAfterAnswer,
} from "@/lib/retention";
import { GAME, STORAGE_KEYS, SOUND } from "@/lib/constants";
import {
  EMPTY_STREAK,
  StreakState,
  normalizeStreak,
  recordPlay,
  toDateKey,
} from "@/lib/streak";
import {
  CalendarDay,
  DailyGainPoint,
  DailyProgressMap,
  EMPTY_DAILY_PROGRESS,
  getActivityCalendar,
  getDailyGains,
  normalizeDailyProgress,
  recordDailyProgress,
} from "@/lib/dailyProgress";
import {
  DailyTimeMap,
  clampSetDuration,
  getTodayTime,
  normalizeDailyTime,
  recordStudyTime,
} from "@/lib/studyTime";
import { ExamPlan, buildExamPlan, getPacePerDay, normalizeExamDate } from "@/lib/examPlan";
import {
  DailySetsMap,
  clampDailyGoal,
  getTodaySets,
  normalizeDailySets,
  recordSetCompleted,
} from "@/lib/dailyGoal";
import { collectPlayedDates, getWeeklyGoalStatus } from "@/lib/weeklyGoal";
import { WordStat, PlayEvaluation, SessionAnswer, QuizEntry } from "@/lib/types";
import storage from "@/lib/storage";
import { StudyScreenProps } from "../components/game/StudyScreen";
import {
  MineView,
  REVERSAL_REVEAL_MS,
  REVERSAL_TEASE_MS,
  SlotDig,
} from "../components/game/Mine";
import {
  BlockBonus,
  FacilityId,
  FeverEvent,
  Find,
  MiningState,
  RESOURCE_ORES,
  ResourceId,
  SPECIMENS,
  STRATA,
  Specimen,
  countCollected,
  averageAmount,
  createMiningState,
  clearRevenge,
  lostFindFor,
  lostFindLabel,
  lostFindOf,
  markRevenge,
  reserveDepth,
  resourceValue,
  swingsToCeiling,
  omenStepsFor,
  OmenStep,
  peekAt,
  digAt,
  choiceDigsSpecimen,
  gainHeat,
  inFever,
  HEAT_MAX,
  normalizeMiningState,
  unlockedStrata,
} from "@/lib/mining";
import {
  playCombo,
  playDiscovery,
  playGain,
  playMiss,
  playRarity,
  playRetained,
  playReversal,
  playSwing,
  playUnlock,
} from "@/lib/mineSound";
import { comboOf, isComboMilestone } from "@/lib/combo";
import { discoveryTiming, findId } from "@/lib/discovery";
import { findDisplayRank } from "@/lib/rarity";
import {
  DEFAULT_PACHINKO,
  PachinkoFeature,
  PachinkoSettings,
  loadPachinko,
  savePachinko,
} from "@/lib/pachinkoSettings";
import { DEFAULT_ECONOMY, EconomySettings, loadEconomy, saveEconomy } from "@/lib/economySettings";
import {
  DRILL_SLOTS,
  DrillBlock,
  DrillReport,
  collectDrills,
  drillBlockedBy,
  drillLandCost,
  drillReport,
  drillRetainedRequired,
  drillStepCost,
  drillTotalLevel,
  nextDrillStep,
  openDrillSlot,
  pauseDrills,
  resumeDrills,
  upgradeDrill,
} from "@/lib/drills";
import type { DrillKind } from "@/lib/drills";
import {
  FACILITIES,
  PICKAXES,
  buildFacility,
  costProgress,
  hasFacility,
  nextPickaxe,
  REFINERY_FLOOR_STEP,
  REFINERY_LEVEL_MAX,
  refineryCost,
  refineryMaxed,
  upgradePickaxe,
  upgradeRefinery,
} from "@/lib/mineEconomy";
import { houseCount } from "@/lib/villageGrowth";
import { drillsFullAt, nextVillageGoal, villageHasNews } from "@/lib/villageGoal";

/** 手元に残す採掘の記録の数。区切り無しで流れ続けるので直近ぶんだけ */
const MINE_LOG_LIMIT = 60;
/** 予告なし（同じ配列を使い回して、表示の作り直しを起こさない） */
const NO_OMEN: OmenStep[] = [];

/** 設問ごとに、問題が出た瞬間に割り当てたブロック（深さと上乗せ） */
interface SlotReservation {
  depth: number;
  bonus: BlockBonus;
}

const APPROVED_ANSWERS_KEY = "vocab-approved-answers";

/**
 * 採掘で「苦手」として配当を上げる語か。出題済みでまだ定着していない段階
 * （Lv.1：一度も正解していない／Lv.2：正解1回）。未出題の語は含めない。
 */
function isWeakForMining(stat: WordStat | undefined): boolean {
  const level = getRetentionLevel(stat);
  return level === 1 || level === 2;
}
const REJECTED_ANSWERS_KEY = "vocab-rejected-answers";

interface SettingsProps {
  isOpen: boolean;
  onClose: () => void;
  soundVolume: number;
  onSoundVolumeChange: (value: number) => void;
  pronunciationEnabled: boolean;
  onPronunciationToggle: () => void;
  pronunciationVolume: number;
  onPronunciationVolumeChange: (value: number) => void;
  examDate: string | null;
  onExamDateChange: (value: string | null) => void;
  dailyGoal: number;
  onDailyGoalChange: (value: number) => void;
  cloudSync: ReturnType<typeof useCloudSync>;
  /** パチンコ寄りの演出・機能のオンオフ */
  pachinko: PachinkoSettings;
  onPachinkoChange: (id: PachinkoFeature, enabled: boolean) => void;
  /** 施設・経済（集落）のオンオフ。オフは一時停止 */
  economyEnabled: boolean;
  onEconomyChange: (enabled: boolean) => void;
}

export interface ProgressProps {
  /** 全収録語を定着レベル（未出題＋Lv.1〜Lv.5の6段階）ごとに数えたもの */
  levelCounts: number[];
  /** 収録語の総数。ドーナツの分母 */
  totalWords: number;
  /** 直近14日ぶんの、定着語数の推移と前日比 */
  dailyGains: DailyGainPoint[];
  /** 試験日が設定されていれば、残り日数と定着ペースの見積もり */
  exam: (ExamPlan & { examDate: string }) | null;
  /** 直近8週の学習カレンダー（月曜始まり、古い週が先頭） */
  calendar: CalendarDay[][];
  /** 収録語全体を解放の段階ごとの地層に分けた図（今どこまで解放したか） */
  poolMap: PoolMap;
  /** 鉱物図鑑と資源の在庫 */
  mine: {
    specimens: { specimen: Specimen; count: number; unlocked: boolean }[];
    resources: {
      id: ResourceId;
      name: string;
      color: string;
      count: number;
      /** レア度（星の数） */
      rarity: number;
    }[];
    /** 資源の在庫の価値の合計（数 × 鉱石ごとの倍率） */
    resourceValue: number;
    depth: number;
    collected: number;
  };
}

/** 費用1行ぶん（鉱石・要る数・持っている数） */
export interface CostLine {
  id: ResourceId;
  name: string;
  color: string;
  need: number;
  have: number;
}

/** 地上の集落（`/village`）。鉱石を払ってツルハシを強くし、施設を建てる */
export interface VillageProps {
  /** 施設・経済のオンオフ。オフの間は集落ページが停止中の案内だけを出す */
  enabled: boolean;
  /** 復元前は false（その間は何も建てられない） */
  ready: boolean;
  resources: { id: ResourceId; name: string; color: string; count: number; rarity: number }[];
  pickaxe: {
    /** いまの段（0：石〜3：金剛） */
    level: number;
    /** 全段のツルハシと、その段で新しく掘れる鉱石（絵で並べる） */
    all: { name: string; ores: { id: ResourceId; name: string; color: string }[] }[];
    current: string;
    /** いまのツルハシで掘れる鉱石 */
    mineable: string[];
    next: {
      name: string;
      unlocks: string[];
      cost: CostLine[];
      affordable: boolean;
      progress: number;
      /** 要る定着語数 */
      retainedNeeded: number;
    } | null;
  };
  facilities: {
    id: FacilityId;
    name: string;
    feature: string;
    built: boolean;
    cost: CostLine[];
    affordable: boolean;
    /** 建てるのに要る定着語数 */
    retainedNeeded: number;
  }[];
  /** いまの定着語数（施設・ツルハシ・ドリルの条件） */
  retained: number;
  refinery: {
    level: number;
    levelMax: number;
    /** 正解1問で掘れる数の平均（いま・1段上げたあと・増産所が無いとき） */
    average: number;
    averageNext: number;
    averageBase: number;
    /** 上限に届いていれば null */
    cost: CostLine[] | null;
    affordable: boolean;
  };
  /** 自動採掘場（ドリル）。枠の開放は金、建設・強化は鉄・銅、稼働は石炭 */
  drills: {
    /** 開放した枠の数 */
    slots: number;
    /** 枠ごとのLv（長さ10。0：未建設） */
    levels: number[];
    /** 枠ごとに置いたドリルの種類（長さ10。空き枠は意味を持たない） */
    kinds: DrillKind[];
    totalLevel: number;
    /** 次に進める段（1〜100）。最後なら null */
    nextStep: number | null;
    /** いまの定着語数と、次の段に要る定着語数 */
    retained: number;
    retainedNeeded: number | null;
    /** 次の枠の土地代（全部開いていれば null）と、足りているか */
    landCost: CostLine[] | null;
    landAffordable: boolean;
    /** 次の段の建設・強化費 */
    stepCost: CostLine[] | null;
    /** 枠ごとに、進められない理由（"ok" なら進められる） */
    blocked: DrillBlock[];
    coal: number;
    /** 時刻を渡すと、いま回収したときの中身を返す */
    report: (now: number) => DrillReport;
    onOpen: () => void;
    /** 1段進める。空いた枠では kind のドリルを置く */
    onUpgrade: (slot: number, kind: DrillKind) => void;
    onCollect: () => void;
  };
  /** 集落の奥に建っている家の数（lib/villageGrowth.ts。工業が進むほど増える。見た目だけ） */
  houses: number;
  onUpgradePickaxe: () => void;
  onBuild: (id: FacilityId) => void;
  onUpgradeRefinery: () => void;
}

/** 施設を建てると開く機能。建てるまでは使えない */
export interface UnlockedFeatures {
  /** 記録所：進捗ページ */
  progress: boolean;
  /** 新語の発掘場：小テスト */
  miniTest: boolean;
  /** 苦手特訓場：小テストのセットの間に確認テストを挟む */
  checkTest: boolean;
}

interface QuizGameContextValue {
  phase: "quiz" | "result";
  vocabIsEmpty: boolean;
  study: Omit<StudyScreenProps, "phase">;
  settings: SettingsProps;
  progress: ProgressProps;
  village: VillageProps;
  unlocked: UnlockedFeatures;
}

const QuizGameContext = createContext<QuizGameContextValue | null>(null);

/**
 * クイズ本編の状態と、結果発表への遷移をまとめて持つプロバイダ。
 *
 * 10問を一枚の小テストとして出し、英単語を見て日本語訳をタイピングで答える。
 * 答案は1セット10問のまま、画面に出るのは常に窓の3問（上＝採点中／採点済み、
 * 下＝いま回答中）で、スクロールしない。
 * 確定した回答はその場で裏の採点へ回り（完全一致で拾えない表記ゆれは
 * /api/check が形態素解析→AI判定まで1往復で確定させる）、正誤は設問ごとに
 * 採点が返り次第見せる（随時採点）。採点の往復は次の問題を打つ時間と重なって
 * 消えるので、上の答え合わせを見終えたころには下も打ち終わっている。
 * 上の答え合わせを見ないまま下が繰り上がることはない（下を確定しても、
 * 上の採点が済むまでは窓が進まない）。
 *
 * 結果発表は `/result` への画面遷移として見せる。状態はレイアウト直下の
 * この Provider に置いているので、遷移をまたいでも採点中の裏処理や
 * クラウド同期は途切れない。
 */
export function QuizGameProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  /** 問題ウィンドウの中身。`/` が出題、`/result` が結果発表 */
  const [phase, setPhase] = useState<"quiz" | "result">("quiz");
  /**
   * 出題中に見せる窓（3問）の「上」の添字。上＝採点中／採点済み、下のほう＝いま回答中。
   * 常に前進のみで、`canAdvance` が許すとき（下を確定していて、上の採点が
   * すでに返っているとき）だけ1つ進む。
   */
  const [windowStart, setWindowStart] = useState<number>(0);
  const [stats, setStats] = useState<WordStat[]>(() =>
    VOCAB_ITEMS.map(() => ({ correct: 0, wrong: 0 })),
  );
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [resultEvaluation, setResultEvaluation] = useState<PlayEvaluation | null>(null);
  /** 締めたセットの成績。結果発表と定着ドーナツはこれだけを見る */
  const [setAnswers, setSetAnswers] = useState<SessionAnswer[]>([]);
  const [setScore, setSetScore] = useState<number>(0);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [soundVolume, setSoundVolumeState] = useState<number>(SOUND.DEFAULT_VOLUME);
  const [pronunciationEnabled, setPronunciationEnabledState] = useState<boolean>(true);
  const [pronunciationVolume, setPronunciationVolumeState] = useState<number>(1);
  const [isComposing, setIsComposing] = useState<boolean>(false);
  /** 同一セッションで連続プレイした回数。多いほどフロー係数が上がる */
  const [flowPlayCount, setFlowPlayCount] = useState<number>(1);
  /**
   * 周回出題の進み具合（lib/lapOrder.ts）。GAME.LAP_LOCK_COUNT 周を終えるまでは
   * 苦手パーソナライズを止め、全語をシャッフル順で流す。保存値の復元前は null。
   */
  const [lapState, setLapState] = useState<LapState | null>(null);
  /** 出題中のセットを解き終えたときの周回状態（締めで周回の表示に使う） */
  const pendingLapRef = useRef<LapState | null>(null);
  /** 最後に引いた時点の周回状態。継ぎ足しの抽選はこれを起点にする */
  const lapRef = useRef<LapState | null>(null);
  /** 締めたセットが周回出題だったか。結果発表で周回の進み具合を出すかどうか */
  const [resultFromLap, setResultFromLap] = useState<boolean>(false);

  /** 設問ごとの回答欄。Enter で次の設問へフォーカスを送るのに使う */
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const didLoadFromStorageRef = useRef<boolean>(false);
  const resultUnlockAppliedRef = useRef<boolean>(false);
  /**
   * 「次のセットへ」を通してよくなる起点。結果発表が出た時刻から始まり、
   * 勢いで余った入力を弾くたびに今へずれる（lib/quizSet.ts の
   * resolveResultContinue）。
   */
  const continueGateAtRef = useRef<number>(0);
  /**
   * 遷移先の phase。router.push は非同期なので、URL が実際にそこへ着くまで
   * phase を先に変えない（先に変えると、まだ着いていない URL の上に
   * 結果発表の「次のセットへ」ボタンが押せる状態で出てしまう）。
   */
  const pendingPhaseRef = useRef<"quiz" | "result" | null>(null);

  /**
   * 採掘の状態（lib/mining.ts）。正解で保留に振りを積み、結果発表で消化する。
   * 復元前は null（その間は積みも掘りもしない）。
   */
  const [mining, setMining] = useState<MiningState | null>(null);
  /**
   * 採掘の状態の鏡。問題を出した瞬間の深さの割り当てと、採点が返ったときの
   * 掘削を同じ操作の中で続けて行うので、state の反映を待たずに読み書きする。
   */
  const miningRef = useRef<MiningState | null>(null);
  useEffect(() => {
    miningRef.current = mining;
  }, [mining]);
  /**
   * パチンコ寄りの演出・機能（予告・確変・天井）のオンオフ。既定はすべてオフ
   * （lib/pachinkoSettings.ts）。割り当て・掘削は同じ操作の中で読むので鏡も持つ。
   */
  const [pachinko, setPachinko] = useState<PachinkoSettings>(DEFAULT_PACHINKO);
  const pachinkoRef = useRef<PachinkoSettings>(DEFAULT_PACHINKO);
  const [economy, setEconomy] = useState<EconomySettings>(DEFAULT_ECONOMY);
  const handlePachinkoChange = useCallback((id: PachinkoFeature, enabled: boolean) => {
    const next = { ...pachinkoRef.current, [id]: enabled };
    pachinkoRef.current = next;
    setPachinko(next);
    savePachinko(next);
  }, []);
  /**
   * 回答の形（記述式／4択）。既定は記述式。4択はスマホで量をこなす補助で、
   * 出題画面のヘッダーからいつでも切り替えられる（CLAUDE.md「4択モード」）。
   * 切り替えはまだ確定していない設問にだけ効く（確定済みの設問は答えた形のまま）。
   */
  const [answerStyle, setAnswerStyleState] = useState<AnswerStyle>(DEFAULT_ANSWER_STYLE);
  const handleAnswerStyleChange = useCallback((next: AnswerStyle) => {
    setAnswerStyleState(next);
    saveAnswerStyle(next);
    // 4択へ切り替えたらキーボードを閉じる（打たないので画面を広く使う）
    if (next === "choice" && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);
  useEffect(() => {
    queueMicrotask(() => setAnswerStyleState(loadAnswerStyle()));
  }, []);

  /**
   * 出題の流れ（流し続ける／小テスト）と、小テストの進み具合（lib/miniTest.ts）。
   * 継ぎ足し・採点の受け取りは同じ操作の中で読むので鏡も持つ
   */
  const [studyMode, setStudyModeState] = useState<StudyMode>("stream");
  const studyModeRef = useRef<StudyMode>("stream");
  const [miniTest, setMiniTestState] = useState<MiniTestState | null>(null);
  const miniTestRef = useRef<MiniTestState | null>(null);
  const setMiniTest = useCallback((next: MiniTestState | null) => {
    miniTestRef.current = next;
    setMiniTestState(next);
    storage.set(STORAGE_KEYS.MINI_TEST, next);
  }, []);
  /** 小テストの採点を受け取り済みの設問（`${setId}-${slot}`） */
  const processedMiniRef = useRef<Set<string>>(new Set());
  /** 小テストに入った直後か（最初の継ぎ足しで始まりの札を出す） */
  const miniStartFlavorRef = useRef<boolean>(false);
  /**
   * 小テストで継ぎ足した設問の、まだ締めの範囲に入れていない先頭。小テストは
   * 数語ずつ継ぎ足すので、10問以上たまったところで1つの範囲として締める
   */
  const miniChunkStartRef = useRef<number | null>(null);

  const updateMining = useCallback((next: MiningState) => {
    miningRef.current = next;
    setMining(next);
  }, []);
  /** 施設・経済のオンオフ（lib/economySettings.ts）。既定はオン */
  const handleEconomyChange = useCallback((enabled: boolean) => {
    const next = { enabled };
    setEconomy(next);
    saveEconomy(next);
    // ドリルの時計はオフの間止め、オンに戻すと続きから動かす
    const current = miningRef.current;
    if (current) {
      const now = Date.now();
      updateMining(enabled ? resumeDrills(current, now) : pauseDrills(current, now));
    }
  }, [updateMining]);

  /**
   * いまのセットで掘り出したもの。どの設問の正解で掘ったか（slot）も持ち、
   * その設問の石板に当たりを出す。前の端末操作から持ち越した振りは slot が null。
   * セットが変われば（setId で）空として扱う。
   */
  const [mineLog, setMineLog] = useState<
    { setId: number; slot: number; find: Find; missed: boolean; retained: boolean }[]
  >([]);
  /** 炭鉱夫がツルハシを振った回数（外れも振る）。振るアニメーションの合図 */
  const [swingCount, setSwingCount] = useState(0);

  /** 10問ぶんを締めるたびに進む。区切りの裏でクラウド同期を走らせる合図 */
  const [syncTick, setSyncTick] = useState<number>(0);

  const [dailyStreak, setDailyStreak] = useState<StreakState>(EMPTY_STREAK);
  const [dailyProgress, setDailyProgress] = useState<DailyProgressMap>(EMPTY_DAILY_PROGRESS);
  /** 1日の学習時間（端末ローカル）と、締めたセットの所要時間 */
  const [dailyTime, setDailyTime] = useState<DailyTimeMap>({});
  const [setDurationMs, setSetDurationMs] = useState<number>(0);
  /**
   * いまのセットで最初に打ち始めた時刻。出題画面を開いたまま置いておいた
   * 時間を数えないよう、セットの組み立てではなく最初の入力から測る。
   */
  const setStartedAtRef = useRef<number | null>(null);
  /** 受験予定日（"YYYY-MM-DD"）。端末ローカルだけで持つ */
  const [examDate, setExamDate] = useState<string | null>(null);
  /** 今日何セット解き終えたか（1日の目標用）。端末ローカルだけで持つ */
  const [dailySets, setDailySets] = useState<DailySetsMap>({});
  const [dailyGoal, setDailyGoalState] = useState<number>(GAME.DAILY_GOAL_DEFAULT);
  const [approvedAnswers, setApprovedAnswers] = useState<Record<string, string[]>>(() => {
    // 旧ID `w${i}` で保存されたキーもここで安定IDへ移行する
    try {
      return migrateApprovedAnswers(
        JSON.parse(localStorage.getItem(APPROVED_ANSWERS_KEY) ?? "{}"),
      );
    } catch { return {}; }
  });
  const [rejectedAnswers, setRejectedAnswers] = useState<Record<string, string[]>>(() => {
    try {
      return migrateRejectedAnswers(
        JSON.parse(localStorage.getItem(REJECTED_ANSWERS_KEY) ?? "{}"),
      );
    } catch { return {}; }
  });

  /** AIが認めた回答を記憶し、次回同じ回答をしたときのAI往復を省く */
  const addApprovedAnswer = useCallback((wordId: string, normalizedAnswer: string) => {
    setApprovedAnswers((prev) => {
      const existing = prev[wordId] ?? [];
      if (existing.includes(normalizedAnswer)) return prev;
      const next = { ...prev, [wordId]: [...existing, normalizedAnswer] };
      try { localStorage.setItem(APPROVED_ANSWERS_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  /** AIが不正解と判定した回答を記憶し、次回同じ誤答をしたときのAPI/AI往復を省く */
  const addRejectedAnswer = useCallback((wordId: string, normalizedAnswer: string) => {
    setRejectedAnswers((prev) => {
      const existing = prev[wordId] ?? [];
      if (existing.includes(normalizedAnswer)) return prev;
      const next = { ...prev, [wordId]: [...existing, normalizedAnswer] };
      try { localStorage.setItem(REJECTED_ANSWERS_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  const {
    unlockedPoolSize,
    setUnlockedPoolSize,
    unlockedIndices,
    unlockMore,
    lastUnlockCount,
    setLastUnlockCount,
  } = useVocabPool({ stats, vocabItemsLength: VOCAB_ITEMS.length });

  /** 進捗欄のドーナツ・日次伸び率は解放プールでなく収録語全体を見る */
  const allIndices = useMemo(
    () => Array.from({ length: VOCAB_ITEMS.length }, (_, i) => i),
    [],
  );

  const {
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
  } = useQuizSet({
    approvedAnswers,
    rejectedAnswers,
    onAiApproved: addApprovedAnswer,
    onAiRejected: addRejectedAnswer,
  });

  // ── 音声 ──────────────────────────────────────────────────────────────────
  /**
   * 効果音は回答ごとには鳴らさない。1問ずつ鳴らすとそこで正誤が漏れて、
   * 結果発表まで伏せる意味が無くなる。セットの締めで、まれにしか起きない
   * 前進（プールの解放・全問正解）にだけ鳴らす。
   */
  const playCorrectSound = useCallback(() => {
    // 音声ファイルは持たず、Web Audio で合成したオリジナルの音を鳴らす（lib/mineSound.ts）
    playUnlock();
  }, []);

  // プレイ開始時に「今日プレイした」ことを記録し、毎日ストリークを更新する。
  const markDailyPlay = useCallback(() => {
    setDailyStreak((prev) => {
      const next = recordPlay(prev, toDateKey(new Date()));
      if (next !== prev) storage.set(STORAGE_KEYS.STREAK, next);
      return next;
    });
  }, []);

  const handleSoundVolumeChange = useCallback((value: number) => {
    const clamped = Math.min(SOUND.MAX_VOLUME, Math.max(SOUND.MIN_VOLUME, value));
    setSoundVolume(clamped);
    setSoundVolumeState(clamped);
  }, []);

  const handlePronunciationVolumeChange = useCallback((value: number) => {
    const clamped = Math.min(SOUND.MAX_VOLUME, Math.max(SOUND.MIN_VOLUME, value));
    setPronunciationVolume(clamped);
    setPronunciationVolumeState(clamped);
  }, []);

  const handleExamDateChange = useCallback((value: string | null) => {
    const next = normalizeExamDate(value);
    setExamDate(next);
    storage.set(STORAGE_KEYS.EXAM_DATE, next);
  }, []);

  const handleDailyGoalChange = useCallback((value: number) => {
    const clamped = clampDailyGoal(value);
    setDailyGoalState(clamped);
    storage.set(STORAGE_KEYS.DAILY_GOAL, clamped);
  }, []);

  /**
   * 設問へカーソルを送る。呼び出し元は常にいま見えている窓（3問）の
   * 中の添字だけを渡すので、対象の入力欄はすでに描かれている。
   * 窓そのものを進める（まだ描かれていない下を出す）場合は advanceWindow
   * のほうで flushSync してから focus する。
   */
  const focusQuestion = useCallback((slot: number) => {
    // preventScroll: true — スマホでフォーカス直後にブラウザが独自に
    // スクロール調整を入れると、窓送りのコンベアアニメーション
    // （framer-motion の transform）と競合して「ガクン」と跳ねる。
    inputRefs.current[slot]?.focus({ preventScroll: true });
  }, []);

  // セットを組み直したら1問目の回答欄にカーソルを置く。
  // 読み上げはフォーカスに紐づいているので、ここで1問目が読み上げられる。
  // 新しいセットは必ず窓の先頭（windowStart も 0 に戻している）から始まるので、
  // ここは描き替えを挟まずにそのままフォーカスできる。
  useEffect(() => {
    if (phase !== "quiz" || setId === 0) return;
    inputRefs.current[0]?.focus();
  }, [phase, setId]);

  // ── localStorage 復元 ──────────────────────────────────────────────────────
  useEffect(() => {
    // エフェクト本体で大量の setState を同期実行すると余分な再レンダーを招くため、
    // マイクロタスクへずらす。
    queueMicrotask(() => {
      try {
        setSoundVolumeState(getSoundVolume());
        setPronunciationEnabledState(isPronunciationEnabled());
        setPronunciationVolumeState(getPronunciationVolume());
        setDailyStreak(normalizeStreak(storage.get(STORAGE_KEYS.STREAK, EMPTY_STREAK)));
        setDailyProgress(
          normalizeDailyProgress(storage.get(STORAGE_KEYS.DAILY_PROGRESS, EMPTY_DAILY_PROGRESS)),
        );

        setDailyTime(normalizeDailyTime(storage.get<unknown>(STORAGE_KEYS.DAILY_TIME, {})));
        setExamDate(normalizeExamDate(storage.get<unknown>(STORAGE_KEYS.EXAM_DATE, null)));
        setDailySets(normalizeDailySets(storage.get<unknown>(STORAGE_KEYS.DAILY_SETS, {})));
        setDailyGoalState(
          clampDailyGoal(storage.get<unknown>(STORAGE_KEYS.DAILY_GOAL, GAME.DAILY_GOAL_DEFAULT)),
        );

        const savedPool = Number(storage.get(STORAGE_KEYS.POOL_SIZE, null));
        if (Number.isFinite(savedPool) && savedPool > 0) {
          setUnlockedPoolSize(
            Math.max(
              Math.min(GAME.INITIAL_POOL_SIZE, VOCAB_ITEMS.length),
              Math.min(Math.floor(savedPool), VOCAB_ITEMS.length),
            ),
          );
        }

        setLapState(normalizeLapState(storage.get<unknown>(STORAGE_KEYS.LAP_ORDER, null)));
        const savedMode = storage.get<unknown>(STORAGE_KEYS.STUDY_MODE, "stream") === "mini" ? "mini" : "stream";
        studyModeRef.current = savedMode;
        setStudyModeState(savedMode);
        const savedMini = normalizeMiniTestState(storage.get<unknown>(STORAGE_KEYS.MINI_TEST, null));
        const restoredMini = savedMini ? dropUnknownWords(savedMini, (id) => ID_TO_INDEX.has(id)) : null;
        miniTestRef.current = restoredMini && restoredMini.words.length > 0 ? restoredMini : null;
        setMiniTestState(miniTestRef.current);
        setMining(normalizeMiningState(storage.get<unknown>(STORAGE_KEYS.MINING, null)));
        const restoredPachinko = loadPachinko();
        pachinkoRef.current = restoredPachinko;
        setPachinko(restoredPachinko);
        setEconomy(loadEconomy());

        // 単語進捗。旧ID `w${i}` で保存されたレコードは安定IDへ移行する
        const parsed = storage.get<unknown[] | null>(STORAGE_KEYS.PROGRESS, null);
        if (parsed && Array.isArray(parsed)) {
          const map = buildStatsMapFromStoredProgress(parsed, VOCAB_ITEMS);
          setStats((prev) => hydrateStats(VOCAB_ITEMS, map, prev));
        }
      } catch {
        /* ignore */
      } finally {
        didLoadFromStorageRef.current = true;
        setIsLoaded(true);
      }
    });
  }, [setUnlockedPoolSize]);

  /**
   * 1セットぶん（10問）をまとめて抽選する。
   *
   * 1問ずつ出していた頃は「直前の1語」だけを次の抽選から外していた。
   * まとめて出すいまは、直前のセットで正解した語を外す（`excluded`）。
   * 答えを見たばかりの語をそのまま次のセットへ出しても想起の負荷にならない。
   * 落とした語は外さず、`reask` で渡した語を次の10問へ確実に入れ直す
   * （lib/reask.ts。ほかの語の間に散らして並べる）。新しい語は、覚えかけの語の枠
   * （20語）に空きがあり直近の正答率が高いときだけ、難易度順に足す（lib/setComposer.ts）。
   *
   * 周回出題（いまは GAME.LAP_LOCK_COUNT = 0 で使っていない）の期間中は抽選しない。全語のシャッフル順から次の10語を
   * そのまま取り出す（同じ周の中で同じ語は二度出ないので excluded も不要）。
   */
  /** 出す語（VOCAB_ITEMS の添字）を、出した瞬間の状態を固定した設問にする */
  const toQuestions = useCallback(
    (indices: number[]): PickedQuestion[] => {
        // 定着が進んだ語の一部は単語を見せず音だけで出す（lib/audioQuestion.ts）。
        // 読み上げがオフ・非対応の環境では出さない（聞く手段が無い）。
        const audioOnly =
          isAudioOnlyEnabled() && isPronunciationEnabled() && canSpeak()
            ? pickAudioOnlySlots(indices.map((i) => getRetentionLevel(stats[i])))
            : indices.map(() => false);
        return indices.map((poolIndex, slot) => ({
          poolIndex,
          item: VOCAB_ITEMS[poolIndex],
          audioOnly: audioOnly[slot],
          // 苦手な語（採掘の配当が上がる）。出した瞬間の定着レベルで決めて固定する
          weak: isWeakForMining(stats[poolIndex]),
          // 定着度（0＝新しい語〜5）。石板のゲージとNEWの札に使う。出した瞬間に固定する
          level: getRetentionLevel(stats[poolIndex]),
          // 前に間違えた語（「取り返せ」）。これも出した瞬間に決めて固定する
          revenge: miningRef.current?.revenge.includes(VOCAB_ITEMS[poolIndex].id) === true,
          // 前に逃したもの。札に添える（出した瞬間に固定するので、採点の前後で石板の高さは変わらない）
          revengeLabel: miningRef.current
            ? lostFindLabel(lostFindFor(miningRef.current, VOCAB_ITEMS[poolIndex].id))
            : undefined,
          // 4択の選択肢。記述式で答えるときは使わないが、途中で切り替えても
          // その場で出せるよう、出した瞬間に作って固定しておく
          choices: buildChoices(
            VOCAB_ITEMS[poolIndex],
            VOCAB_ITEMS,
            Math.random,
            getConfusable(VOCAB_ITEMS[poolIndex].id)?.meaning,
          ),
        }));
    },
    [stats],
  );

  const pickSet = useCallback(
    (excluded: number[], accuracy: number, reask: number[] = []) => {
      // 区切り無しで継ぎ足すので、前の10問を解き終える前に次を引くことがある。
      // 周回は引いた時点で進めておく（締めを待つと同じ10語をもう一度引く）。
      const lap = lapRef.current ?? lapState ?? createLapState();
      if (isLapLocked(lap, GAME.LAP_LOCK_COUNT)) {
        const { indices, next } = pickLapSet(lap, VOCAB_ITEMS.length, GAME.PLAY_LIMIT);
        pendingLapRef.current = next;
        lapRef.current = next;
        setLapState(next);
        return toQuestions(indices);
      }
      pendingLapRef.current = null;

      // 落とした語は次の10問へ確実に入れ直し（lib/reask.ts）、新しい語は学習中の枠と
      // 正答率に合わせて足し、残りを学習中・復習から重み付きで引く（lib/setComposer.ts）
      const { indices } = composeSet({
        pool: unlockedIndices,
        stats,
        difficultyRank: (i) => DIFFICULTY_RANK.get(i) ?? Number.MAX_SAFE_INTEGER,
        excluded,
        reask,
        accuracy,
        size: GAME.PLAY_LIMIT,
      });
      return toQuestions(indices);
    },
    [lapState, unlockedIndices, stats, toQuestions],
  );

  /**
   * 継ぎ足した10問ごとの範囲（答案上の添字）。10問ぶんの採点が出そろったら
   * その範囲だけを締める（統計・解放・今日のセット数・同期）。画面には区切りを出さない。
   */
  const chunkBoundsRef = useRef<ChunkBound[]>([]);

  // 復元完了後に最初のセットを組む（復元された stats・プールを反映した抽選にする）
  const didInitQuestionRef = useRef<boolean>(false);
  useEffect(() => {
    if (!isLoaded || didInitQuestionRef.current) return;
    didInitQuestionRef.current = true;
    markDailyPlay();
    // 前回小テストの途中でやめていれば、小テストの続きから始める（継ぎ足しは下の副作用）
    if (studyModeRef.current === "mini" && hasFacility(miningRef.current, "prospect")) {
      chunkBoundsRef.current = [];
      miniChunkStartRef.current = 0;
      miniStartFlavorRef.current = true;
      startSet([]);
      return;
    }
    const picked = pickSet([], 1.0);
    chunkBoundsRef.current = [{ start: 0, end: picked.length }];
    startSet(picked);
  }, [isLoaded, pickSet, startSet, markDailyPlay]);

  // ── localStorage 保存 ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!didLoadFromStorageRef.current) return;
    storage.set(
      STORAGE_KEYS.PROGRESS,
      VOCAB_ITEMS.map((v, i) => ({
        id: v.id,
        target: v.target,
        correct: stats[i]?.correct ?? 0,
        wrong: stats[i]?.wrong ?? 0,
        // 分散学習の状態。まだ解答していない語では undefined になり、
        // JSON.stringify がキーごと落とすので保存量は増えない。
        lastAnswered: stats[i]?.lastAnswered,
        correctStreak: stats[i]?.correctStreak,
      })),
    );
  }, [stats]);

  useEffect(() => {
    if (!didLoadFromStorageRef.current) return;
    storage.set(STORAGE_KEYS.POOL_SIZE, unlockedPoolSize);
  }, [unlockedPoolSize]);

  useEffect(() => {
    if (!didLoadFromStorageRef.current || !lapState) return;
    storage.set(STORAGE_KEYS.LAP_ORDER, lapState);
  }, [lapState]);

  useEffect(() => {
    if (!didLoadFromStorageRef.current || !mining) return;
    storage.set(STORAGE_KEYS.MINING, mining);
  }, [mining]);

  // ── 10問ごとの締め（統計反映 + プール解放）。画面には区切りを出さない ───
  /**
   * 10問ぶんの採点が出そろうたびに裏で走る。その10問の正誤をまとめて
   * 統計へ畳み込む。結果発表へは遷移せず、出題はそのまま流れ続ける
   * （CLAUDE.md「採掘レイヤー」：区切り無しのシームレス出題）。
   */
  const finishSet = useCallback((chunk: QuizEntry[]) => {
    const entries = chunk;
    const { answers, score, bestStreak } = summarizeSet(entries, stats);

    // 正誤カウントに加えて分散学習の状態（最終解答時刻・連続正解数）も更新する
    setStats((prevStats) => applySetToStats(entries, prevStats));

    // 周回は引いた時点で進めてある（pickSet）。ここでは表示用の印だけ
    setResultFromLap(pendingLapRef.current !== null);

    // 進捗欄の「毎日の伸び率」用に、今日時点の定着語数（収録語全体）を記録する。
    // セットを畳み込んだあとの統計を使う（そうしないと1セット遅れる）。
    const statsAfterSet = applySetToStats(entries, stats);
    setDailyProgress((prev) => {
      const next = recordDailyProgress(
        prev,
        toDateKey(new Date()),
        countRetained(allIndices, statsAfterSet),
      );
      if (next !== prev) storage.set(STORAGE_KEYS.DAILY_PROGRESS, next);
      return next;
    });

    const duration = clampSetDuration(
      setStartedAtRef.current === null ? 0 : Date.now() - setStartedAtRef.current,
    );
    setStartedAtRef.current = null;
    setSetDurationMs(duration);
    setDailyTime((prev) => {
      const next = recordStudyTime(prev, toDateKey(new Date()), duration);
      storage.set(STORAGE_KEYS.DAILY_TIME, next);
      return next;
    });

    setDailySets((prev) => {
      const next = recordSetCompleted(prev, toDateKey(new Date()));
      storage.set(STORAGE_KEYS.DAILY_SETS, next);
      return next;
    });

    setSetAnswers(answers);
    setSetScore(score);

    setResultEvaluation(
      evaluatePlay({
        answers,
        score,
        playLimit: GAME.PLAY_LIMIT,
        bestStreak,
        unlockedPoolSize,
        playCount: flowPlayCount,
      }),
    );

    // 定着ドーナツの分布が条件を満たしていれば出題プールを解放する。
    // 見るのはこの10問の出来ではなくプール全体の分布なので、判定には
    // このセットを畳み込んだあとの統計を使う（そうしないと1セット遅れる）。
    // 解放しても出題対象の集合そのものは変わらない（挑戦済みの語は
    // すでにプールに入っている）ので、分布は unlockedIndices で数えてよい。
    const { step } = evaluateUnlockGate(
      countRetentionLevels(unlockedIndices, applySetToStats(entries, stats)),
    );

    unlockMore(step);
    if (step > 0 || score === GAME.PLAY_LIMIT) playCorrectSound();

    // 次の10問の所要時間はここから測る。区切りの同期も裏で走らせる
    setStartedAtRef.current = Date.now();
    setFlowPlayCount((count) => count + 1);
    markDailyPlay();
    setSyncTick((tick) => tick + 1);
  }, [
    markDailyPlay,
    stats,
    flowPlayCount,
    playCorrectSound,
    unlockMore,
    unlockedIndices,
    unlockedPoolSize,
    allIndices,
  ]);

  // 10問ぶんの採点が出そろった範囲から順に締める。結果発表へは移らない。
  // ここに「採点する」ボタンは置かない（押させるだけの割り込みになる）。
  useEffect(() => {
    if (phase !== "quiz") return;
    const bounds = chunkBoundsRef.current;
    while (bounds.length > 0) {
      const { start, end } = bounds[0];
      if (end > entries.length) break;
      const chunk = entries.slice(start, end);
      if (!chunk.every(isSettled)) break;
      bounds.shift();
      finishSet(chunk);
    }
  }, [phase, entries, finishSet]);

  // ── 炭鉱夫の独り言（lib/minerMurmur.ts）──────────────────────────────────
  /** 10問を継ぎ足すときに、10分に1回ほど独り言の石板を先頭に挟む */
  const nextMurmur = useCallback((): FlavorSlab | null => {
    const now = Date.now();
    const state = tickMurmur(normalizeMurmur(storage.get(STORAGE_KEYS.MURMUR, null)), now);
    storage.set(STORAGE_KEYS.MURMUR, state);
    const graded = entries.filter((entry) => entry.outcome !== null);
    const comeback = graded
      .slice(-GAME.PLAY_LIMIT)
      .filter((entry) => entry.outcome?.correct && !entry.byChoice && !entry.retry)
      .map((entry) => ({ word: entry.item.target, wrong: stats[entry.poolIndex]?.wrong ?? 0 }))
      .filter(({ wrong }) => wrong >= 3)
      .pop();
    const last = graded.slice(-3);
    const murmur = pickMurmur(state, {
      now,
      retained: countRetained(allIndices, stats),
      pickaxe: miningRef.current?.pickaxe ?? 0,
      facilities: miningRef.current?.facilities ?? [],
      hasDrill: miningRef.current?.drills.some((level) => level > 0) ?? false,
      missing: last.length === 3 && last.every((entry) => !entry.outcome?.correct),
      comeback: comeback ?? null,
    });
    if (!murmur) return null;
    return { flavor: { title: murmur.text, note: "", murmur: { id: murmur.id, count: murmur.count } } };
  }, [entries, stats, allIndices]);

  // 独り言は画面に出たところで「見た」とする（切り替えで消えた分は、また言える）
  const heardMurmurRef = useRef<string | null>(null);
  useEffect(() => {
    for (const slot of windowSlots(windowStart, entries.length)) {
      const { item, flavor } = entries[slot];
      if (!flavor?.murmur || heardMurmurRef.current === item.id) continue;
      heardMurmurRef.current = item.id;
      const state = normalizeMurmur(storage.get(STORAGE_KEYS.MURMUR, null));
      storage.set(STORAGE_KEYS.MURMUR, sayMurmur(state, flavor.murmur, Date.now()));
    }
  }, [entries, windowStart]);

  /**
   * 答案の後ろに次の10問を継ぎ足す。直近に出した語は外し、正答率は直近の
   * 採点済み10問から出す。窓が末尾に近づいたら呼ぶ（submitSlot）。
   */
  const appendNextSet = useCallback(() => {
    // 小テストの継ぎ足しは採点が返るたびに別の副作用が受け持つ（feedMiniTest）
    if (studyModeRef.current === "mini" && hasFacility(miningRef.current, "prospect")) return;
    const recent = entries.slice(-GAME.PLAY_LIMIT * 2);
    // 正答率は直近20問で見る（10問だと1〜2問の誤答で新語の枠が大きく揺れる）
    const graded = entries.filter((entry) => entry.outcome !== null).slice(-GAME.PLAY_LIMIT * 2);
    const accuracy =
      graded.length > 0
        ? graded.filter((entry) => entry.outcome?.correct).length / graded.length
        : 1;
    // 落としてまだ出し直していない語は外さずに入れ直す（lib/reask.ts）
    const reask = pickReaskIndices(entries);
    const picked = pickSet(
      recent.map((entry) => entry.poolIndex).filter((i) => !reask.includes(i)),
      accuracy,
      reask,
    );
    if (picked.length === 0) return;
    const murmur = nextMurmur();
    const rows = murmur ? [murmur, ...picked] : picked;
    const start = size();
    chunkBoundsRef.current.push({ start, end: start + rows.length });
    appendSet(rows);
  }, [entries, pickSet, size, appendSet, nextMurmur]);

  // ── 小テスト（lib/miniTest.ts）────────────────────────────────────────────
  /** 小テストの次のセットに使う、まだ答えたことの無い語（難易度順） */
  const freshMiniWords = useCallback(
    (current: QuizEntry[], state: MiniTestState | null): string[] => {
      const shown = new Set(current.filter(isQuestionEntry).map((entry) => entry.poolIndex));
      const taken = new Set([...(state?.words ?? []), ...(state?.lastSetWords ?? [])]);
      const fresh: string[] = [];
      for (const index of DIFFICULTY_ORDERED_INDICES) {
        if (fresh.length >= MINI_SET_SIZE) break;
        const id = VOCAB_ITEMS[index]?.id;
        if (!id || shown.has(index) || taken.has(id) || isAttemptedStat(stats[index])) continue;
        fresh.push(id);
      }
      return fresh;
    },
    [stats],
  );

  /** 確認テストの語（これまでの苦手語から。lib/miniTest.ts の pickCheckWords） */
  const pickMiniCheck = useCallback(
    (state: MiniTestState): string[] => {
      const revenge = new Set(miningRef.current?.revenge ?? []);
      const candidates = VOCAB_ITEMS.flatMap((item, index) =>
        isAttemptedStat(stats[index])
          ? [{ id: item.id, stat: stats[index], revenge: revenge.has(item.id) }]
          : [],
      );
      return pickCheckWords({
        candidates,
        lastSetMissed: missedWords(state),
        lastSetWords: state.words,
      });
    },
    [stats],
  );

  /** 小テストで継ぎ足した分が10問以上たまったら、1つの範囲として締めに回す */
  const closeMiniChunk = useCallback((force: boolean) => {
    const start = miniChunkStartRef.current;
    if (start === null) return;
    const end = size();
    if (end > start && (force || end - start >= GAME.PLAY_LIMIT)) {
      chunkBoundsRef.current.push({ start, end });
      miniChunkStartRef.current = end;
    }
  }, [size]);

  /**
   * 小テストを進める。採点が返った設問をループへ反映し、ループを抜けていれば
   * 次のループ（確認テスト・次のセット）へ進めて区切りの札を挟み、まだ答えを
   * 待っていない語を答案の後ろへ継ぎ足す。外した語は採点が返った時点で後ろへ回り、
   * 待っている語の後ろにもう一度並ぶ（区切りも待ちも挟まずに流れ続ける）。
   */
  const feedMiniTest = useCallback(
    (current: QuizEntry[]) => {
      let state = miniTestRef.current;
      current.forEach((entry, slot) => {
        if (entry.miniRound === undefined || entry.outcome === null) return;
        const key = `${setId}-${slot}`;
        if (processedMiniRef.current.has(key)) return;
        processedMiniRef.current.add(key);
        if (state && entry.miniRound === state.round) {
          state = recordAnswer(state, entry.item.id, entry.outcome.correct);
        }
      });

      const pendingOf = (s: MiniTestState) =>
        new Set(
          current
            .filter((entry) => entry.miniRound === s.round && entry.outcome === null)
            .map((entry) => entry.item.id),
        );
      const rows: (PickedQuestion | FlavorSlab)[] = [];
      let finished = false;
      if (!state) {
        state = startLearnSet(null, freshMiniWords(current, null));
        if (state) {
          miniStartFlavorRef.current = false;
          rows.push({ flavor: startFlavor(state) });
        } else finished = true;
      } else if (isRoundClear(state) && pendingOf(state).size === 0) {
        const checkEnabled = hasFacility(miningRef.current, "dressing");
        const advanced = advanceRound(state, {
          fresh: freshMiniWords(current, state),
          check: state.stage === "learn" && checkEnabled ? pickMiniCheck(state) : [],
          checkEnabled,
        });
        miniStartFlavorRef.current = false;
        rows.push({ flavor: advanced.flavor });
        state = advanced.state;
        if (!state) finished = true;
      }
      if (state && miniStartFlavorRef.current) {
        miniStartFlavorRef.current = false;
        rows.push({ flavor: startFlavor(state) });
      }

      if (state) {
        const batch = nextBatch(state, pendingOf(state)).flatMap((id) => {
          const index = ID_TO_INDEX.get(id);
          return index === undefined ? [] : [index];
        });
        const round = state.round;
        const misses = state.misses;
        rows.push(
          ...toQuestions(batch).map((question) => {
            // 同じループで一度外した語の出し直し。答えを見たばかりなので統計には数えない。
            // 統計はまだ畳み込んでいないので、定着度のゲージ・NEW の札も出さない（古い値になる）
            const retry = (misses[question.item.id] ?? 0) > 0;
            return {
              ...question,
              miniRound: round,
              retry,
              ...(retry ? { level: undefined } : {}),
            };
          }),
        );
      }

      if (state !== miniTestRef.current) setMiniTest(state);
      if (rows.length > 0) {
        if (miniChunkStartRef.current === null) miniChunkStartRef.current = size();
        appendSet(rows);
        closeMiniChunk(false);
      }
      if (finished) {
        // 新しい語を出し切った：区切りの札を見せたまま、流し続ける出題へ戻す
        closeMiniChunk(true);
        miniChunkStartRef.current = null;
        studyModeRef.current = "stream";
        setStudyModeState("stream");
        storage.set(STORAGE_KEYS.STUDY_MODE, "stream");
        appendNextSet();
      }
    },
    [setId, freshMiniWords, pickMiniCheck, toQuestions, setMiniTest, size, appendSet, closeMiniChunk, appendNextSet],
  );

  const miniUnlocked = hasFacility(mining, "prospect");
  useEffect(() => {
    if (!isLoaded || phase !== "quiz" || studyMode !== "mini" || !miniUnlocked) return;
    if (!didInitQuestionRef.current) return;
    feedMiniTest(entries);
  }, [isLoaded, phase, studyMode, miniUnlocked, entries, feedMiniTest]);

  /**
   * 出題の流れを切り替える（流し続ける⇄小テスト）。押しても出題は止まらない。
   * いま見えている窓の後ろに継ぎ足してあった、まだ答えていない設問だけを入れ替え、
   * 窓の中はそのまま残す（答えている途中の欄を消さない）。
   * 小テストは新語の発掘場を建てるまで使えない（押したら集落へ案内する）
   */
  const handleStudyModeChange = useCallback(
    (next: StudyMode) => {
      if (next === studyModeRef.current) return;
      if (next === "mini" && !hasFacility(miningRef.current, "prospect")) {
        router.push("/village");
        return;
      }
      const cut = windowStart + QUIZ_WINDOW_SIZE;
      if (truncate(cut)) {
        chunkBoundsRef.current = trimChunkBounds(chunkBoundsRef.current, cut);
        if (miniChunkStartRef.current !== null && miniChunkStartRef.current > cut) {
          miniChunkStartRef.current = cut;
        }
      }
      if (studyModeRef.current === "mini") {
        // 小テストで出した分の残りを締めの範囲に入れる
        closeMiniChunk(true);
        miniChunkStartRef.current = null;
      }
      studyModeRef.current = next;
      setStudyModeState(next);
      storage.set(STORAGE_KEYS.STUDY_MODE, next);
      if (next === "mini") {
        miniChunkStartRef.current = size();
        miniStartFlavorRef.current = true;
      } else {
        appendNextSet();
      }
    },
    [windowStart, truncate, closeMiniChunk, size, appendNextSet, router],
  );

  // ── 回答の確定 ─────────────────────────────────────────────────────────────
  /**
   * 窓を1つ前へ進める（下だった設問が上へ繰り上がり、末尾でなければ新しい
   * 設問が下に補充される）。呼び出し側で `canAdvance(windowStart)` を
   * 確認済みであることが前提。
   *
   * 描き替えを flushSync で同期させるのは focusQuestion と同じ理由——
   * ユーザー操作（Enter）の中で描画とフォーカスまで済ませないと、
   * スマホでは次の入力欄がまだ存在せず focus() が空振りしてキーボードが
   * 閉じる。ただし採点待ちで足止めされたあとの自動進行（フォールバックの
   * 副作用からマイクロタスク経由で呼ばれる場合）はユーザー操作の外なので、
   * その場合だけはスマホでキーボードが開き直らないことがある（次の欄を
   * タップし直せば入力できる）。
   */
  const advanceWindow = useCallback(() => {
    let next = windowStart + 1;
    // 次に入るのが文字だけの石板で、もう1枚進めてよければ続けて送る
    // （回答欄が途切れてスマホのキーボードが閉じないよう、次の設問まで一度に出す）
    const incoming = entries[next + QUIZ_WINDOW_SIZE - 1];
    if (incoming && !isQuestionEntry(incoming) && canAdvance(next)) next += 1;
    // 窓の中は確定済みなので、新しく補充される末尾の設問がいま答えるべき欄
    const newBottom = next + QUIZ_WINDOW_SIZE - 1;
    if (newBottom < size()) {
      // preventScroll: true — 直後に始まるコンベアアニメーションの最中に
      // ブラウザ側のスクロール調整が入ると、transform と競合して見た目が
      // ガクつく（画面自体は quiz-shell で視覚ビューポートに固定済み）。
      flushSync(() => setWindowStart(next));
      inputRefs.current[newBottom]?.focus({ preventScroll: true });
    } else {
      // 最後の1問が上に繰り上がっただけ。キーボードを閉じて採点の締めに任せる
      flushSync(() => setWindowStart(next));
      inputRefs.current[next]?.blur();
    }
  }, [windowStart, size, entries, canAdvance]);

  /**
   * 回答を確定する。採点は裏で走り、結果は待たない。
   * 空欄のまま送ってもよい（＝わからない）。未回答として不正解に数える。
   *
   * 下（いま回答中の設問）を確定したときだけ、窓を進めてよいか
   * （＝上の採点がすでに返っているか）をその場で判定する。上を確定した
   * だけでは窓は動かず、まだ答えていない下へフォーカスを送るだけ。
   */
  const submitSlot = useCallback((slot: number) => {
    // 空欄のまま送るだけのセットでも所要時間を測れるように、確定でも起点を置く
    if (setStartedAtRef.current === null) setStartedAtRef.current = Date.now();
    commit(slot);
    // 末尾の窓に入ったら次の10問を継ぎ足す（区切り無しで流し続ける）
    if (slot >= size() - QUIZ_WINDOW_SIZE) appendNextSet();
    if (canAdvance(windowStart)) {
      advanceWindow();
      return;
    }
    // 窓の中でまだ確定していない設問へカーソルを送る（上から順に）
    const open = windowSlots(windowStart, entries.length).find(
      (s) => s !== slot && !entries[s].committed,
    );
    if (open !== undefined) focusQuestion(open);
  }, [
    commit,
    canAdvance,
    advanceWindow,
    windowStart,
    entries,
    focusQuestion,
    size,
    appendNextSet,
  ]);

  /**
   * 4択で選んだ訳語を確定する。答え合わせはその場で返るので、確定と同時に
   * 窓を進めてよいかを見て、進められれば次の設問へ流す（記述式の submitSlot と同じ流れ）。
   */
  const submitChoice = useCallback((slot: number, chosen: string) => {
    if (setStartedAtRef.current === null) setStartedAtRef.current = Date.now();
    commitChoice(slot, chosen);
    if (slot >= size() - QUIZ_WINDOW_SIZE) appendNextSet();
    if (canAdvance(windowStart)) advanceWindow();
  }, [commitChoice, size, appendNextSet, canAdvance, windowStart, advanceWindow]);

  // 下を確定した時点では上の採点がまだ返っていなかった場合のフォールバック。
  // 採点が返り次第（entries の更新のたびに）進めるかどうかを見直し、
  // 進めてよくなった時点で自動的に窓を進める。
  //
  // advanceWindow は中で flushSync するので、副作用の中から直接は呼べない
  // （React が "flushSync was called from inside a lifecycle method" を出して
  // 同期描画を諦め、直後の focus() が空振りする）。描画を終えたあとの
  // マイクロタスクへ逃がす。副作用が先に組み直されたら（窓が進んだ・
  // 採点がさらに返った等）古い予約は捨てる。
  useEffect(() => {
    if (phase !== "quiz") return;
    if (!canAdvance(windowStart)) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) advanceWindow();
    });
    return () => {
      cancelled = true;
    };
  }, [phase, entries, windowStart, canAdvance, advanceWindow]);

  /**
   * 設問ごとに割り当てた坑道の深さと上乗せ（スロットのレバーオン）。
   * キーは `${setId}-${slot}`
   */
  const slotDepthRef = useRef<Map<string, SlotReservation>>(new Map());
  /** 確変の出来事（突入・継続・終了）。坑道の断面に一言出す。key は出すたびに進む */
  const [feverNotice, setFeverNotice] = useState<{ event: FeverEvent; key: number } | null>(
    null,
  );
  const announceFever = useCallback((event: FeverEvent) => {
    setFeverNotice((prev) => ({ event, key: (prev?.key ?? 0) + 1 }));
  }, []);
  /**
   * 設問ごとのステップアップ予告（lib/mining.ts の omenSteps）。割り当てた瞬間に、
   * 止まる段（omenAt）も途中の上がり方も決まり、答えている間に坑道の足元で上がっていく。
   * セットが変われば（setId で）空として扱う。
   */
  const [slotOmenState, setSlotOmenState] = useState<{
    setId: number;
    omens: Record<number, OmenStep[]>;
  }>({ setId: 0, omens: {} });
  /**
   * 問題が出た瞬間（回答欄にカーソルが入ったとき）に、その問題で掘るブロックを
   * 割り当てる。抽選はここで済んでいて、答え方では中身が変わらない。
   */
  const reserveSlotDepth = useCallback(
    (slot: number): SlotReservation | null => {
      const key = `${setId}-${slot}`;
      const reserved = slotDepthRef.current.get(key);
      if (reserved !== undefined) return reserved;
      const current = miningRef.current;
      if (!current) return null;
      const features = pachinkoRef.current;
      const { state, depth, bonus, feverEvent } = reserveDepth(current, {
        ceiling: features.ceiling,
        fever: features.fever,
      });
      if (feverEvent) announceFever(feverEvent);
      const reservation = { depth, bonus };
      slotDepthRef.current.set(key, reservation);
      updateMining(state);
      const entry = entries[slot];
      const omen = features.omen
        ? omenStepsFor(
            state,
            depth,
            entry?.weak === true,
            entry ? lostFindFor(state, entry.item.id) : null,
            bonus,
          )
        : [];
      setSlotOmenState((prev) => ({
        setId,
        omens: { ...(prev.setId === setId ? prev.omens : {}), [slot]: omen },
      }));
      return reservation;
    },
    [setId, entries, updateMining, announceFever],
  );

  /** 回答欄にカーソルが入ったら、その設問を読み上げ、想起時間の計測を始める */
  const handleFocusSlot = useCallback((slot: number) => {
    if (phase !== "quiz") return;
    const entry = entries[slot];
    if (!entry) return;
    markShown(slot);
    // 問題が出た瞬間に、この問題で掘るブロックを割り当てる（抽選はここで済む）
    reserveSlotDepth(slot);
    const { target } = entry.item;
    const phrase = getPromptPhrase(entry.item);
    speakEnglishWord(phrase ? `${target} ${phrase}` : target);
  }, [entries, phase, markShown, reserveSlotDepth]);

  /**
   * リザルトから次の10問セットへ。出題画面（`/`）へ遷移して中身を入れ替える。
   *
   * 結果発表が出た直後の呼び出しは弾く（GAME.RESULT_CONTINUE_LOCK_MS）。
   * 10問を送り続けた勢いのまま最後の1打が余ると、答案を一度も読まないまま
   * 次のセットへ飛んでしまう。スマホでは10問目の回答直後に仮想キーボードが
   * 閉じてレイアウトが動くため、そのタップ（Enter/Go）が「次のセットへ」に
   * ゴーストクリックとして届くこともある。
   *
   * 弾いた入力は起点を今へずらすので、連打しているあいだは窓が明けない。
   * ボタン押下・Enterキーのどちらの経路でもここを通るので、両方に効く。
   */
  const continueToNextSet = useCallback(() => {
    const gate = resolveResultContinue(
      continueGateAtRef.current,
      Date.now(),
      GAME.RESULT_CONTINUE_LOCK_MS,
    );
    continueGateAtRef.current = gate.anchorAt;
    if (!gate.allowed) return;

    markDailyPlay();
    setFlowPlayCount((count) => count + 1);
    setResultEvaluation(null);
    setSetAnswers([]);
    setSetScore(0);
    setWindowStart(0);

    const solved = entries
      .filter((entry) => entry.outcome?.correct)
      .map((entry) => entry.poolIndex);
    const accuracy = entries.length > 0 ? setScore / entries.length : 1;
    const picked = pickSet(solved, accuracy);
    chunkBoundsRef.current = [{ start: 0, end: picked.length }];
    startSet(picked);

    setLastUnlockCount(0);
    resultUnlockAppliedRef.current = false;
    pendingPhaseRef.current = "quiz";
    router.push("/");
  }, [
    entries,
    setScore,
    markDailyPlay,
    pickSet,
    startSet,
    setLastUnlockCount,
    router,
  ]);

  // phase は URL が実際に着いてから確定させる（router.push は非同期）。
  // 自分で仕掛けた遷移（pendingPhaseRef）が URL に反映されたらそこで phase を
  // 追従させ、そうでない `/result` への直接アクセスや再読み込みは結果データを
  // 持っていないため出題画面へ戻す（結果は状態にしか無く、URLだけでは復元できない）。
  useEffect(() => {
    const landedPhase = pathname === "/result" ? "result" : "quiz";
    if (pendingPhaseRef.current === landedPhase) {
      pendingPhaseRef.current = null;
      if (landedPhase === "result") continueGateAtRef.current = Date.now();
      setPhase(landedPhase);
      return;
    }
    if (pathname === "/result" && phase !== "result" && pendingPhaseRef.current === null) {
      router.replace("/");
    }
  }, [pathname, phase, router]);

  // PCで答案からフォーカスが外れていてもEnterで戻れるようにする。
  // クリックでフォーカスが外れた状態や、リザルト画面（次のセットへ）でも
  // Enterキーが効かないと操作が止まってしまうため、キー入力はウィンドウ全体で拾う。
  useEffect(() => {
    if (isSettingsOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || isComposing) return;
      const target = e.target as HTMLElement | null;
      // ボタンと「くわしく」の開閉（summary）は、それ自体の操作に任せる
      if (target?.closest?.("button, summary")) return;

      if (phase === "result") {
        // 猶予チェックは continueToNextSet 側にある（ボタン経由とも共通化）。
        // 送り終えた勢いで余ったEnterはそこで弾かれ、起点も先へずれる
        continueToNextSet();
        return;
      }
      // 回答欄の中のEnterは行側（TypingAnswerRow）が確定として処理する
      if (target?.closest?.("[data-quiz-answer]")) return;
      // いま見えている窓のうち、まだ確定していない最初の設問へ戻す
      const slot = windowSlots(windowStart, entries.length).find(
        (s) => s < entries.length && !entries[s].committed,
      );
      if (slot !== undefined) focusQuestion(slot);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isSettingsOpen,
    isComposing,
    phase,
    windowStart,
    entries,
    focusQuestion,
    continueToNextSet,
  ]);

  const handleSyncMerged = useCallback(
    (merged: {
      stats: WordStat[];
      unlockedPoolSize: number;
      approvedAnswers: Record<string, string[]>;
      rejectedAnswers: Record<string, string[]>;
      dailyStreak: StreakState;
      dailyProgress: DailyProgressMap;
    }) => {
      setStats(merged.stats);
      setUnlockedPoolSize(merged.unlockedPoolSize);
      setApprovedAnswers(merged.approvedAnswers);
      setRejectedAnswers(merged.rejectedAnswers);
      setDailyStreak(merged.dailyStreak);
      storage.set(STORAGE_KEYS.STREAK, merged.dailyStreak);
      setDailyProgress(merged.dailyProgress);
      storage.set(STORAGE_KEYS.DAILY_PROGRESS, merged.dailyProgress);
      try {
        localStorage.setItem(
          APPROVED_ANSWERS_KEY,
          JSON.stringify(merged.approvedAnswers),
        );
        localStorage.setItem(
          REJECTED_ANSWERS_KEY,
          JSON.stringify(merged.rejectedAnswers),
        );
      } catch {}
    },
    [setUnlockedPoolSize],
  );

  const cloudSync = useCloudSync({
    stats,
    unlockedPoolSize,
    approvedAnswers,
    rejectedAnswers,
    dailyStreak,
    dailyProgress,
    isReady: isLoaded,
    onMerged: handleSyncMerged,
  });
  const { syncAuto } = cloudSync;

  // 10問セットの区切りで裏側から同期する。設定を開かなくても、
  // 別の端末を開いた時点で最新の進捗が乗っている状態にする。
  // 画面遷移を挟んでも待ち時間は挟まないので、コアループは止まらない。
  useEffect(() => {
    if (syncTick === 0) return;
    syncAuto();
  }, [syncTick, syncAuto]);

  /** 連続正解数（lib/combo.ts）。坑道の断面の「N連」の札に出す */
  const combo = useMemo(() => comboOf(entries), [entries]);

  /** 収録語全体の定着語数。採掘の岩盤（深い地層の解放）はこれで割れる */
  const retainedAll = useMemo(() => countRetained(allIndices, stats), [allIndices, stats]);

  // 採点が返ったら、その場で炭鉱夫が1振りする（同じ設問は1度だけ）。
  // 正解なら割り当て済みのブロックを掘って手に入れ、不正解・無回答なら
  // 中身を見せるだけで失う（0確定）。
  const processedSlotsRef = useRef<Set<string>>(new Set());
  // 定着の瞬間（「定着！」の札）を判定するための、採点が返るたびに手元で進める統計。
  // stats は10問ぶんの採点が出そろってから畳み込むので、それより先に進んでいることがある。
  // 直前の統計は回答数の多いほう（lib/retention.ts の newerStat）を使う
  const statsRef = useRef(stats);
  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);
  const liveStatsRef = useRef<Map<number, WordStat>>(new Map());
  useEffect(() => {
    if (!miningRef.current) return;
    const results: { slot: number; find: Find; missed: boolean; retained: boolean }[] = [];
    entries.forEach((entry, slot) => {
      if (!entry.committed || entry.outcome === null) return;
      const key = `${setId}-${slot}`;
      if (processedSlotsRef.current.has(key)) return;
      const reservation = reserveSlotDepth(slot);
      const current = miningRef.current;
      if (reservation === null || !current) return;
      const { depth, bonus } = reservation;
      processedSlotsRef.current.add(key);
      // 記述式の正解でその語が定着したか（isRetained が偽→真）。4択の正解では立たない
      const correct = entry.outcome.correct;
      const byChoice = entry.byChoice === true;
      const before = newerStat(
        liveStatsRef.current.get(entry.poolIndex),
        statsRef.current[entry.poolIndex],
      );
      // 小テストのループで出し直した設問は統計に数えない（lib/quizSet.ts）ので、定着も進めない
      const counts = entry.retry !== true;
      if (counts) {
        liveStatsRef.current.set(entry.poolIndex, statAfterAnswer(before, correct, byChoice));
      }
      const retained = counts && isRetentionMoment(before, correct, byChoice);
      const weak = entry.weak === true;
      const wordKey = entry.item.id;
      // この語で前に逃したもの。記述式で正解すれば、ブロックの中身といいほうが手に入る
      const lost = lostFindFor(current, wordKey);
      if (entry.outcome.correct && entry.byChoice) {
        // 4択の正解も掘れる（標本・熱ゲージ・連続正解も付く）。ただし苦手・取り返せの
        // 上乗せは付けず、「取り返せ」も外さない（記述式で取り返す）。
        // 図鑑の岩盤は定着語数で割れるので、4択で標本が出ても完成度は記述式の定着に縛られたまま
        // 標本のブロックは半分だけ掘れ、残りは「逃した…」（記述式より少し薄くする）
        const preview = peekAt(current, depth, retainedAll, false, null, bonus);
        if (preview.kind === "specimen" && !choiceDigsSpecimen(current.seed, depth)) {
          results.push({ slot, find: preview, missed: true, retained });
          return;
        }
        const dug = digAt(current, depth, retainedAll, false, null, bonus);
        const heated = pachinkoRef.current.fever
          ? gainHeat(dug.state, depth, dug.find)
          : { state: dug.state, feverEvent: null };
        if (heated.feverEvent) announceFever(heated.feverEvent);
        updateMining(heated.state);
        // 逆転の演出は記述式だけに付ける
        const find =
          dug.find.kind === "resource" ? { ...dug.find, fakeAmount: undefined } : dug.find;
        results.push({ slot, find, missed: false, retained });
      } else if (entry.outcome.correct) {
        const dug = digAt(current, depth, retainedAll, weak, lost, bonus);
        // 正解で熱ゲージが1たまる（満タン・MAX で確変の突入抽選）。確変を切っていればためない
        const heated = pachinkoRef.current.fever
          ? gainHeat(dug.state, depth, dug.find)
          : { state: dug.state, feverEvent: null };
        if (heated.feverEvent) announceFever(heated.feverEvent);
        updateMining(clearRevenge(heated.state, wordKey));
        results.push({ slot, find: dug.find, missed: false, retained });
      } else {
        // 外した語は「取り返せ」に積み、逃したものを覚えておく（次に記述式で正解すれば取り返せる）。
        // 4択で外したときは、4択で正解しても手に入らなかったものまで覚えない（外したほうが得にしない）
        const find = byChoice
          ? peekAt(current, depth, retainedAll, false, null, bonus)
          : peekAt(current, depth, retainedAll, weak, lost, bonus);
        const reachable =
          !byChoice || find.kind !== "specimen" || choiceDigsSpecimen(current.seed, depth);
        updateMining(markRevenge(current, wordKey, reachable ? lostFindOf(find) : null));
        results.push({
          slot,
          find,
          missed: true,
          retained,
        });
      }
    });
    if (results.length === 0) return;
    // 炭鉱夫の1振りの音と、掘り当てた音（同時に返ったときは一番いいものだけ鳴らす）。
    // カツンは連続正解が伸びるほど高くし、節目ではファンファーレを足す（lib/combo.ts）
    const combo = comboOf(entries);
    playSwing(combo);
    if (isComboMilestone(combo) && results.some((r) => !r.missed)) playCombo(combo);
    const best = results.find((r) => !r.missed && r.find.kind === "specimen") ??
      results
        .filter((r) => !r.missed && r.find.kind === "resource")
        .sort(
          (a, b) =>
            (a.find.kind === "resource" ? a.find.amount : 0) -
            (b.find.kind === "resource" ? b.find.amount : 0),
        )
        .pop();
    // 初発見が混ざっていれば、弾ける音とその石だけの節を鳴らす。当たりの音は、当たりの行が出る
    // 時刻（宝石は現れる瞬間）まで遅らせて絵と合わせる（lib/discovery.ts）
    const first = results.find((r) => !r.missed && r.find.isNew);
    const timing = first ? discoveryTiming(first.find) : null;
    if (first && timing) playDiscovery(findId(first.find), timing.reveal / 1000);
    const rowSec = timing && best === first ? timing.settle / 1000 : 0;
    if (!best) playMiss();
    else if (best.find.kind === "specimen") playGain("specimen", timing && best === first ? timing.reveal / 1000 : 0);
    else if (best.find.fakeAmount !== undefined) {
      // 逆転：まず普通の「ころん」、止まりかけたところで「!?」、跳ね上がる瞬間に本当の音
      playGain("small", rowSec);
      playReversal(rowSec + REVERSAL_TEASE_MS / 1000);
      playGain(best.find.tier, rowSec + REVERSAL_REVEAL_MS / 1000);
    } else playGain(best.find.tier, rowSec);
    // レアリティの音：SR 以上なら、星が1つずつ点くのに合わせて粒を鳴らす（同時に返ったときは一番高い格）。
    // 鉱石の種類で決まるので、逆転でも最初から鳴らしてよい
    const topRank = Math.max(0, ...results.filter((r) => !r.missed).map((r) => findDisplayRank(r.find)));
    playRarity(topRank, rowSec);
    // 語が定着した：掘り当てた音のあとに、控えめな「ぽ・ぽん」を足す（入力は止めない）
    if (results.some((r) => r.retained)) playRetained();
    // 手元のログは直近ぶんで頭打ちになるので、振った回数は別に数える
    setSwingCount((n) => n + results.length);
    setMineLog((prev) =>
      [...prev.filter((log) => log.setId === setId), ...results.map((r) => ({ setId, ...r }))]
        // 区切り無しで流れ続けるので、手元に残すのは直近ぶんだけ
        .slice(-MINE_LOG_LIMIT),
    );
  }, [entries, setId, retainedAll, reserveSlotDepth, updateMining, announceFever, mining]);

  const currentMineLog = useMemo(
    () => mineLog.filter((log) => log.setId === setId),
    [mineLog, setId],
  );
  const mineFinds = useMemo(
    () => currentMineLog.filter((log) => !log.missed).map((log) => log.find),
    [currentMineLog],
  );
  /** 設問ごとの当たり（逃したものを含む）。その設問の石板に出す */
  const slotFinds = useMemo(() => {
    const bySlot: Record<number, SlotDig> = {};
    for (const log of currentMineLog) bySlot[log.slot] = { find: log.find, missed: log.missed };
    return bySlot;
  }, [currentMineLog]);
  /** 記述式の正解でその語が定着した設問。石板に「定着！」の札を出す */
  const slotRetained = useMemo(() => {
    const bySlot: Record<number, boolean> = {};
    for (const log of currentMineLog) if (log.retained) bySlot[log.slot] = true;
    return bySlot;
  }, [currentMineLog]);
  /** いまのセットの設問ごとの予告 */
  const slotOmens = useMemo(
    () => (slotOmenState.setId === setId ? slotOmenState.omens : {}),
    [slotOmenState, setId],
  );

  // 全ボタン共通のクリック音
  useClickSound();

  // モバイルのキーボード表示に合わせて画面を視覚ビューポートに収める
  useVisualViewportVars();

  const currentTier = useMemo(() => getPoolTier(unlockedPoolSize), [unlockedPoolSize]);

  /**
   * 画面に出す「出題プール」。周回出題の期間中は全語をシャッフル順で流すので、
   * 出題対象は解放プールではなく収録語全体になる。解放プール（上位N語 ∪
   * 挑戦済みの語）を分母にすると、周回で触れた語の分だけ毎セット分母が増え、
   * 定着の割合が伸びないうえ、ヘッダーの語数も実際の出題範囲と食い違う。
   * 周回中かどうかは復元前（null）も周回の最初として扱う。
   */
  const lapLocked = isLapLocked(lapState ?? createLapState(0), GAME.LAP_LOCK_COUNT);
  const displayIndices = lapLocked ? allIndices : unlockedIndices;

  /**
   * 定着ドーナツの中身。新しい保存データは持たず、既存の correct/wrong 統計と
   * そのセットの回答だけから出す（＝同期済みのデータだけで完結する）。
   * 分母は displayIndices（周回中は収録語全体）。
   */
  const retention = useMemo(
    () => ({
      retained: countRetained(displayIndices, stats),
      poolSize: displayIndices.length,
      gain: countRetentionGain(setAnswers),
      levelCounts: countRetentionLevels(displayIndices, stats),
      totalWords: VOCAB_ITEMS.length,
      lap:
        resultFromLap && lapState
          ? {
              completedLaps: lapState.lap,
              lockCount: GAME.LAP_LOCK_COUNT,
              cursor: lapState.cursor,
            }
          : undefined,
    }),
    [displayIndices, stats, setAnswers, resultFromLap, lapState],
  );
  /**
   * 進捗欄（ドーナツ＋毎日の伸び率）の中身。解放プールではなく収録語全体を見る。
   * こちらは「今どれだけ育っているか」の全体像を見せる場なので、
   * 1セット分の変化を見やすくする InlineResult のプール限定リングとは分母が違う。
   */
  const progress = useMemo<ProgressProps>(() => {
    const todayKey = toDateKey(new Date());
    const dailyGains = getDailyGains(dailyProgress, todayKey, 14);
    return {
      levelCounts: countRetentionLevels(allIndices, stats),
      totalWords: VOCAB_ITEMS.length,
      dailyGains,
      calendar: getActivityCalendar(dailyProgress, todayKey, 8),
      poolMap: buildPoolMap(DIFFICULTY_ORDERED_INDICES, unlockedPoolSize, stats),
      mine: {
        specimens: SPECIMENS.map((specimen) => ({
          specimen,
          count: mining?.specimens[specimen.id] ?? 0,
          unlocked: specimen.stratum < unlockedStrata(countRetained(allIndices, stats)),
        })),
        resources: RESOURCE_ORES.map((ore) => ({
          id: ore.id,
          name: ore.name,
          color: ore.color,
          count: mining?.resources[ore.id] ?? 0,
          rarity: ore.rarity,
        })),
        resourceValue: mining ? resourceValue(mining.resources) : 0,
        depth: mining?.depth ?? 0,
        collected: mining ? countCollected(mining) : 0,
      },
      exam: examDate
        ? {
            examDate,
            ...buildExamPlan({
              examDate,
              todayKey,
              retained: countRetained(allIndices, stats),
              totalWords: VOCAB_ITEMS.length,
              pacePerDay: getPacePerDay(dailyGains),
            }),
          }
        : null,
    };
  }, [allIndices, stats, dailyProgress, examDate, mining, unlockedPoolSize]);
  /**
   * 週次目標の進み具合。プレイ日の記録（playedDates）を足す前の分は、
   * 連続日数と日次の定着記録（セットを解き終えた日）から埋める。
   */
  const weeklyGoal = useMemo(
    () =>
      getWeeklyGoalStatus(
        collectPlayedDates(dailyStreak, Object.keys(dailyProgress)),
        toDateKey(new Date()),
      ),
    [dailyStreak, dailyProgress],
  );
  const todaySets = getTodaySets(dailySets, toDateKey(new Date()));

  /** 費用を、鉱石の名前・色と持っている数つきの行にする */
  const costLines = useCallback(
    (cost: Partial<Record<ResourceId, number>>): CostLine[] =>
      RESOURCE_ORES.filter((ore) => (cost[ore.id] ?? 0) > 0).map((ore) => ({
        id: ore.id,
        name: ore.name,
        color: ore.color,
        need: cost[ore.id] as number,
        have: mining?.resources[ore.id] ?? 0,
      })),
    [mining],
  );

  /** 鉱石を払う操作の共通部分。足りなければ何もしない */
  const spendMining = useCallback(
    (apply: (state: MiningState) => MiningState | null) => {
      const current = miningRef.current;
      if (!current) return;
      const next = apply(current);
      if (next) updateMining(next);
    },
    [updateMining],
  );

  /** 地上の集落（ツルハシ・施設・増産所） */
  const village = useMemo<VillageProps>(() => {
    const state = mining ?? createMiningState(0);
    const upcoming = nextPickaxe(state);
    const refineryCostNow = refineryMaxed(state) ? null : refineryCost(state.refinery);
    const oreName = (id: ResourceId) => RESOURCE_ORES.find((ore) => ore.id === id)?.name ?? id;
    return {
      enabled: economy.enabled,
      ready: mining !== null,
      resources: RESOURCE_ORES.map((ore) => ({
        id: ore.id,
        name: ore.name,
        color: ore.color,
        count: state.resources[ore.id],
        rarity: ore.rarity,
      })),
      pickaxe: {
        level: state.pickaxe,
        all: PICKAXES.map((p) => ({
          name: p.name,
          ores: p.unlocks.map((id) => {
            const ore = RESOURCE_ORES.find((o) => o.id === id)!;
            return { id, name: ore.name, color: ore.color };
          }),
        })),
        current: PICKAXES[state.pickaxe].name,
        mineable: PICKAXES.slice(0, state.pickaxe + 1).flatMap((p) => p.unlocks.map(oreName)),
        next: upcoming
          ? {
              name: upcoming.name,
              unlocks: upcoming.unlocks.map(oreName),
              cost: costLines(upcoming.cost),
              affordable: upgradePickaxe(state, retainedAll) !== null,
              progress: costProgress(state.resources, upcoming.cost),
              retainedNeeded: upcoming.retained,
            }
          : null,
      },
      facilities: FACILITIES.map((f) => ({
        id: f.id,
        name: f.name,
        feature: f.feature,
        built: hasFacility(state, f.id),
        cost: costLines(f.cost),
        affordable: buildFacility(state, f.id, retainedAll) !== null,
        retainedNeeded: f.retained,
      })),
      retained: retainedAll,
      refinery: {
        level: state.refinery,
        levelMax: REFINERY_LEVEL_MAX,
        average: averageAmount(state.amountFloor),
        averageNext: averageAmount(state.amountFloor + REFINERY_FLOOR_STEP),
        averageBase: averageAmount(0),
        cost: refineryCostNow ? costLines(refineryCostNow) : null,
        affordable: upgradeRefinery(state) !== null,
      },
      drills: {
        slots: state.drillSlots,
        levels: state.drills,
        kinds: state.drillKinds,
        totalLevel: drillTotalLevel(state),
        nextStep: nextDrillStep(state),
        retained: retainedAll,
        retainedNeeded: nextDrillStep(state) === null ? null : drillRetainedRequired(nextDrillStep(state) as number),
        landCost: state.drillSlots >= DRILL_SLOTS ? null : costLines(drillLandCost(state.drillSlots + 1)),
        landAffordable: openDrillSlot(state) !== null,
        stepCost: nextDrillStep(state) === null ? null : costLines(drillStepCost(nextDrillStep(state) as number)),
        blocked: state.drills.map((_, slot) => drillBlockedBy(state, slot, retainedAll)),
        coal: state.resources.coal,
        report: (now) => drillReport(state, now),
        onOpen: () => spendMining(openDrillSlot),
        onUpgrade: (slot, kind) =>
          spendMining((current) => upgradeDrill(current, slot, retainedAll, Date.now(), kind)),
        onCollect: () => spendMining((current) => collectDrills(current, Date.now())),
      },
      houses: houseCount(state),
      onUpgradePickaxe: () => spendMining((current) => upgradePickaxe(current, retainedAll)),
      onBuild: (id) => spendMining((current) => buildFacility(current, id, retainedAll)),
      onUpgradeRefinery: () => spendMining(upgradeRefinery),
    };
  }, [mining, costLines, spendMining, economy.enabled, retainedAll]);

  /** 施設を建てると開く機能 */
  const unlocked = useMemo<UnlockedFeatures>(
    () => ({
      progress: hasFacility(mining, "survey"),
      miniTest: hasFacility(mining, "prospect"),
      checkTest: hasFacility(mining, "dressing"),
    }),
    [mining],
  );

  /** 採掘の表示。正解が返るたびにその場で掘る（押すものも待ちも無い） */
  // いま答えている設問（窓のうち、まだ確定していない最初の1問）の予告。坑道の足元に出す
  const activeOmen = useMemo<{ steps: OmenStep[]; key: number }>(() => {
    const slot = windowSlots(windowStart, entries.length).find((s) => !entries[s].committed);
    if (slot === undefined) return { steps: NO_OMEN, key: -1 };
    return { steps: slotOmens[slot] ?? NO_OMEN, key: setId * 100 + slot };
  }, [windowStart, entries, slotOmens, setId]);
  const mine = useMemo<MineView>(() => {
    const state = mining ?? createMiningState(0);
    const open = unlockedStrata(retainedAll);
    const next = STRATA[open];
    return {
      depth: state.depth,
      pendingSwings: state.pendingSwings,
      swingCount,
      pickaxe: state.pickaxe,
      finds: mineFinds,
      collected: countCollected(state),
      totalSpecimens: SPECIMENS.length,
      ceilingLeft: pachinko.ceiling ? swingsToCeiling(state) : null,
      heatEnabled: pachinko.fever,
      heat: state.heat,
      heatMax: HEAT_MAX,
      fever: pachinko.fever && inFever(state),
      feverLeft: state.feverLeft,
      feverChain: state.feverChain,
      feverNotice,
      omenSteps: pachinko.omen ? activeOmen.steps : NO_OMEN,
      omenKey: activeOmen.key,
      combo,
      // 施設・経済がオフなら集落の話は出さない（入口も隠れている）
      villageGoal: economy.enabled ? nextVillageGoal(state, retainedAll) : null,
      stratumName: STRATA[open - 1].name,
      nextStratum: next
        ? { name: next.name, retainedRequired: next.retainedRequired, retained: retainedAll }
        : null,
    };
  }, [mining, swingCount, mineFinds, retainedAll, feverNotice, activeOmen, pachinko, combo, economy.enabled]);

  /**
   * 集落の入口に付ける点（lib/villageGoal.ts）。建てられる物があるか（いまの値）と、
   * ドリルの回収分が上限までたまる時刻（その時刻を過ぎたら点を付ける。StudyScreen が数える）
   */
  const villageNews = useMemo(
    () =>
      mining && economy.enabled
        ? { buildable: villageHasNews(mining, retainedAll), drillsFullAt: drillsFullAt(mining) }
        : { buildable: false, drillsFullAt: null },
    [mining, economy.enabled, retainedAll],
  );
  const setSize = entries.length || GAME.PLAY_LIMIT;

  /**
   * 答案のうち、いま画面に出す設問。
   *
   * 出題中は窓（上＝採点中／採点済み、下のほう＝回答中）の3問だけを出す。10問を
   * 縦に並べるとスクロールが要り、打つたびに紙が動いて視線が毎問リセット
   * される。結果発表では10問すべてを出す——どの語を落としたかを読む場
   * なので、ここで隠すものは無い。
   */
  const visibleSlots = useMemo(
    () =>
      phase === "result"
        ? entries.map((_, slot) => slot)
        : windowSlots(windowStart, entries.length),
    [phase, entries, windowStart],
  );

  const handleInputChange = useCallback(
    (slot: number, value: string) => {
      if (setStartedAtRef.current === null) setStartedAtRef.current = Date.now();
      setInput(slot, value);
    },
    [setInput],
  );

  const registerInput = useCallback((slot: number, element: HTMLInputElement | null) => {
    inputRefs.current[slot] = element;
  }, []);

  const onOpenSettings = useCallback(() => setIsSettingsOpen(true), []);

  const value = useMemo<QuizGameContextValue>(
    () => ({
      phase,
      vocabIsEmpty: VOCAB_ITEMS.length === 0,
      study: {
        answerStyle,
        onAnswerStyleChange: handleAnswerStyleChange,
        studyMode: studyMode === "mini" && unlocked.miniTest ? "mini" : "stream",
        onStudyModeChange: handleStudyModeChange,
        miniLockedBy: unlocked.miniTest
          ? null
          : (FACILITIES.find((f) => f.id === "prospect")?.name ?? null),
        miniStatus:
          studyMode === "mini" && unlocked.miniTest && miniTest
            ? {
                label: miniTest.stage === "check" ? "確認テスト" : `第${miniTest.setNumber}セット`,
                remaining: miniTest.remaining.length,
                total: miniTest.words.length,
              }
            : null,
        status: {
          answered: answeredCount,
          setSize,
          score: setScore,
          ready: isLoaded,
          weeklyGoal,
          todaySets,
          dailyGoal,
          unlockedWordCount: displayIndices.length,
          totalWords: VOCAB_ITEMS.length,
          tier: currentTier,
        },
        sheet: {
          entries,
          visibleSlots,
          isComposing,
          onInputChange: handleInputChange,
          onSubmitSlot: submitSlot,
          onSubmitChoice: submitChoice,
          answerStyle,
          onFocusSlot: handleFocusSlot,
          onCompositionStart: () => setIsComposing(true),
          onCompositionEnd: () => setIsComposing(false),
          registerInput,
          slotFinds,
          slotRetained,
          flashOnHit: pachinko.omen,
        },
        isGrading: allCommitted && !allGraded,
        mine,
        result: {
          evaluation: resultEvaluation,
          unlockedThisRun: lastUnlockCount,
          retention,
          // 落とした語がある回は読ませる。読んでいる途中で次のセットへ
          // 切り替わるほうが割り込みになる
          // 掘っているあいだは自動送りを止める（掘り終えてから数え始める）
          autoContinue: setScore >= setSize,
          setDurationMs,
          todayStudyMs: getTodayTime(dailyTime, toDateKey(new Date())),
          examDaysLeft: progress.exam?.daysLeft ?? null,
          // 結果発表に着いた時点で todaySets はこのセットを数え終えている
          goalJustReached: todaySets === dailyGoal,
          onContinue: continueToNextSet,
        },
        onOpenSettings,
        economyEnabled: economy.enabled,
        villageNews,
      },
      settings: {
        isOpen: isSettingsOpen,
        onClose: () => setIsSettingsOpen(false),
        soundVolume,
        onSoundVolumeChange: handleSoundVolumeChange,
        pronunciationEnabled,
        onPronunciationToggle: () => {
          const nextEnabled = !pronunciationEnabled;
          setPronunciationEnabled(nextEnabled);
          setPronunciationEnabledState(nextEnabled);
        },
        pronunciationVolume,
        onPronunciationVolumeChange: handlePronunciationVolumeChange,
        examDate,
        onExamDateChange: handleExamDateChange,
        dailyGoal,
        onDailyGoalChange: handleDailyGoalChange,
        cloudSync,
        pachinko,
        onPachinkoChange: handlePachinkoChange,
        economyEnabled: economy.enabled,
        onEconomyChange: handleEconomyChange,
      },
      progress,
      village,
      unlocked,
    }),
    [
      village,
      unlocked,
      phase,
      displayIndices,
      progress,
      currentTier,
      weeklyGoal,
      todaySets,
      dailyGoal,
      handleDailyGoalChange,
      onOpenSettings,
      answeredCount,
      setSize,
      setScore,
      isLoaded,
      entries,
      visibleSlots,
      isComposing,
      handleInputChange,
      setDurationMs,
      dailyTime,
      submitSlot,
      submitChoice,
      answerStyle,
      handleAnswerStyleChange,
      studyMode,
      handleStudyModeChange,
      miniTest,
      handleFocusSlot,
      registerInput,
      allCommitted,
      allGraded,
      mine,
      slotFinds,
      slotRetained,
      pachinko,
      handlePachinkoChange,
      economy.enabled,
      villageNews,
      handleEconomyChange,
      resultEvaluation,
      lastUnlockCount,
      retention,
      continueToNextSet,
      isSettingsOpen,
      soundVolume,
      handleSoundVolumeChange,
      pronunciationEnabled,
      pronunciationVolume,
      handlePronunciationVolumeChange,
      examDate,
      handleExamDateChange,
      cloudSync,
    ],
  );

  return <QuizGameContext.Provider value={value}>{children}</QuizGameContext.Provider>;
}

export function useQuizGame(): QuizGameContextValue {
  const ctx = useContext(QuizGameContext);
  if (!ctx) throw new Error("useQuizGame must be used within QuizGameProvider");
  return ctx;
}
