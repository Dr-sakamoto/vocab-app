/**
 * 採掘レイヤーの効果音と BGM（CLAUDE.md「採掘レイヤー」）。
 * 音声ファイルを持たず Web Audio で合成する（読み込み待ちが無く、権利の心配も無い）。
 * どれもこのアプリのために組んだオリジナルの音（既存のゲームの音をなぞらない）。
 * 音量は設定の「効果音」に従う（lib/clickSound.ts の getSoundVolume）。
 *
 * ブラウザの自動再生制限のため、AudioContext はユーザー操作（キー・タップ）の中で
 * 起こす（unlockMineAudio）。採点が返ったときの音はその後なら操作の外でも鳴る。
 * 入力は止めない（鳴らすだけで、待ちも操作も無い）。
 */

import { discoveryMelody } from "./discovery";
import type { PayoutTierId } from "./mining";
import { mixWithOtherAudio } from "./audioSession";
import { getSoundVolume } from "./clickSound";
import { SWING_IMPACT_MS } from "./minerSprite";
import { starDelaySec } from "./rarity";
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
  mixWithOtherAudio(); // 音楽アプリの再生を止めずに重ねて鳴らす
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

// ── 音づくりの部品 ──────────────────────────────────────────────────────────
// すべてこのアプリのために組んだオリジナルの音。既存のゲームのジングルや効果音を
// なぞらないよう、音階は D リディア（D E F# G# A B C#）、鉱石は FM 合成の
// 「結晶のベル」、土や岩はフィルターを通したノイズで作る。

type ToneOpts = {
  freq: number;
  at: number;
  dur: number;
  gain: number;
  type?: OscillatorType;
  slideTo?: number;
  attack?: number;
};

function tone(c: AudioContext, out: AudioNode, { freq, at, dur, gain, type = "sine", slideTo, attack = 0.008 }: ToneOpts) {
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g);
  g.connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

/**
 * 結晶のベル。搬送波に整数比でない変調（×3.47）をかけ、打った瞬間だけ倍音を
 * 多くして急に澄ませる。ガラスや水晶を叩いたような、鉱石らしい響きになる。
 */
function bell(c: AudioContext, out: AudioNode, freq: number, at: number, dur: number, gain: number, bright = 1) {
  const carrier = c.createOscillator();
  carrier.frequency.setValueAtTime(freq, at);
  const mod = c.createOscillator();
  mod.frequency.setValueAtTime(freq * 3.47, at);
  const depth = c.createGain();
  depth.gain.setValueAtTime(freq * 2.2 * bright, at);
  depth.gain.exponentialRampToValueAtTime(freq * 0.05, at + Math.min(dur, 0.35));
  mod.connect(depth);
  depth.connect(carrier.frequency);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  carrier.connect(g);
  g.connect(out);
  carrier.start(at);
  mod.start(at);
  carrier.stop(at + dur + 0.02);
  mod.stop(at + dur + 0.02);
}

/** ゆっくり立ち上がる和音のパッド（のこぎり波をローパスで丸める）。大当たりの余韻に使う */
function pad(c: AudioContext, out: AudioNode, freqs: number[], at: number, dur: number, gain: number) {
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(600, at);
  filter.frequency.exponentialRampToValueAtTime(2400, at + dur * 0.4);
  filter.frequency.exponentialRampToValueAtTime(500, at + dur);
  filter.Q.value = 0.7;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.25, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  filter.connect(g);
  g.connect(out);
  freqs.forEach((freq, i) => {
    // わずかにずらした2本を重ねて、揺れのある厚みを出す
    [-4, 4].forEach((cents) => {
      const osc = c.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, at);
      osc.detune.setValueAtTime(cents + i, at);
      osc.connect(filter);
      osc.start(at);
      osc.stop(at + dur + 0.05);
    });
  });
}

let noise: AudioBuffer | null = null;
function noiseBurst(
  c: AudioContext,
  out: AudioNode,
  at: number,
  freq: number,
  gain: number,
  dur: number,
  { type = "bandpass", q = 4, sweepTo }: { type?: BiquadFilterType; q?: number; sweepTo?: number } = {},
) {
  if (!noise || noise.sampleRate !== c.sampleRate) {
    noise = c.createBuffer(1, Math.floor(c.sampleRate * 1.2), c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = noise;
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, at);
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, at + dur);
  filter.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(out);
  src.start(at, Math.random() * 0.5);
  src.stop(at + dur + 0.02);
}

