/** 변경 스트림으로 온 상대의 만나기 소식을 연인 키우기의 화면에 넘긴다. 화면이 떠 있지 않으면 듣는 쪽이 없어서 버린다 */
type TListener = (raw: unknown) => void;

const listeners = new Set<TListener>();

export const onMeetBeat = (listener: TListener) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const emitMeetBeat = (raw: unknown) => {
  for (const listener of listeners) listener(raw);
};
