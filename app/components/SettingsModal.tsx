"use client";

import { useState } from "react";
import SyncButton from "./SyncButton";
import { PickaxeMark } from "./PageHeader";
import { buildReminderIcs, parseReminderTime } from "@/lib/reminderCalendar";
import { SOUND, FLASH, GAME } from "@/lib/constants";
import type { CloudSyncController } from "@/app/hooks/useCloudSync";
import { isAudioOnlyEnabled, setAudioOnlyEnabled } from "@/lib/audioQuestion";
import {
  getBgmVolume,
  isBgmEnabled,
  isCanaryEnabled,
  setBgmEnabled,
  setBgmVolume,
  setCanaryEnabled,
} from "@/lib/mineSound";
import {
  PACHINKO_FEATURES,
  type PachinkoFeature,
  type PachinkoSettings,
} from "@/lib/pachinkoSettings";

/** 設定の保存先を持つオン・オフのスイッチ */
function StoredSwitch({
  label,
  ariaLabel,
  read,
  write,
}: {
  label: string;
  ariaLabel: string;
  read: () => boolean;
  write: (enabled: boolean) => void;
}) {
  const [enabled, setEnabled] = useState(read);
  return (
    <div className="mb-4 flex items-center justify-between stone-inset px-3 py-2.5">
      <span className="text-sm text-ink-1">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={ariaLabel}
        onClick={() => {
          write(!enabled);
          setEnabled(!enabled);
        }}
        className={[
          "relative h-7 w-12 shrink-0 rounded-full transition-colors",
          enabled ? "bg-accent" : "bg-line-strong",
        ].join(" ")}
      >
        <span
          className={[
            "absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform",
            enabled ? "translate-x-5" : "translate-x-0",
          ].join(" ")}
        />
      </button>
    </div>
  );
}

/** 出題中に流す坑道の BGM のオン・オフ */
function BgmSwitch() {
  return (
    <StoredSwitch
      label="BGM"
      ariaLabel="出題中のBGMのオン・オフ"
      read={isBgmEnabled}
      write={setBgmEnabled}
    />
  );
}

/** BGM の音量（効果音の音量に対する割合） */
function BgmVolumeSlider() {
  const [volume, setVolume] = useState(getBgmVolume);
  return (
    <div className="mb-4 stone-inset px-3 py-2.5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm text-ink-1">BGMの音量</span>
        <span className="text-xs tabular-nums text-ink-3">{Math.round(volume * 100)}%</span>
      </div>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={volume}
        onChange={(e) => {
          const v = Number(e.target.value);
          setVolume(v);
          setBgmVolume(v);
        }}
        aria-label="BGMの音量"
        className="w-full accent-[var(--accent)]"
      />
    </div>
  );
}

/** 25分ごとに鳴くカナリア（ポモドーロのタイマー）のオン・オフ */
function CanarySwitch() {
  return (
    <StoredSwitch
      label="カナリア（25分ごとに鳴くタイマー）"
      ariaLabel="カナリアのタイマーのオン・オフ"
      read={isCanaryEnabled}
      write={setCanaryEnabled}
    />
  );
}

/** 単語を見せず音だけで答える問題のオン・オフ（発音がオフのときは出ない） */
function AudioOnlySwitch() {
  return (
    <StoredSwitch
      label="音だけで答える問題"
      ariaLabel="音を聞くだけで答える問題のオン・オフ"
      read={isAudioOnlyEnabled}
      write={setAudioOnlyEnabled}
    />
  );
}

export interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  soundVolume: number;
  onSoundVolumeChange: (value: number) => void;
  pronunciationEnabled: boolean;
  onPronunciationToggle: () => void;
  pronunciationVolume: number;
  onPronunciationVolumeChange: (value: number) => void;
  flashSpeed: number;
  onFlashSpeedChange: (value: number) => void;
  mistakeThreshold: number;
  onMistakeThresholdChange: (value: number) => void;
  examDate: string | null;
  onExamDateChange: (value: string | null) => void;
  dailyGoal: number;
  onDailyGoalChange: (value: number) => void;
  cloudSync: CloudSyncController;
  pachinko: PachinkoSettings;
  onPachinkoChange: (id: PachinkoFeature, enabled: boolean) => void;
  economyEnabled: boolean;
  onEconomyChange: (enabled: boolean) => void;
}