/** 振り始めてから岩に当たるまで（秒） */
const IMPACT_SEC = SWING_IMPACT_MS / 1000;

/**
 * ツルハシが岩に当たる「カツン」。連続正解（combo）が伸びるほど音を高くする
 * （半音ずつ、1オクターブ＝12連で頭打ち）。続けるほど手応えが上がっていく。
 * 金属の棒を打ったときの倍音比（1 : 2.76 : 5.40）で鋼の刃先を、
 * 低いノイズで岩の手応えを、ごく短い高域のノイズで当たった瞬間の欠けを作る。
 */
export function playSwing(combo = 0): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const t = c.currentTime + IMPACT_SEC; // 先が岩に当たるコマに合わせる
  const rise = 2 ** (Math.min(Math.max(0, combo), 12) / 12);
  const base = 1240 * rise;
  noiseBurst(c, out, t, 5200 * rise, 0.35 * volume, 0.025, { type: "highpass", q: 0.8 });
  tone(c, out, { freq: base, at: t, dur: 0.16, gain: 0.13 * volume, type: "sine", attack: 0.002 });
  tone(c, out, { freq: base * 2.76, at: t, dur: 0.09, gain: 0.07 * volume, type: "sine", attack: 0.002 });
  tone(c, out, { freq: base * 5.4, at: t, dur: 0.05, gain: 0.04 * volume, type: "sine", attack: 0.002 });
  noiseBurst(c, out, t + 0.004, 520, 0.4 * volume, 0.11, { q: 1.6, sweepTo: 240 });
  tone(c, out, { freq: 140, at: t, dur: 0.09, gain: 0.16 * volume, type: "sine", slideTo: 70, attack: 0.002 });
}

// D リディア。#4（G#）の浮いた響きを、この坑道の「光る石」の色にする
const N = {
  D5: 587.33,
  E5: 659.25,
  Fs5: 739.99,
  Gs5: 830.61,
  A5: 880,
  B5: 987.77,
  Cs6: 1108.73,
  D6: 1174.66,
  E6: 1318.51,
  Fs6: 1479.98,
  Gs6: 1661.22,
  A6: 1760,
  B6: 1975.53,
  Cs7: 2217.46,
  D7: 2349.32,
};
const D3 = 146.83;

/** 鉱石が転がり出る、細かいきらめき（高い短いベルを散らす） */
function sparkle(c: AudioContext, out: AudioNode, at: number, count: number, step: number, gain: number) {
  const pool = [N.A6, N.B6, N.Cs7, N.D7, N.Fs6, N.Gs6];
  for (let i = 0; i < count; i += 1) {
    const freq = pool[(i * 5 + 2) % pool.length] * (i % 3 === 0 ? 2 : 1);
    bell(c, out, freq, at + i * step, 0.18, gain * (1 - (i / count) * 0.6), 0.5);
  }
}

/**
 * 掘り当てた音。配当の段が上がるほど長く華やかにする。
 * delaySec：逆転の演出で、跳ね上がる瞬間まで遅らせて鳴らすとき
 */
