export type TAudioSession = "auto" | "playback" | "play-and-record" | "ambient";

const sessionOf = () => (typeof navigator === "undefined" ? undefined : (navigator as { audioSession?: { type: TAudioSession } }).audioSession);

export const audioSessionType = () => sessionOf()?.type;

/**
 * Safari 16.4부터 있는 Audio Session API. 기본값(auto)이면 iOS 무음 모드에서 소리가 안 나고,
 * 녹음 뒤에는 통화 스피커로 작게 나온다. ambient는 듣던 음악과 섞이고 무음 스위치를 따른다. 다른 브라우저에는 없어서 아무것도 하지 않는다.
 */
export const setAudioSession = (type: TAudioSession) => {
  const session = sessionOf();
  if (session) session.type = type;
};
