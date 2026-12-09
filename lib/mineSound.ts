/**
 * 採掘レイヤーの効果音と BGM（CLAUDE.md「採掘レイヤー」）。
 * 音声ファイルを持たず Web Audio で合成する（読み込み待ちが無く、権利の心配も無い）。
 * 音量は設定の「効果音」に従う（lib/clickSound.ts の getSoundVolume）。
 *
 * ブラウザの自動再生制限のため、AudioContext はユーザー操作（キー・タップ）の中で
 * 起こす（unlockMineAudio）。採点が返ったときの音はその後なら操作の外でも鳴る。
 * 入力は止めない（鳴らすだけで、待ちも操作も無い）。
 */

import type { PayoutTierId } from "./mining";
import { getSoundVolume } from "./clickSound";
import storage from "./storage";

const BGM_KEY = "vocab-bgm-enabled";
const BGM_VOLUME_KEY = "vocab-bgm-volume";
const CANARY_KEY = "vocab-canary-enabled";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (ctx) return ctx;
  type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext };
  const Ctor = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  master = ctx.createGain();
  master.connect(ctx.destination);
  return ctx;
}

/**
 * ユーザー操作の中で呼ぶ。止まっている AudioContext を起こし、起きたら解決する。
 * iOS Safari は suspended のほかに interrupted（裏に回った・電話が来た）でも止まるので、
 * running 以外ならすべて起こし直す。古い iOS は resume だけでは起きず、操作の中で
 * 何か1つ鳴らす必要があるため、無音のバッファを1つ鳴らしておく。
 */
export function unlockMineAudio(): Promise<void> {
  try {
    const c = context();
    if (!c || c.state === "running") return Promise.resolve();
    const silent = c.createBufferSource();
    silent.buffer = c.createBuffer(1, 1, c.sampleRate);
    silent.connect(c.destination);
    silent.start(0);
    // 古い webkitAudioContext の resume は Promise を返さないことがある
    return Promise.resolve(c.resume()).catch(() => undefined);
  } catch {
    /* 音が出せない環境では黙って諦める */
    return Promise.resolve();
  }
}

function ready(): { c: AudioContext; out: GainNode; volume: number } | null {
  const volume = getSoundVolume();
  if (volume <= 0) return null;
  const c = context();
  if (!c || !master || c.state !== "running") return null;
  return { c, out: master, volume };
}

function tone(
  c: AudioContext,
  out: AudioNode,
  {
    freq,
    at,
    dur,
    gain,
    type = "sine",
    slideTo,
  }: { freq: number; at: number; dur: number; gain: number; type?: OscillatorType; slideTo?: number },
) {
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g);
  g.connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

let noise: AudioBuffer | null = null;
function noiseBurst(c: AudioContext, out: AudioNode, at: number, freq: number, gain: number, dur: number) {
  if (!noise || noise.sampleRate !== c.sampleRate) {
    noise = c.createBuffer(1, Math.floor(c.sampleRate * 0.3), c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = noise;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = 4;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(out);
  src.start(at);
  src.stop(at + dur + 0.02);
}

/**
 * ツルハシが岩に当たる「カツン」。連続正解（combo）が伸びるほど音を高くする
 * （半音ずつ、1オクターブ＝12連で頭打ち）。続けるほど手応えが上がっていく。
 */
export function playSwing(combo = 0): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const t = c.currentTime;
  const rise = 2 ** (Math.min(Math.max(0, combo), 12) / 12);
  noiseBurst(c, out, t, 2600 * rise, 0.5 * volume, 0.09);
  tone(c, out, { freq: 1900 * rise, at: t, dur: 0.12, gain: 0.18 * volume, type: "triangle" });
  noiseBurst(c, out, t + 0.02, 380, 0.35 * volume, 0.14);
}

// ペンタトニック（C メジャー）。当たりの音はここから取る
const NOTE = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568 };