export function playGain(tier: PayoutTierId | "specimen", delaySec = 0): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const t = c.currentTime + IMPACT_SEC + 0.06 + Math.max(0, delaySec); // カツンのあとに続ける
  const v = volume;

  switch (tier) {
    case "small":
      // 小粒の石が1つ転がり出る「ころん」
      bell(c, out, N.A6, t, 0.22, 0.07 * v, 0.6);
      break;
    case "mid":
      // 中当たり：下から5度で跳ねる2粒と、細かいきらめき（大当たりより短く小さく）
      bell(c, out, N.D6, t, 0.4, 0.1 * v);
      bell(c, out, N.A6, t + 0.08, 0.45, 0.09 * v);
      sparkle(c, out, t + 0.16, 3, 0.04, 0.035 * v);
      break;
    case "big":
      // 大当たり：この坑道の主題（D→A→G#→B）。#4 を通って上に抜ける
      [N.D6, N.A6, N.Gs6, N.B6].forEach((f, i) => bell(c, out, f, t + i * 0.09, 0.6, 0.12 * v));
      pad(c, out, [N.D5, N.Fs5, N.A5, N.Cs6], t + 0.3, 1.1, 0.035 * v);
      sparkle(c, out, t + 0.34, 5, 0.05, 0.04 * v);
      break;
    case "huge":
      // 特大：主題を1オクターブ下から2段で駆け上がり、低い地鳴りを足す
      tone(c, out, { freq: 70, at: t, dur: 0.7, gain: 0.18 * v, type: "sine", slideTo: 45 });
      [N.D5, N.A5, N.Gs5, N.B5, N.D6, N.A6, N.Gs6, N.B6].forEach((f, i) =>
        bell(c, out, f, t + i * 0.065, 0.7, 0.11 * v),
      );
      pad(c, out, [N.D5, N.Fs5, N.Gs5, N.Cs6, N.E6], t + 0.5, 1.6, 0.04 * v);
      sparkle(c, out, t + 0.55, 8, 0.045, 0.045 * v);
      break;
    case "max":
      // MAX：地鳴り → 主題を3段に積む → 長い和音の中を結晶が降ってくる
      tone(c, out, { freq: 62, at: t, dur: 1.2, gain: 0.22 * v, type: "sine", slideTo: 38 });
      noiseBurst(c, out, t, 300, 0.25 * v, 0.8, { type: "lowpass", q: 0.5, sweepTo: 80 });
      for (let k = 0; k < 3; k += 1) {
        [N.D5, N.A5, N.Gs5, N.B5].forEach((f, i) =>
          bell(c, out, f * 2 ** k, t + k * 0.24 + i * 0.05, 0.8, 0.11 * v),
        );
      }
      pad(c, out, [D3 * 2, N.D5, N.Fs5, N.Gs5, N.Cs6, N.E6], t + 0.72, 2.4, 0.05 * v);
      for (let i = 0; i < 14; i += 1) {
        const f = [N.D7, N.Cs7, N.B6, N.A6, N.Gs6, N.Fs6, N.E6][i % 7] * (i < 7 ? 1 : 0.5);
        bell(c, out, f, t + 0.85 + i * 0.075, 0.5, 0.05 * v, 0.7);
      }
      break;
    case "specimen":
      // 標本：ほかの当たりとは別の、静かで謎めいた響き（増三和音で浮かぶ4粒＋細い唸り）
      [N.E6, N.Gs6, 2093.0, N.E6 * 2].forEach((f, i) =>
        bell(c, out, f, t + i * 0.13, 1.1, 0.09 * v, 1.4),
      );
      tone(c, out, { freq: N.E5 / 2, at: t, dur: 1.4, gain: 0.05 * v, type: "triangle", attack: 0.3 });
      tone(c, out, { freq: N.E5 / 2 + 1.5, at: t, dur: 1.4, gain: 0.05 * v, type: "triangle", attack: 0.3 });
      break;
  }
}

/**
 * 初発見の音：低い「とくん、とくん」→ revealSec で弾けて、その石だけの4粒の節
 * （lib/discovery.ts）。いちばん大きいのは弾ける一瞬
 */
export function playDiscovery(id: string, revealSec: number): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume: v } = r;
  const t = c.currentTime + 0.02;
  tone(c, out, { freq: 110, at: t, dur: 0.12, gain: 0.12 * v, type: "sine", slideTo: 80 });
  tone(c, out, { freq: 165, at: t + revealSec * 0.5, dur: 0.12, gain: 0.15 * v, type: "sine", slideTo: 120 });
  const at = t + revealSec;
  noiseBurst(c, out, at, 1800, 0.22 * v, 0.22, { type: "highpass", q: 0.7 });
  discoveryMelody(id).forEach((step, i) => {
    const freq = N.E5 * 2 ** (DISCOVERY_SCALE[step] / 12);
    bell(c, out, freq, at + 0.06 + i * 0.11, i === 3 ? 0.9 : 0.4, 0.09 * v, 0.8);
  });
}

/** 初発見の節に使う音（ミの五音音階を2オクターブ弱。半音の数） */
const DISCOVERY_SCALE = [0, 2, 4, 7, 9, 12, 14, 16];

/**
 * レアリティの音（ガチャの「★が1つずつ点く」音。lib/rarity.ts）。
 * SR（★3）以上で、星が点くのに合わせて上がっていく粒を星の数だけ鳴らす。
 * SSR（★4）は最後にきらめきを、UR（★5）はさらに明るい和音を足す。
 * N・R は毎問のように出るので鳴らさない（掘り当てた音だけ）。
 * 掘り当てた音（playGain）とは別の軸で、種類のレア度だけで決まる。
 */
