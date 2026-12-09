/**
 * アプリの音を、ほかのアプリ（音楽アプリなど）の再生と混ぜて鳴らす。
 *
 * iOS Safari は既定のまま `<audio>` などを鳴らすと、裏で流れている音楽を止めてしまう。
 * Audio Session API（Safari 16.4+）で種類を "ambient" にしておくと、
 * ページの音（効果音・BGM・`<audio>`）は音楽を止めず、重ねて鳴る。
 * 代わりに、iPhone の消音スイッチがオンのときはページの音も消える。
 *
 * 対応していない環境（Android・PC の多く）では何もしない。音を鳴らす前に呼べばよく、
 * 何度呼んでもかまわない。
 */

type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

export function mixWithOtherAudio(nav: AudioSessionNavigator | undefined = globalThis.navigator): boolean {
  const session = nav?.audioSession;
  if (!session) return false;
  try {
    if (session.type !== "ambient") session.type = "ambient";
    return true;
  } catch {
    return false; // 設定できなくても音は鳴らせるので、黙って諦める
  }
}
