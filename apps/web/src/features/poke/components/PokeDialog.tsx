import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { addPoke, getPendingPokes, subscribePokes } from "@/features/poke/pokeQueue";
import { POKE_STYLE_OPTIONS, usePokeStyle } from "@/shared/lib/settings";
import { useHoldRepeat } from "@/shared/hooks/useHoldRepeat";
import { usePet } from "@/features/pet/queries";
import { sanitizeCharacter, withGender } from "@/features/pet/components/Character";
import { PokeArt } from "./PokeArt";
import { Modal, Segmented } from "@/shared/ui/ui";

// 짧게 탭해도 손이 끝까지 찔러 들어가는 게 보이도록 뗀 뒤에도 이만큼 눌린 채로 둔다. PokeArt의 JAB_IN과 맞춘다.
const PRESS_MS = 220;
// 한 번 꾹 눌러 찌를 수 있는 최대 횟수. 서버가 한 번에 받는 수(pokesPerRequestMax)와 같아서 꾹 한 번이 묶음 하나로 간다.
const HOLD_MAX_POKES = 200;

/** 머리줄 콕 찌르기 버튼이 여는 팝업. 큰 버튼을 누를 때마다 한 번, 꾹 누르면 점점 빠르게 찌른다 */
export const PokeDialog = ({ partnerName, isQuiet, onClose }: { partnerName: string; isQuiet: boolean; onClose: () => void }) => {
  const pending = useSyncExternalStore(subscribePokes, getPendingPokes);
  // 성별을 골라 키우기 시작한 상대 캐릭터가 있으면 볼 콕에서 그 얼굴을 찌른다.
  const pet = usePet().data;
  const face = pet?.gender ? withGender(sanitizeCharacter(pet.character), pet.gender) : undefined;
  const [style, setStyle] = usePokeStyle();
  const [bump, setBump] = useState(0);
  const [hit, setHit] = useState(0);
  const [isPressed, setIsPressed] = useState(false);
  // 꾹 눌러 연달아 찌르는 중인지. 그동안 그림 전체가 바들바들 떨린다.
  const [isRepeating, setIsRepeating] = useState(false);
  const isHoldingRef = useRef(false);
  const releaseTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(releaseTimerRef.current), []);

  const releaseSoon = () => {
    clearTimeout(releaseTimerRef.current);
    releaseTimerRef.current = setTimeout(() => {
      if (!isHoldingRef.current) setIsPressed(false);
    }, PRESS_MS);
  };
  const strike = () => {
    haptic("medium");
    setHit(value => value + 1);
  };
  const pokeOne = () => {
    strike();
    addPoke();
    setBump(value => value + 1);
    setIsPressed(true);
    releaseSoon();
  };
  // 누르는 순간 이미 한 번 찔렀으니 꾹 누르기는 두 번째부터 센다. 0부터 세면 한 번 더 간다.
  const hold = useHoldRepeat(
    () => {
      setIsRepeating(true);
      pokeOne();
    },
    1,
    HOLD_MAX_POKES,
  );
  const letGo = (handler: () => void) => () => {
    handler();
    isHoldingRef.current = false;
    setIsRepeating(false);
    releaseSoon();
  };

  return (
    <Modal label={`${partnerName} 콕 찌르기`} title={`${josa(partnerName, "을", "를")} 콕 찔러 볼까요?`} onClose={onClose}>
      <div className="flex flex-col items-center gap-3 pb-1">
        <button
          type="button"
          aria-label={`${partnerName} 콕 찌르기`}
          {...hold.handlers}
          // 누르는 순간 바로 한 번 찌른다. 찔린 그림이 닿을 때마다 새로 그려져서 뗄 때 click이 오지 않아 연타가 빠졌다.
          onPointerDown={(event: PointerEvent) => {
            hold.handlers.onPointerDown(event);
            if (event.button !== 0) return;
            isHoldingRef.current = true;
            pokeOne();
          }}
          onPointerUp={letGo(hold.handlers.onPointerUp)}
          onPointerLeave={letGo(hold.handlers.onPointerLeave)}
          onPointerCancel={letGo(hold.handlers.onPointerCancel)}
          // 손가락이나 마우스는 pointerdown에서 이미 찔렀다. 키보드(Enter, Space)로 누를 때만 detail이 0이다.
          onClick={event => {
            hold.consumeClick();
            if (event.detail === 0) pokeOne();
          }}
          // touch-manipulation이면 꾹 누른 손가락이 조금만 움직여도 브라우저가 스크롤로 보고 pointercancel을 보내 찌르기가 끊긴다.
          className="relative size-56 touch-none select-none [-webkit-touch-callout:none] focus-visible:outline-none"
        >
          <PokeArt style={style} isPressed={isPressed} isRepeating={isRepeating} hit={hit} bump={bump} face={face} />
        </button>
        <p className="h-6 text-[0.95rem] font-semibold text-thread tabular-nums" aria-live="polite">
          {pending > 0 ? `${pending}번 모으는 중` : ""}
        </p>
        <p className="text-center text-[0.85rem] break-keep text-muted">
          꾹 누르고 있으면 연달아 찔러요.
          {isQuiet && (
            <>
              <br />
              살금살금 모드라 알림은 가지 않아요.
            </>
          )}
        </p>
        {/* Segmented는 다른 화면에 맞춰 왼쪽에 붙어서, 가운데 정렬한 팝업에서는 한 번 감싸 가운데로 둔다. */}
        <div className="flex w-full justify-center">
          <Segmented options={POKE_STYLE_OPTIONS} value={style} onChange={setStyle} />
        </div>
      </div>
    </Modal>
  );
};