export function playRarity(rank: number, delaySec = 0): void {
  if (rank < 3) return;
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const t = c.currentTime + Math.max(0, delaySec);
  const v = volume;
  const steps = [N.D6, N.E6, N.Fs6, N.A6, N.Cs7];
  for (let i = 0; i < Math.min(rank, steps.length); i += 1) {
    bell(c, out, steps[i], t + starDelaySec(i), 0.3, (0.05 + i * 0.008) * v, 0.8);
  }
  const end = t + starDelaySec(rank - 1);
  if (rank >= 4) sparkle(c, out, end + 0.08, rank >= 5 ? 8 : 4, 0.045, 0.04 * v);
  if (rank >= 5) pad(c, out, [N.D5, N.A5, N.Cs6, N.E6], end + 0.1, 1.4, 0.045 * v);
}

/**
 * 逆転の「!?」。止まりかけた数がもう一度動き出す合図。低い一打のあとに、
 * 下から上へ駆け上がる音（ノイズのうねりと、上がっていく音程）を短く重ねる。
 * atSec：いまから何秒後に鳴らすか（「!?」が出る瞬間に合わせる）
 */
export function playReversal(atSec: number): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const t = c.currentTime + Math.max(0, atSec);
  const v = volume;
  tone(c, out, { freq: 110, at: t, dur: 0.18, gain: 0.18 * v, type: "sine", slideTo: 60, attack: 0.002 });
  bell(c, out, N.Gs5, t, 0.2, 0.08 * v);
  noiseBurst(c, out, t + 0.06, 400, 0.12 * v, 0.42, { q: 2.5, sweepTo: 5200 });
  tone(c, out, { freq: N.D5, at: t + 0.06, dur: 0.42, gain: 0.05 * v, type: "triangle", slideTo: N.D7, attack: 0.02 });
}

/**
 * ステップアップ予告が1段上がったときの、小さな「チッ」。打っている最中に鳴るので、
 * カツン（約 0.13）より十分小さく短くする（0.03 前後・0.2 秒以内）。段が上がるほど
 * 音程を上げ（ヒビ D5 → 光る F#5 → 金色 A5）、虹色だけ短い2音で上へ抜ける。
 */
export function playOmenStep(omen: "crack" | "glow" | "gold" | "rainbow"): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const t = c.currentTime;
  const v = volume;
  if (omen === "rainbow") {
    bell(c, out, N.D6, t, 0.14, 0.035 * v, 0.6);
    bell(c, out, N.Gs6, t + 0.07, 0.2, 0.035 * v, 0.6);
    return;
  }
  const freq = omen === "crack" ? N.D5 : omen === "glow" ? N.Fs5 : N.A5;
  noiseBurst(c, out, t, 3200, 0.05 * v, 0.03, { type: "highpass", q: 0.8 });
  bell(c, out, freq, t, 0.16, 0.03 * v, 0.5);
}

/** 弾いた弦（のこぎり波をすぐ閉じるローパスで）。連続正解の合図に使う */
function pluck(c: AudioContext, out: AudioNode, freq: number, at: number, dur: number, gain: number) {
  const osc = c.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(freq, at);
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(freq * 6, at);
  filter.frequency.exponentialRampToValueAtTime(freq * 1.1, at + dur * 0.6);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(filter);
  filter.connect(g);
  g.connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

/** 連続正解の節目（5・10・20連…）の短いファンファーレ。節目が大きいほど1音ずつ伸ばす */
export function playCombo(combo: number): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const t = c.currentTime + IMPACT_SEC + 0.15; // カツンと当たりの音のあとに続ける
  // 跳ねるリズム（短・短・長）で、上の主題を弦で弾く
  const notes = [N.A5, N.D6, N.Gs6, N.A6];
  const count = combo >= 20 ? 4 : combo >= 10 ? 3 : 2;
  const offsets = [0, 0.07, 0.14, 0.24];
  notes.slice(0, count).forEach((freq, i) => {
    const last = i === count - 1;
    pluck(c, out, freq, t + offsets[i], last ? 0.4 : 0.15, 0.08 * volume);
    if (last) bell(c, out, freq * 2, t + offsets[i], 0.4, 0.04 * volume, 0.6);
  });
}

/**
 * 語が定着した音（石板の「定着！」の札）。掘り当てた音と取り違えないよう、鉱石の
 * 「結晶のベル」は使わず、木を叩いたような丸い2音（F#5→B5、4度上がる「ぽ・ぽん」）にする。
 * 基音のサインに、すぐ消える4倍の倍音を重ねて木琴の打った瞬間を作る。
 * 掘り当てた音（playGain）のあとに少し遅らせて、小さく鳴らす。
 */
