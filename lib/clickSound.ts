/**
 * ボタン押下時のクリック音をWeb Audio APIで合成する（このアプリ用のオリジナル）。
 * 坑道の木札を指で弾いたような、乾いた「コッ」：短く下がる木の胴鳴りに、
 * ごく短い爪先のノイズを重ねる。
 * 音声ファイルを持たないので読み込み待ちがなく、押した瞬間に必ず鳴る。
 * AudioContextはユーザー操作（pointerdown）内で遅延生成するため自動再生制限に触れない。
 */

import { mixWithOtherAudio } from "./audioSession";
import { SOUND, STORAGE_KEYS } from "./constants";
import storage from "./storage";

let audioContext: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let soundVolume = storage.get<number>(STORAGE_KEYS.SOUND_VOLUME, SOUND.DEFAULT_VOLUME);

export function getSoundVolume(): number {
  return soundVolume;
}

export function setSoundVolume(volume: number): void {
  const clamped = Math.min(SOUND.MAX_VOLUME, Math.max(SOUND.MIN_VOLUME, volume));
  soundVolume = clamped;
  storage.set(STORAGE_KEYS.SOUND_VOLUME, clamped);
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (audioContext) return audioContext;
  type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext };
  const Ctor = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext;
  if (!Ctor) return null;
  mixWithOtherAudio(); // 音楽アプリの再生を止めずに重ねて鳴らす
  audioContext = new Ctor();
  return audioContext;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const length = Math.floor(ctx.sampleRate * 0.08);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

/** 爪先が当たる瞬間の、ごく短いノイズ */
function playBurst(
  ctx: AudioContext,
  startAt: number,
  frequency: number,
  peakGain: number,
  decaySeconds: number,
) {
  const source = ctx.createBufferSource();
  source.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = frequency;
  filter.Q.value = 2.5;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(peakGain, startAt);
  gain.gain.exponentialRampToValueAtTime(0.001, startAt + decaySeconds);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(startAt);
  source.stop(startAt + decaySeconds + 0.01);
}

/** 木の胴鳴り。高めから一気に下がる短い正弦波（木札・木琴の芯の音） */
function playKnock(ctx: AudioContext, startAt: number, frequency: number, peakGain: number) {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(frequency, startAt);
  osc.frequency.exponentialRampToValueAtTime(frequency * 0.62, startAt + 0.05);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(peakGain, startAt + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.06);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + 0.08);
}

export function playClickSound(): void {
  if (soundVolume <= 0) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    playBurst(ctx, now, 4200, 0.06 * soundVolume, 0.012); // 爪先
    playKnock(ctx, now, 1150, 0.16 * soundVolume); // 木の胴
  } catch {
    /* 効果音の失敗でゲームを止めない */
  }
}
