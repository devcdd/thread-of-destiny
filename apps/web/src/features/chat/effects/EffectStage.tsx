import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { useToast } from "@/shared/ui/Toast";
import type { TChatEffect } from "./chatEffects";
import { discardPrepared, loadScenes, playEffect, prepareEffect, type IPlayback } from "./player";

// 채팅을 여는 동안, 글자를 치는 동안 멈칫하지 않게 조금 있다가 받고 준비한다.
const LOAD_DELAY_MS = 1500;
const PREPARE_DELAY_MS = 400;

export interface IPlaying {
  effect: TChatEffect;
}

/**
 * 채팅을 덮고 효과를 한 번 띄운 뒤 onDone을 부른다. 같은 효과라도 playing이 새 객체면 처음부터 다시 띄운다.
 * upcoming은 보내면 뜰 효과다. 미리 준비해 둬서 보내자마자 뜬다
 */
export const EffectStage = ({ playing, upcoming, onDone }: { playing: IPlaying | undefined; upcoming: TChatEffect | undefined; onDone: () => void }) => {
  const toast = useToast();
  const hostRef = useRef<HTMLDivElement>(null);
  const playbackRef = useRef<IPlayback>(undefined);
  const onDoneRef = useLatestRef(onDone);
  useEscapeKey(() => playbackRef.current?.leave(), Boolean(playing));

  useEffect(() => {
    const timer = setTimeout(() => void loadScenes().catch(() => undefined), LOAD_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!playing || !host) return;
    const playback = playEffect(host, playing.effect, {
      onSingleTap: () => toast("빠르게 두 번 누르면 효과가 끝나요", "selection"),
      onDone: () => onDoneRef.current(),
    });
    playbackRef.current = playback;
    return () => {
      playbackRef.current = undefined;
      playback.stop();
    };
  }, [playing]);

  // 보내면 playing이 생기면서 upcoming이 빈다. 위 이펙트가 준비해 둔 것을 먼저 가져가고 남은 것만 버리게, 이 순서와 버리는 자리를 지킨다.
  useEffect(() => {
    if (!upcoming) {
      discardPrepared();
      return;
    }
    const timer = setTimeout(() => prepareEffect(upcoming), PREPARE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [upcoming]);
  useEffect(() => discardPrepared, []);

  // 빠르게 두 번 누를 때 글자가 선택되거나 화면이 확대되지 않게 한다.
  return createPortal(<div ref={hostRef} aria-hidden onMouseDown={event => event.preventDefault()} className="pointer-events-none fixed inset-0 z-40 touch-manipulation" />, document.body);
};