/** 掘り当てた音。配当の段が上がるほど長く華やかにする */
export function playGain(tier: PayoutTierId | "specimen", isNew = false): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const t = c.currentTime + 0.1; // カツンのあとに続ける
  const v = volume;
  const seq = (notes: number[], step: number, gain: number, type: OscillatorType = "triangle") =>
    notes.forEach((freq, i) => tone(c, out, { freq, at: t + i * step, dur: 0.35, gain: gain * v, type }));

  switch (tier) {
    case "small":
      tone(c, out, { freq: NOTE.E6, at: t, dur: 0.12, gain: 0.08 * v, type: "sine" });
      break;
    case "mid":
      // 中当たり：2音に、きらっとした高い音を足す（大当たりよりは短く小さく）
      seq([NOTE.G5, NOTE.C6], 0.07, 0.12, "sine");
      tone(c, out, { freq: NOTE.G6, at: t + 0.16, dur: 0.18, gain: 0.07 * v, type: "triangle" });
      tone(c, out, { freq: NOTE.C6 * 2, at: t + 0.22, dur: 0.22, gain: 0.05 * v, type: "sine" });
      break;
    case "big":
      seq([NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6], 0.07, 0.16);
      tone(c, out, { freq: NOTE.C6, at: t + 0.3, dur: 0.7, gain: 0.1 * v, type: "square" });
      break;
    case "huge":
      seq([NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6, NOTE.E6, NOTE.G6], 0.055, 0.17);
      [NOTE.C6, NOTE.E6, NOTE.G6].forEach((freq) =>
        tone(c, out, { freq, at: t + 0.35, dur: 1.0, gain: 0.07 * v, type: "square" }),
      );
      break;
    case "max":
      for (let k = 0; k < 3; k += 1) {
        seq([NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].map((f) => f * 2 ** (k * 0.25)), 0.045, 0.15);
      }
      [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6, NOTE.E6].forEach((freq) =>
        tone(c, out, { freq, at: t + 0.55, dur: 1.8, gain: 0.08 * v, type: "square" }),
      );
      for (let i = 0; i < 10; i += 1) {
        tone(c, out, { freq: 2000 + i * 180, at: t + 0.6 + i * 0.06, dur: 0.15, gain: 0.05 * v });
      }
      break;
    case "specimen":
      seq([NOTE.A5, NOTE.C6, NOTE.E6, NOTE.A5 * 2], 0.09, 0.14, "sine");
      break;
  }
  if (isNew) {
    seq([NOTE.G5, NOTE.A5, NOTE.C6], 0.08, 0.1, "sine");
  }
}

/** 連続正解の節目（5・10・20連…）の短いファンファーレ。節目が大きいほど1音ずつ伸ばす */
export function playCombo(combo: number): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const t = c.currentTime + 0.18; // カツンと当たりの音のあとに続ける
  const notes = [NOTE.C6, NOTE.E6, NOTE.G6, NOTE.C6 * 2];
  const count = combo >= 20 ? 4 : combo >= 10 ? 3 : 2;
  notes.slice(0, count).forEach((freq, i) =>
    tone(c, out, { freq, at: t + i * 0.06, dur: 0.22, gain: 0.09 * volume, type: "square" }),
  );
}

/** 外したときの鈍い音（0確定） */
export function playMiss(): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const t = c.currentTime + 0.1;
  tone(c, out, { freq: 220, at: t, dur: 0.25, gain: 0.12 * volume, type: "triangle", slideTo: 110 });
}

// ── カナリア ────────────────────────────────────────────────────────────────
// 25分ごとに鳴くタイマー（lib/canaryTimer.ts）。鳴くだけで入力は止めない。

export function isCanaryEnabled(): boolean {
  return storage.get<boolean>(CANARY_KEY, true) !== false;
}

export function setCanaryEnabled(enabled: boolean): void {
  storage.set(CANARY_KEY, enabled);
}