export function playRetained(): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const t = c.currentTime + 0.42;
  const v = volume;
  [
    { freq: N.Fs5, at: t, dur: 0.16, gain: 0.07 },
    { freq: N.B5, at: t + 0.1, dur: 0.38, gain: 0.08 },
  ].forEach((note) => {
    tone(c, out, { freq: note.freq, at: note.at, dur: note.dur, gain: note.gain * v, type: "sine", attack: 0.004 });
    tone(c, out, { freq: note.freq * 4, at: note.at, dur: 0.04, gain: note.gain * 0.35 * v, type: "sine", attack: 0.002 });
  });
}

/** 外したときの音（0確定）。岩が崩れて土がさらさら落ちる、鈍く低い音 */
export function playMiss(): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const t = c.currentTime + IMPACT_SEC + 0.06;
  tone(c, out, { freq: 160, at: t, dur: 0.2, gain: 0.13 * volume, type: "sine", slideTo: 62, attack: 0.004 });
  noiseBurst(c, out, t, 900, 0.16 * volume, 0.32, { type: "lowpass", q: 0.6, sweepTo: 180 });
  [0.06, 0.13, 0.22].forEach((d, i) =>
    noiseBurst(c, out, t + d, 1400 - i * 300, 0.05 * volume, 0.05, { q: 3 }),
  );
}

/**
 * 集落の施設や出題プールの解放のような、まれにしか起きない前進の音。
 * 主題の頭（D→A）を鳴らし、明るい和音で受け止める。
 */
export function playUnlock(): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const t = c.currentTime + 0.05;
  const v = volume * 0.8;
  bell(c, out, N.D6, t, 0.6, 0.1 * v);
  bell(c, out, N.A6, t + 0.11, 0.7, 0.1 * v);
  bell(c, out, N.E6 * 2, t + 0.22, 0.9, 0.08 * v);
  pad(c, out, [D3 * 2, N.Fs5, N.A5, N.E6], t + 0.2, 1.2, 0.035 * v);
}

// ── カナリア ────────────────────────────────────────────────────────────────
// 25分ごとに鳴くタイマー（lib/canaryTimer.ts）。鳴くだけで入力は止めない。

export function isCanaryEnabled(): boolean {
  return storage.get<boolean>(CANARY_KEY, true) !== false;
}

export function setCanaryEnabled(enabled: boolean): void {
  storage.set(CANARY_KEY, enabled);
}

/**
 * カナリアのさえずり。速く下がる「チュッ」を数粒 → 上下に震えるトリル → 上がって切る、
 * の1フレーズを、間をあけて2回（2回目は少し高く短く）。正弦波に速い揺れをかけて
 * 喉の震えを出す。
 */
function chirp(c: AudioContext, out: AudioNode, at: number, from: number, to: number, dur: number, gain: number, warble = 0) {
  const osc = c.createOscillator();
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + dur);
  if (warble > 0) {
    const lfo = c.createOscillator();
    lfo.frequency.value = 38;
    const depth = c.createGain();
    depth.gain.value = warble;
    lfo.connect(depth);
    depth.connect(osc.frequency);
    lfo.start(at);
    lfo.stop(at + dur + 0.02);
  }
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.012, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g);
  g.connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

export function playCanary(): void {
  const r = ready();
  if (!r) return;
  const { c, out, volume } = r;
  const v = 0.08 * volume;
  const start = c.currentTime + 0.05;
  for (let phrase = 0; phrase < 2; phrase += 1) {
    const t = start + phrase * 1.1;
    const lift = 1 + phrase * 0.06;
    // チュッ、チュッ、チュッ（速く下がる短い声）
    for (let i = 0; i < 3; i += 1) {
      chirp(c, out, t + i * 0.11, 4600 * lift, 2900 * lift, 0.05, v);
    }
    // ルルルル（震えながら少し上がるトリル）
    const trill = phrase === 0 ? 0.42 : 0.28;
    chirp(c, out, t + 0.36, 3100 * lift, 3500 * lift, trill, v * 0.9, 420);
    // ピッ（上がって切る）
    chirp(c, out, t + 0.36 + trill + 0.05, 3300 * lift, 5200 * lift, 0.07, v);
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