/** 施設・経済（集落）のオンオフ。オフは一時停止で、持ち物・施設は残る */
function EconomySection({
  enabled,
  onChange,
}: {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  return (
    <div className="mb-4 stone-inset px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-sm text-ink-1">施設・経済</span>
          <span className="block text-[11px] text-ink-3">
            集落とツルハシの強化。オフは一時停止で、持ち物と建てた施設は残り、鉱石は手掘りで貯まり続ける
          </span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="施設・経済のオン・オフ"
          onClick={() => onChange(!enabled)}
          className={[
            "relative h-7 w-12 shrink-0 rounded-full transition-colors",
            enabled ? "bg-accent" : "bg-line-strong",
          ].join(" ")}
        >
          <span
            className={[
              "absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform",
              enabled ? "translate-x-5" : "translate-x-0",
            ].join(" ")}
          />
        </button>
      </div>
    </div>
  );
}

/** パチンコ寄りの演出・機能（予告・確変・天井）のオン・オフ。既定はすべてオフ */
function PachinkoSection({
  pachinko,
  onChange,
}: {
  pachinko: PachinkoSettings;
  onChange: (id: PachinkoFeature, enabled: boolean) => void;
}) {
  return (
    <div className="mb-4 stone-inset px-3 py-2.5">
      <span className="text-sm text-ink-1">採掘の演出</span>
      <ul className="mt-2 space-y-2.5">
        {PACHINKO_FEATURES.map((feature) => {
          const enabled = pachinko[feature.id];
          return (
            <li key={feature.id} className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-sm text-ink-1">{feature.label}</span>
                <span className="block text-[11px] text-ink-3">{feature.description}</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-label={`${feature.label}のオン・オフ`}
                onClick={() => onChange(feature.id, !enabled)}
                className={[
                  "relative h-7 w-12 shrink-0 rounded-full transition-colors",
                  enabled ? "bg-accent" : "bg-line-strong",
                ].join(" ")}
              >
                <span
                  className={[
                    "absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform",
                    enabled ? "translate-x-5" : "translate-x-0",
                  ].join(" ")}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** 設定モーダル。`/`・`/result` どちらの画面からも同じ内容で開く */
export default function SettingsModal({
  isOpen,
  onClose,
  soundVolume,
  onSoundVolumeChange,
  pronunciationEnabled,
  onPronunciationToggle,
  pronunciationVolume,
  onPronunciationVolumeChange,
  flashSpeed,
  onFlashSpeedChange,
  mistakeThreshold,
  onMistakeThresholdChange,
  examDate,
  onExamDateChange,
  dailyGoal,
  onDailyGoalChange,
  cloudSync,
  pachinko,
  onPachinkoChange,
  economyEnabled,
  onEconomyChange,
}: SettingsModalProps) {
  if (!isOpen) return null;

  return (
    // 試験日・時刻・メールなどを入力するとソフトウェアキーボードが出る。見える範囲
    // （visualViewport。useVisualViewportVars が --vvt / --vvh に載せる）に合わせて置き、
    // パネルがキーボードの裏に回り込まないようにする
    <div
      className="fixed inset-x-0 z-[70] flex items-center justify-center bg-black/60 p-4"
      style={{ top: "var(--vvt, 0px)", height: "var(--vvh, 100dvh)" }}
    >
      <div className="stone-panel max-h-full w-full max-w-md overflow-y-auto p-4 shadow-xl">
        {/* -top-4 でパネルの内側の余白ぶん上に貼り付け、見出しの上に本文が透けて見えないようにする */}
        <div className="timber-beam sticky -top-4 z-10 mb-4 flex items-center justify-between py-1 pl-5 pr-4">
          <h2 className="flex items-center gap-2 text-base">
            <PickaxeMark className="h-4 w-4 shrink-0 opacity-80" />
            設定
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="timber-btn flex h-9 w-9 items-center justify-center text-lg leading-none"
            aria-label="close"
          >
            ×
          </button>
        </div>

        <div className="mb-4 stone-inset px-3 py-2.5">
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm text-ink-1">試験日</span>
            <input
              type="date"
              value={examDate ?? ""}
              onChange={(e) => onExamDateChange(e.target.value || null)}
              aria-label="英検の試験日"
              className="answer-field rounded-md px-2 py-1 text-sm tabular-nums"
            />
          </label>
          <p className="mt-1.5 text-[11px] text-ink-3">
            設定すると、進捗ページに残り日数と今のペースでの到達見込みが出る
          </p>
        </div>

        <div className="mb-4 stone-inset px-3 py-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm text-ink-1">1日の目標</span>
            <span className="text-xs tabular-nums text-ink-3">
              {dailyGoal} セット
            </span>
          </div>
          <input
            type="range"
            min={GAME.DAILY_GOAL_MIN}
            max={GAME.DAILY_GOAL_MAX}
            step={1}
            value={dailyGoal}
            onChange={(e) => onDailyGoalChange(Number(e.target.value))}
            aria-label="1日の目標セット数"
            className="w-full accent-[var(--accent)]"
          />
        </div>

        <div className="mb-4 stone-inset px-3 py-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm text-ink-1">効果音</span>
            <span className="text-xs tabular-nums text-ink-3">
              {Math.round(soundVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={SOUND.MIN_VOLUME}
            max={SOUND.MAX_VOLUME}
            step={0.01}
            value={soundVolume}
            onChange={(e) => onSoundVolumeChange(Number(e.target.value))}
            aria-label="効果音の音量"
            className="w-full accent-[var(--accent)]"
          />
        </div>

        <BgmSwitch />
        <BgmVolumeSlider />
        <CanarySwitch />

        <div className="mb-4 flex items-center justify-between stone-inset px-3 py-2.5">
          <span className="text-sm text-ink-1">発音</span>
          <button
            type="button"
            role="switch"
            aria-checked={pronunciationEnabled}
            aria-label="英語の発音読み上げのオン・オフ"
            onClick={onPronunciationToggle}
            className={[
              "relative h-7 w-12 shrink-0 rounded-full transition-colors",
              pronunciationEnabled ? "bg-accent" : "bg-line-strong",
            ].join(" ")}
          >
            <span
              className={[
                "absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform",
                pronunciationEnabled ? "translate-x-5" : "translate-x-0",
              ].join(" ")}
            />
          </button>
        </div>

        <AudioOnlySwitch />

        <div className="mb-4 stone-inset px-3 py-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm text-ink-1">発音の音量</span>
            <span className="text-xs tabular-nums text-ink-3">
              {Math.round(pronunciationVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={SOUND.MIN_VOLUME}
            max={SOUND.MAX_VOLUME}
            step={0.01}
            value={pronunciationVolume}
            disabled={!pronunciationEnabled}
            onChange={(e) => onPronunciationVolumeChange(Number(e.target.value))}
            aria-label="発音読み上げの音量"
            className="w-full accent-[var(--accent)] disabled:opacity-40"
          />
        </div>

        <div className="mb-4 stone-inset px-3 py-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm text-ink-1">フラッシュ速度</span>
            <span className="text-xs tabular-nums text-ink-3">
              {flashSpeed.toFixed(1)}秒 / 語
            </span>
          </div>
          <input
            type="range"
            min={FLASH.MIN_SPEED_SEC}
            max={FLASH.MAX_SPEED_SEC}
            step={0.1}
            value={flashSpeed}
            onChange={(e) => onFlashSpeedChange(Number(e.target.value))}
            aria-label="フラッシュ速度（秒/語）"
            className="w-full accent-[var(--accent)]"
          />
        </div>

        <div className="mb-4 stone-inset px-3 py-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm text-ink-1">苦手フラッシュの苦手度</span>
            <span className="text-xs tabular-nums text-ink-3">
              {mistakeThreshold}回以上
            </span>
          </div>
          <input
            type="range"
            min={FLASH.MISTAKE_THRESHOLD_MIN}
            max={FLASH.MISTAKE_THRESHOLD_MAX}
            step={1}
            value={mistakeThreshold}
            onChange={(e) => onMistakeThresholdChange(Number(e.target.value))}
            aria-label="苦手フラッシュの苦手度（間違えた回数のしきい値）"
            className="w-full accent-[var(--accent)]"
          />
          <p className="mt-1.5 text-[11px] text-ink-3">
            下げるほど、少し間違えただけの語も苦手フラッシュの対象に入る。
            誤答の2倍以上正解できた語は、回数に関わらず卒業して対象から外れる
          </p>
        </div>

        <EconomySection enabled={economyEnabled} onChange={onEconomyChange} />

        <PachinkoSection pachinko={pachinko} onChange={onPachinkoChange} />

        <ReminderSection />

        <h3 className="mb-2 text-sm text-ink-2">クラウド同期</h3>
        <SyncButton sync={cloudSync} />
      </div>
    </div>
  );
}

/**
 * 毎日のリマインダー。プッシュ通知の代わりに、端末のカレンダーへ毎日の予定
 * （通知つき）として登録してもらう。サーバー不要で、どの端末でも確実に鳴る。
 */
function ReminderSection() {
  const [time, setTime] = useState("20:00");
  const valid = parseReminderTime(time) !== null;

  const download = () => {
    if (!valid) return;
    const ics = buildReminderIcs({ time, url: window.location.origin, now: new Date() });
    const href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    const link = document.createElement("a");
    link.href = href;
    link.download = "vocab-reminder.ics";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  };

  return (
    <div className="mb-4 stone-inset px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-ink-1">毎日のリマインダー</span>
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          aria-label="リマインダーの時刻"
          className="answer-field rounded-md px-2 py-1 text-sm tabular-nums"
        />
      </div>
      <button
        type="button"
        onClick={download}
        disabled={!valid}
        className="btn-quiet mt-2 flex h-10 w-full items-center justify-center rounded-lg text-sm"
      >
        カレンダーに追加
      </button>
      <p className="mt-1.5 text-[11px] text-ink-3">
        端末のカレンダーに、毎日この時刻の予定（通知つき）として登録する。
        やめるときはカレンダーから予定を消す
      </p>
    </div>
  );
}