/** カナリアのさえずり。高い音を細かく上下させるトリルを、間をあけて3回 */
export function playCanary(): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const start = c.currentTime + 0.05;
  for (let phrase = 0; phrase < 3; phrase += 1) {
    const t = start + phrase * 0.7;
    const notes = phrase === 2 ? 4 : 6;
    for (let i = 0; i < notes; i += 1) {
      const base = 2800 + (i % 2) * 700 + phrase * 150;
      tone(c, out, {
        freq: base,
        at: t + i * 0.065,
        dur: 0.06,
        gain: 0.09 * volume,
        type: "sine",
        slideTo: base * 1.25,
      });
    }
  }
}

// ── BGM ────────────────────────────────────────────────────────────────────
// 坑道の静かなループ。低いドローンと、ゆっくりしたペンタトニックの爪弾き。
// 集中を切らさないよう、音量は効果音の 1/4 ほど・拍ははっきりさせない。

export function isBgmEnabled(): boolean {
  return storage.get<boolean>(BGM_KEY, true) !== false;
}

export function setBgmEnabled(enabled: boolean): void {
  storage.set(BGM_KEY, enabled);
  if (!enabled) stopBgm();
}

/** BGM だけの音量（0〜1）。効果音の音量に掛け合わせる。既定は 1（従来どおり） */
export function getBgmVolume(): number {
  const v = storage.get<number>(BGM_VOLUME_KEY, 1);
  return typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
}

export function setBgmVolume(value: number): void {
  const v = Math.min(1, Math.max(0, value));
  storage.set(BGM_VOLUME_KEY, v);
  // 流れている最中ならすぐ反映する
  if (ctx && bgmGain) {
    bgmGain.gain.setTargetAtTime(getSoundVolume() * getBgmVolume() * 0.22, ctx.currentTime, 0.1);
  }
}

const BGM_STEP_SEC = 0.42;
const BASS = [130.81, 130.81, 98.0, 110.0]; // C3 C3 G2 A2（4小節で一巡）
const MELODY = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
let bgmTimer: number | null = null;
let bgmGain: GainNode | null = null;
let bgmStep = 0;
let bgmNextAt = 0;

function bgmRand(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function scheduleBgm() {
  const c = ctx;
  if (!c || !bgmGain) return;
  const volume = getSoundVolume() * getBgmVolume();
  bgmGain.gain.setTargetAtTime(volume * 0.22, c.currentTime, 0.3);
  while (bgmNextAt < c.currentTime + 0.6) {
    const step = bgmStep;
    const at = bgmNextAt;
    if (step % 8 === 0) {
      const root = BASS[Math.floor(step / 8) % BASS.length];
      tone(c, bgmGain, { freq: root, at, dur: BGM_STEP_SEC * 8, gain: 0.25, type: "triangle" });
      tone(c, bgmGain, { freq: root * 1.5, at, dur: BGM_STEP_SEC * 8, gain: 0.08, type: "sine" });
    }
    // 拍の頭に縛られない爪弾き（半分くらいの拍で鳴る）
    if (bgmRand(step) < 0.45) {
      const freq = MELODY[Math.floor(bgmRand(step + 1000) * MELODY.length)];
      tone(c, bgmGain, { freq, at, dur: 0.9, gain: 0.12, type: "sine" });
    }
    // 遠くで誰かが掘っている音
    if (step % 16 === 11) noiseBurst(c, bgmGain, at, 900, 0.08, 0.08);
    bgmStep += 1;
    bgmNextAt += BGM_STEP_SEC;
  }
}

/** BGM を流す（設定でオフなら何もしない）。ユーザー操作のあとで呼ぶ */
export function startBgm(): void {
  if (!isBgmEnabled() || bgmTimer !== null) return;
  const c = context();
  if (!c || !master || c.state !== "running") return;
  bgmGain = c.createGain();
  bgmGain.gain.value = 0;
  bgmGain.connect(master);
  bgmNextAt = c.currentTime + 0.1;
  scheduleBgm();
  bgmTimer = window.setInterval(scheduleBgm, 200);
}

export function stopBgm(): void {
  if (bgmTimer !== null) window.clearInterval(bgmTimer);
  bgmTimer = null;
  if (bgmGain && ctx) {
    const g = bgmGain;
    g.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
    window.setTimeout(() => g.disconnect(), 1500);
  }
  bgmGain = null;
}
